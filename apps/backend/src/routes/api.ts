import { Router } from "express";
import type { BackendModule } from "../core/module.js";
import { aiModule } from "../modules/ai/index.js";
import { iamModule } from "../modules/iam/index.js";
import { integrationsModule } from "../modules/integrations/index.js";
import { knowledgeModule } from "../modules/knowledge/index.js";
import { portalModule } from "../modules/portal/index.js";
import { schedulingModule } from "../modules/scheduling/index.js";
import { supportModule } from "../modules/support/index.js";
import { tenancyModule } from "../modules/tenancy/index.js";

export const BACKEND_MODULES: readonly BackendModule[] = [
  iamModule,
  aiModule,
  knowledgeModule,
  supportModule,
  portalModule,
  schedulingModule,
  integrationsModule,
  tenancyModule,
];

let bridgesRegistered = false;

export function registerModuleBridges(): void {
  if (bridgesRegistered) return;
  bridgesRegistered = true;
  for (const mod of BACKEND_MODULES) {
    mod.registerBridges?.();
  }
}

export function createApiRouter(): Router {
  registerModuleBridges();
  const router = Router();
  for (const mod of BACKEND_MODULES) {
    mod.mount(router);
  }
  return router;
}

export default createApiRouter();
