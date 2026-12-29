import "dotenv/config";
import "./observability/tracing.js";
import http from "node:http";
import { createApp, createRealtimeServer } from "./app.js";
import { validateRuntimeConfiguration } from "./config/runtime.js";
import { closeCachePubSub } from "./core/cache.js";
import { closeDatabasePool } from "./db/index.js";
import { logger } from "./observability/logger.js";
import { shutdownTracing } from "./observability/tracing.js";
import { closeHealthDependencies } from "./services/healthService.js";
import { closeQueues } from "./services/queueService.js";
import { closeSchedulingMutationLockPool } from "./services/schedulingMutationLockService.js";

validateRuntimeConfiguration();

const app = createApp();
const server = http.createServer(app);
server.requestTimeout = Number(process.env.HTTP_REQUEST_TIMEOUT_MS || 65_000);
server.headersTimeout = Math.min(server.requestTimeout, 60_000);
server.keepAliveTimeout = 5_000;

const { io, redisClients: socketRedisClients } = createRealtimeServer(server);

const PORT = process.env.PORT || 8080;

server.listen(PORT, () => {
  logger.info("server.started", { port: PORT });
});

let shuttingDown = false;
async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info("server.shutdown_started", { signal });
  const forceTimer = setTimeout(
    () => {
      logger.error("server.shutdown_timeout", {
        timeoutMs: Number(process.env.SHUTDOWN_TIMEOUT_MS || 30_000),
      });
      process.exit(1);
    },
    Number(process.env.SHUTDOWN_TIMEOUT_MS || 30_000),
  );
  forceTimer.unref();
  try {
    const serverClosed = new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
    await new Promise<void>((resolve) => io.close(() => resolve()));
    await serverClosed;
    await Promise.allSettled([
      closeQueues(),
      closeHealthDependencies(),
      closeSchedulingMutationLockPool(),
      closeCachePubSub(),
      Promise.all(
        socketRedisClients.map((client) =>
          client.quit().catch(() => client.disconnect()),
        ),
      ),
    ]);
    await closeDatabasePool();
    await shutdownTracing();
    logger.info("server.shutdown_complete", { signal });
    process.exitCode = 0;
  } catch (error) {
    logger.error("server.shutdown_failed", {
      error: (error as Error).message,
    });
    process.exitCode = 1;
  } finally {
    clearTimeout(forceTimer);
  }
}

process.once("SIGTERM", () => {
  void shutdown("SIGTERM");
});
process.once("SIGINT", () => {
  void shutdown("SIGINT");
});
