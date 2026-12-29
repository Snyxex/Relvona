import { and, eq, gt } from "drizzle-orm";
import { db } from "../db/index.js";
import { organizations } from "../db/schema.js";
import {
  setDatabaseTenant,
  withDatabaseTenantContext,
} from "../db/tenantContext.js";
import { logger } from "../observability/logger.js";
import { BookingCalendarSyncService } from "../services/bookingCalendarSyncService.js";
import { ConversationAutoCloseService } from "../services/conversationAutoCloseService.js";
import { FileObjectService } from "../services/fileObjectService.js";
import { IngestionJobService } from "../services/ingestionJobService.js";
import { IntegrationInboundService } from "../services/integrationInboundService.js";
import { IntegrationSyncService } from "../services/integrationSyncService.js";
import { KnowledgeRecrawlService } from "../services/knowledgeRecrawlService.js";
import { NotificationService } from "../services/notificationService.js";
import { ProfileAvatarService } from "../services/profileAvatarService.js";
import { publishIngestion } from "../services/queueService.js";
import { SlaEscalationService } from "../services/slaEscalationService.js";
import { SupportAutomationService } from "../services/supportAutomationService.js";
import { SupportCoverageService } from "../services/supportCoverageService.js";
import { WebhookDeliverySweepService } from "../services/webhookDeliverySweepService.js";
import type { SweepDefinition } from "./sweepRegistry.js";

const SWEEP_TENANT_CONCURRENCY = Math.max(
  1,
  Math.min(16, Number(process.env.WORKER_TENANT_CONCURRENCY || 4)),
);

async function forEachActiveTenantPage(
  isShuttingDown: () => boolean,
  visitor: (organizationId: string) => Promise<void>,
): Promise<void> {
  let cursor: string | undefined;
  while (!isShuttingDown()) {
    const tenants = await db
      .select({ id: organizations.id })
      .from(organizations)
      .where(
        cursor
          ? and(
              eq(organizations.status, "active"),
              gt(organizations.id, cursor),
            )
          : eq(organizations.status, "active"),
      )
      .orderBy(organizations.id)
      .limit(100);
    if (!tenants.length) return;

    for (let i = 0; i < tenants.length; i += SWEEP_TENANT_CONCURRENCY) {
      if (isShuttingDown()) return;
      const batch = tenants.slice(i, i + SWEEP_TENANT_CONCURRENCY);
      await Promise.all(batch.map((tenant) => visitor(tenant.id)));
    }
    cursor = tenants[tenants.length - 1].id;
  }
}

