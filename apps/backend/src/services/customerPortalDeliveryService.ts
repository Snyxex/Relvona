import { logger } from "../observability/logger.js";
import { pinnedFetch } from "./networkSafety.js";
import { assertWebhookUrlAllowed, webhookSafetyPolicy } from "./webhookSecurity.js";

export class CustomerPortalDeliveryService {
  static async sendMagicLink(data: { organizationId: string; email: string; magicLink: string; purpose: "verify" | "login" }) {
    const webhookUrl = process.env.PORTAL_MAGIC_LINK_WEBHOOK_URL;
    if (!webhookUrl) {
      if (process.env.NODE_ENV === "production") throw new Error("PORTAL_MAGIC_LINK_WEBHOOK_URL is required when customer portal delivery is enabled");
      logger.info("customer_portal.magic_link.dev_skipped", { organizationId: data.organizationId, purpose: data.purpose });
      return;
    }

    await assertWebhookUrlAllowed(webhookUrl);
    const response = await pinnedFetch(
      webhookUrl,
      {
        method: "POST",
        timeoutMs: 10_000,
        maxResponseBytes: 256 * 1024,
        headers: {
          "Content-Type": "application/json",
          ...(process.env.PORTAL_MAGIC_LINK_WEBHOOK_SECRET ? { Authorization: `Bearer ${process.env.PORTAL_MAGIC_LINK_WEBHOOK_SECRET}` } : {}),
        },
        body: JSON.stringify({
          type: "customer_portal.magic_link",
          organizationId: data.organizationId,
          recipient: data.email,
          purpose: data.purpose,
          magicLink: data.magicLink,
        }),
      },
      webhookSafetyPolicy(),
    );
    if (!response.ok) throw new Error(`Portal delivery webhook returned ${response.status}`);
  }
}
