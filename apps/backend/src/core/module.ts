import type { Router } from "express";

export interface BackendModule {
  readonly name: string;
  mount(router: Router): void;
  registerBridges?(): void;
}