export function buildWorkerSweeps(): readonly SweepDefinition[] {
  return [
    {
      name: "dispatch",
      intervalMs: Number(process.env.INGESTION_DISPATCH_SWEEP_MS || 20_000),
      failureLogEvent: "ingestion.dispatch_retry_pending",
      run: async (isShuttingDown) => {
        await forEachActiveTenantPage(
          isShuttingDown,
          async (organizationId) => {
            const pending = await IngestionJobService.pending(organizationId);
            for (const ref of pending) await publishIngestion(ref);
          },
        );
      },
    },
    {
      name: "auto_close",
      intervalMs: Number(
        process.env.CONVERSATION_AUTO_CLOSE_SWEEP_MS || 60_000,
      ),
      failureLogEvent: "conversation.auto_close_retry_pending",
      run: async (isShuttingDown) => {
        await forEachActiveTenantPage(
          isShuttingDown,
          async (organizationId) => {
            await ConversationAutoCloseService.closeDue(organizationId);
          },
        );
      },
    },
    {
      name: "webhook_sweep",
      intervalMs: Number(process.env.WEBHOOK_DELIVERY_SWEEP_MS || 5_000),
      failureLogEvent: "webhook.delivery_sweep_failed",
      run: async (isShuttingDown) => {
        const result =
          await WebhookDeliverySweepService.sweepAll(isShuttingDown);
        if (result.delivered || result.failed) {
          logger.info("webhook.delivery_sweep", result);
        }
      },
    },
    {
      name: "integration_sync",
      intervalMs: Number(process.env.INTEGRATION_SYNC_SWEEP_MS || 5_000),
      failureLogEvent: "integration.sync_sweep_failed",
      run: async (isShuttingDown) => {
        const result = await IntegrationSyncService.sweepAll(isShuttingDown);
        if (result.processed) {
          logger.info("integration.sync_sweep", result);
        }
      },
    },
    {
      name: "integration_inbound",
      intervalMs: Number(process.env.INTEGRATION_INBOUND_SWEEP_MS || 5_000),
      failureLogEvent: "integration.inbound_sweep_failed",
      run: async (isShuttingDown) => {
        const result = await IntegrationInboundService.sweepAll(isShuttingDown);
        if (result.processed) {
          logger.info("integration.inbound_sweep", result);
        }
      },
    },
    {
      name: "calendar_sync",
      intervalMs: Number(process.env.CALENDAR_SYNC_SWEEP_MS || 5_000),
      failureLogEvent: "calendar.sync_sweep_failed",
      run: async (isShuttingDown) => {
        const result =
          await BookingCalendarSyncService.sweepAll(isShuttingDown);
        if (result.processed) {
          logger.info("calendar.sync_sweep", result);
        }
      },
    },
    {
      name: "storage_cleanup",
      intervalMs: Number(process.env.STORAGE_CLEANUP_SWEEP_MS || 60_000),
      failureLogEvent: "storage.cleanup_failed",
      run: async (isShuttingDown) => {
        let tenantObjectsDeleted = 0;
        await forEachActiveTenantPage(
          isShuttingDown,
          async (organizationId) => {
            try {
              tenantObjectsDeleted +=
                await FileObjectService.cleanupForOrganization(organizationId);
            } catch {
              logger.warn("storage.tenant_cleanup_failed", { organizationId });
            }
          },
        );
        const avatarObjectsDeleted = isShuttingDown()
          ? 0
          : await ProfileAvatarService.cleanupExpiredUploads(200);
        const deleted = tenantObjectsDeleted + avatarObjectsDeleted;
        if (deleted) {
          logger.info("storage.cleanup_completed", {
            deleted,
            tenantObjectsDeleted,
            avatarObjectsDeleted,
          });
        }
      },
    },
    {
      name: "knowledge_recrawl",
      intervalMs: Number(process.env.KNOWLEDGE_RECRAWL_SWEEP_MS || 60_000),
      failureLogEvent: "knowledge.recrawl_sweep_failed",
      run: async (isShuttingDown) => {
        let claimed = 0;
        let dispatched = 0;
        let failed = 0;
        await forEachActiveTenantPage(
          isShuttingDown,
          async (organizationId) => {
            const result =
              await KnowledgeRecrawlService.dispatchDueForOrganization(
                organizationId,
              );
            claimed += result.claimed;
            dispatched += result.dispatched;
            failed += result.failed;
          },
        );
        if (claimed || failed) {
          logger.info("knowledge.recrawl_sweep", {
            claimed,
            dispatched,
            failed,
          });
        }
      },
    },
    {
      name: "notification_sweep",
      intervalMs: Number(process.env.NOTIFICATION_SWEEP_MS || 60_000),
      failureLogEvent: "notifications.sweep_failed",
      run: async (isShuttingDown) => {
        let bookingNotifications = 0;
        let ticketNotifications = 0;
        await forEachActiveTenantPage(
          isShuttingDown,
          async (organizationId) => {
            await withDatabaseTenantContext(async () => {
              setDatabaseTenant(organizationId);
              try {
                const result =
                  await NotificationService.sweepOrganization(organizationId);
                bookingNotifications += result.bookingNotifications;
                ticketNotifications += result.ticketNotifications;
              } catch (error) {
                logger.warn("notifications.tenant_sweep_failed", {
                  organizationId,
                  message: (error as Error).message,
                });
              }
              try {
                const coverage =
                  await SupportCoverageService.sweepOrganization(
                    organizationId,
                  );
                if (coverage.redistributed || coverage.assigned) {
                  logger.info("support.coverage_sweep", {
                    organizationId,
                    ...coverage,
                  });
                }
                await SlaEscalationService.sweepOrganization(organizationId);
                const automations =
                  await SupportAutomationService.sweepIdle(organizationId);
                if (automations.applied) {
                  logger.info("support.automation_idle_sweep", {
                    organizationId,
                    ...automations,
                  });
                }
              } catch (error) {
                logger.warn("support.coverage_sweep_failed", {
                  organizationId,
                  message: (error as Error).message,
                });
              }
            });
          },
        );
        if (bookingNotifications || ticketNotifications) {
          logger.info("notifications.sweep", {
            bookingNotifications,
            ticketNotifications,
          });
        }
      },
    },
  ];
}
