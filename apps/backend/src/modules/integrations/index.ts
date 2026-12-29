import type { BackendModule } from "../../core/module.js";
import integrationConnectionsRouter from "../../routes/integrationConnections.js";
import integrationInboundRouter from "../../routes/integrationInbound.js";
import integrationSyncRouter from "../../routes/integrationSync.js";
import webhooksRouter from "../../routes/webhooks.js";
import { registerIntegrationSyncBridge } from "../../services/integrationSyncBridge.js";
import { registerWebhookDomainBridge } from "../../services/webhookDomainBridge.js";

export const integrationsModule: BackendModule = {
  name: "integrations",
  registerBridges() {
    registerWebhookDomainBridge();
    registerIntegrationSyncBridge();
  },
  mount(router) {
    router.use("/v1/webhooks", webhooksRouter);
    router.use("/v1/integrations/zendesk/inbound", integrationInboundRouter);
    router.use("/v1/integrations/sync", integrationSyncRouter);
    router.use("/v1/integrations", integrationConnectionsRouter);
  },
};
