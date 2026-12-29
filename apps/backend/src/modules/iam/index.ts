import type { BackendModule } from "../../core/module.js";
import authRouter from "../../routes/auth.js";
import organizationsRouter from "../../routes/organizations.js";
import platformAdminRouter from "../../routes/platformAdmin.js";

export const iamModule: BackendModule = {
  name: "iam",
  mount(router) {
    router.use("/v1/auth", authRouter);
    router.use("/v1/organizations", organizationsRouter);
    router.use("/v1/platform-admin", platformAdminRouter);
  },
};
