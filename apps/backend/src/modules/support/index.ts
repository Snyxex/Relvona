import type { BackendModule } from "../../core/module.js";
import agentsRouter from "../../routes/agents.js";
import analyticsRouter from "../../routes/analytics.js";
import attachmentsRouter from "../../routes/attachments.js";
import conversationsRouter from "../../routes/conversations.js";
import customersRouter from "../../routes/customers.js";
import notificationsRouter from "../../routes/notifications.js";
import supportAutomationsRouter from "../../routes/supportAutomations.js";
import supportTeamsRouter from "../../routes/supportTeams.js";
import ticketsRouter from "../../routes/tickets.js";
import { registerSupportAutomationBridge } from "../../services/supportAutomationBridge.js";
import { registerTeamRoutingBridge } from "../../services/teamRoutingBridge.js";

export const supportModule: BackendModule = {
  name: "support",
  registerBridges() {
    registerTeamRoutingBridge();
    registerSupportAutomationBridge();
  },
  mount(router) {
    router.use("/v1/conversations", conversationsRouter);
    router.use("/v1/tickets", ticketsRouter);
    router.use("/v1/customers", customersRouter);
    router.use("/v1/agents", agentsRouter);
    router.use("/v1/analytics", analyticsRouter);
    router.use("/v1/notifications", notificationsRouter);
    router.use("/v1/support-teams", supportTeamsRouter);
    router.use("/v1/support-automations", supportAutomationsRouter);
    router.use("/v1/attachments", attachmentsRouter);
  },
};
