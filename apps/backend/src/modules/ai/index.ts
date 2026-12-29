import type { BackendModule } from "../../core/module.js";
import assistantsRouter from "../../routes/assistants.js";
import assistantVersionsRouter from "../../routes/assistantVersions.js";
import toolsRouter from "../../routes/tools.js";

export const aiModule: BackendModule = {
  name: "ai",
  mount(router) {
    router.use("/v1/assistants", assistantsRouter);
    router.use("/v1/assistants", assistantVersionsRouter);
    router.use("/v1/tools", toolsRouter);
  },
};
