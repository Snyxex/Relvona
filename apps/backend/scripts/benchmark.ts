import { TtlCache } from "../src/core/cache.js";
import { fuseHybridRetrievalResults } from "../src/services/ragService.js";

function percentile(sorted: number[], p: number): number {
  if (!sorted.length) return 0;
  const idx = Math.min(
    sorted.length - 1,
    Math.floor((p / 100) * sorted.length),
  );
  return sorted[idx];
}

async function main() {
  const cache = new TtlCache<number>("benchmark-cache", 60_000, 10_000);
  for (let i = 0; i < 5_000; i += 1) {
    cache.set(`tenant-${i % 100}:role-${i % 4}`, i);
  }

  const cacheSamples: number[] = [];
  for (let i = 0; i < 10_000; i += 1) {
    const start = performance.now();
    cache.get(`tenant-${i % 100}:role-${i % 4}`);
    cacheSamples.push(performance.now() - start);
  }
  cacheSamples.sort((a, b) => a - b);

  // Single-flight coalescing benchmark
  let loaderCalls = 0;
  const coalesceStart = performance.now();
  await Promise.all(
    Array.from({ length: 50 }, () =>
      cache.getOrLoad("coalesce-key", async () => {
        loaderCalls += 1;
        await new Promise((resolve) => setTimeout(resolve, 5));
        return 1;
      }),
    ),
  );
  const coalesceDurationMs = performance.now() - coalesceStart;

  // Hybrid RRF benchmark over 500 vector + 500 lexical candidates
  const vec = Array.from({ length: 500 }, (_, i) => ({
    chunkId: `vec-${i}`,
    content: `Chunk content ${i}`,
    similarity: 0.95 - i * 0.001,
    metadata: {},
  }));
  const lex = Array.from({ length: 500 }, (_, i) => ({
    chunkId: i % 3 === 0 ? `vec-${i}` : `lex-${i}`,
    content: `Chunk lexical ${i}`,
    similarity: 0.9 - i * 0.001,
    metadata: {},
  }));
  const rrfSamples: number[] = [];
  for (let i = 0; i < 200; i += 1) {
    const start = performance.now();
    fuseHybridRetrievalResults(vec, lex, 6);
    rrfSamples.push(performance.now() - start);
  }
  rrfSamples.sort((a, b) => a - b);

  console.log(
    JSON.stringify(
      {
        ttlCacheHitP95Ms: Number(percentile(cacheSamples, 95).toFixed(4)),
        coalesced50MissesLoaderCalls: loaderCalls,
        coalesced50MissesMs: Number(coalesceDurationMs.toFixed(2)),
        hybridRrf500x2P95Ms: Number(percentile(rrfSamples, 95).toFixed(4)),
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
