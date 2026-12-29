import type { BackendModule } from "../../core/module.js";
import knowledgeRouter from "../../routes/knowledge.js";
import knowledgeCollectionsRouter from "../../routes/knowledgeCollections.js";
import knowledgeIntelligenceRouter from "../../routes/knowledgeIntelligence.js";
import knowledgeRevisionsRouter from "../../routes/knowledgeRevisions.js";

export const knowledgeModule: BackendModule = {
  name: "knowledge",
  mount(router) {
    router.use("/v1/knowledge", knowledgeRouter);
    router.use("/v1/knowledge-intelligence", knowledgeIntelligenceRouter);
    router.use("/v1/knowledge-collections", knowledgeCollectionsRouter);
    router.use("/v1/knowledge-revisions", knowledgeRevisionsRouter);
  },
};
