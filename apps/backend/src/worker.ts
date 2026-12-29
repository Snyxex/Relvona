import "dotenv/config";
import "./observability/tracing.js";
import Redis from "ioredis";
import { validateRuntimeConfiguration } from "./config/runtime.js";
import { closeCachePubSub } from "./core/cache.js";
import { closeDatabasePool } from "./db/index.js";
import { logger } from "./observability/logger.js";
import { shutdownTracing } from "./observability/tracing.js";
import { closeQueues } from "./services/queueService.js";
import { createIngestionWorker } from "./workers/ingestionWorker.js";
import { SweepRegistry } from "./workers/sweepRegistry.js";
import { buildWorkerSweeps } from "./workers/tenantSweeps.js";

validateRuntimeConfiguration();
const redisUrl = process.env.REDIS_URL;
if (!redisUrl) {
  throw new Error("REDIS_URL is required for the ingestion worker");
}

const connection = new Redis(redisUrl, { maxRetriesPerRequest: null });
connection.on("error", () => logger.warn("ingestion.worker_redis_unavailable"));

const worker = createIngestionWorker(connection);
const sweeps = new SweepRegistry();
for (const sweep of buildWorkerSweeps()) {
  sweeps.register(sweep);
}

let shuttingDown = false;
async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info("worker.shutdown_started", { signal });
  const timer = setTimeout(
    () => {
      logger.error("worker.shutdown_timeout");
      process.exit(1);
    },
    Number(process.env.SHUTDOWN_TIMEOUT_MS || 30_000),
  );
  timer.unref();
  try {
    await worker.close();
    await sweeps.stopAndDrain();
    await closeQueues();
    await closeCachePubSub();
    connection.disconnect();
    await closeDatabasePool();
    await shutdownTracing();
    logger.info("worker.shutdown_complete", { signal });
    process.exitCode = 0;
  } catch {
    process.exitCode = 1;
  } finally {
    clearTimeout(timer);
  }
}

process.once("SIGTERM", () => {
  void shutdown("SIGTERM");
});
process.once("SIGINT", () => {
  void shutdown("SIGINT");
});
