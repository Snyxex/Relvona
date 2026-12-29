import type { BackendModule } from "../../core/module.js";
import adminSettingsRouter from "../../routes/adminSettings.js";
import employeeDirectoryRouter from "../../routes/employeeDirectory.js";
import mailServerSettingsRouter from "../../routes/mailServerSettings.js";
import storageRouter from "../../routes/storage.js";

export const tenancyModule: BackendModule = {
  name: "tenancy",
  mount(router) {
    router.use("/v1/admin/mail-server", mailServerSettingsRouter);
    router.use("/v1/admin/employees", employeeDirectoryRouter);
    router.use("/v1/admin", adminSettingsRouter);
    router.use("/v1/storage", storageRouter);
  },
};
