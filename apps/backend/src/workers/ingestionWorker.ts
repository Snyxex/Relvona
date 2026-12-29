import { createHash } from "node:crypto";
import { trace } from "@opentelemetry/api";
import { Worker } from "bullmq";
import type Redis from "ioredis";
import {
  setLogContext,
  withLogContext,
  logger,
} from "../observability/logger.js";
import { IngestionJobService } from "../services/ingestionJobService.js";
import type {
  IngestionInput,
  IngestionReference,
} from "../services/ingestionTypes.js";

type LegacyJob = {
  type: "document" | "pdf" | "crawl";
  organizationId: string;
  knowledgeBaseId: string;
  title: string;
  sourceType: "document" | "faq";
  content: string;
  filePath: string;
  targetUrl: string;
  maxPages?: number;
};

export function createIngestionWorker(
  connection: Redis,
): Worker<IngestionReference | LegacyJob> {
  const worker = new Worker<IngestionReference | LegacyJob>(
    "ingestion",
    async (job) =>
      trace
        .getTracer("ingestion-worker")
        .startActiveSpan("ingestion.process", async (span) =>
          withLogContext({ jobId: String(job.id) }, async () => {
            try {
              setLogContext({ organizationId: job.data.organizationId });
              let ref: IngestionReference;
              if ("jobId" in job.data) {
                ref = job.data;
              } else {
                const old = job.data;
                if (old.type === "pdf") {
                  throw new Error(
                    "Legacy PDF queue payload rejected: upload again to move data into object storage",
                  );
                }
                const input: IngestionInput =
                  old.type === "crawl"
                    ? {
                        type: "website",
                        knowledgeBaseId: old.knowledgeBaseId,
                        title: old.targetUrl,
                        targetUrl: old.targetUrl,
                        maxPages: old.maxPages ?? 20,
                        maxDepth: 2,
                      }
                    : {
                        type: old.sourceType,
                        knowledgeBaseId: old.knowledgeBaseId,
                        title: old.title,
                        content: old.content,
                      };
                const hex = createHash("sha256")
                  .update(`legacy-ingestion:${old.organizationId}:${job.id}`)
                  .digest("hex");
                const legacyId = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
                ref = await IngestionJobService.submit(
                  old.organizationId,
                  input,
                  undefined,
                  legacyId,
                );
              }
              return await IngestionJobService.process(ref);
            } finally {
              span.end();
            }
          }),
        ),
    {
      connection,
      concurrency: Number(process.env.INGESTION_WORKER_CONCURRENCY || 2),
    },
  );

  worker.on("error", () => logger.warn("ingestion.worker_error"));
  worker.on("completed", (job) =>
    logger.info("ingestion.delivery_completed", {
      jobId: String(job.id),
      organizationId: job.data.organizationId,
    }),
  );
  worker.on("failed", (job) =>
    logger.error("ingestion.delivery_failed", {
      jobId: job?.id,
      organizationId: job?.data.organizationId,
    }),
  );

  return worker;
}
