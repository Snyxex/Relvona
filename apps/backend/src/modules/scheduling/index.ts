import type { BackendModule } from "../../core/module.js";
import calendarOAuthRouter from "../../routes/calendarOAuth.js";
import schedulingRouter from "../../routes/scheduling.js";
import { registerBookingEmailNotificationBridge } from "../../services/bookingEmailNotificationBridge.js";

export const schedulingModule: BackendModule = {
  name: "scheduling",
  registerBridges() {
    registerBookingEmailNotificationBridge();
  },
  mount(router) {
    router.use("/v1/scheduling", schedulingRouter);
    router.use("/v1/calendar-oauth", calendarOAuthRouter);
  },
};
