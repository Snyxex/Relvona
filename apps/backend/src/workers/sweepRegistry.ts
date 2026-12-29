import { logger } from "../observability/logger.js";

export interface SweepDefinition {
  name: string;
  intervalMs: number;
  failureLogEvent: string;
  run: (isShuttingDown: () => boolean) => Promise<void>;
}

export class SweepRegistry {
  private readonly timers: ReturnType<typeof setInterval>[] = [];
  private readonly inFlight = new Map<string, Promise<void>>();
  private shuttingDown = false;

  isShuttingDown = (): boolean => this.shuttingDown;

  register(def: SweepDefinition): void {
    const trigger = () => {
      if (this.inFlight.has(def.name) || this.shuttingDown) return;
      const promise = def
        .run(this.isShuttingDown)
        .catch(() => logger.warn(def.failureLogEvent))
        .finally(() => {
          this.inFlight.delete(def.name);
        });
      this.inFlight.set(def.name, promise);
    };

    const timer = setInterval(trigger, def.intervalMs);
    this.timers.push(timer);
    trigger();
  }

  async stopAndDrain(): Promise<void> {
    this.shuttingDown = true;
    for (const timer of this.timers) {
      clearInterval(timer);
    }
    await Promise.allSettled([...this.inFlight.values()]);
  }
}
