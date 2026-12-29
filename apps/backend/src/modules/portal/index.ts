import type { BackendModule } from "../../core/module.js";
import customerPortalRouter from "../../routes/customerPortal.js";
import customerPortalAttachmentsRouter from "../../routes/customerPortalAttachments.js";
import visitorMemoryRouter from "../../routes/visitorMemory.js";
import widgetRouter from "../../routes/widget.js";
import widgetPrivacyRouter from "../../routes/widgetPrivacy.js";

export const portalModule: BackendModule = {
  name: "portal",
  mount(router) {
    router.use("/v1/widget/privacy", widgetPrivacyRouter);
    router.use("/v1/widget", widgetRouter);
    router.use("/v1/customer-portal", customerPortalAttachmentsRouter);
    router.use("/v1/customer-portal", customerPortalRouter);
    router.use("/v1/visitor-memory", visitorMemoryRouter);
  },
};
