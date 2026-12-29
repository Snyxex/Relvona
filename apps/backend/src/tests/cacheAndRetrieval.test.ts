import assert from "node:assert/strict";
import { TtlCache } from "../core/cache.js";
import { fuseHybridRetrievalResults } from "../services/ragService.js";

async function run() {
  // 1. Bounded LRU eviction & request coalescing
  const cache = new TtlCache<number>("test-lru", 5_000, 2);
  let loads = 0;
  const [a1, a2] = await Promise.all([
    cache.getOrLoad("org1:admin", async () => {
      loads += 1;
      await new Promise((resolve) => setTimeout(resolve, 10));
      return 42;
    }),
    cache.getOrLoad("org1:admin", async () => {
      loads += 1;
      return 99;
    }),
  ]);
  assert.equal(loads, 1, "concurrent misses for the same key must coalesce");
  assert.equal(a1, 42);
  assert.equal(a2, 42);

  cache.set("org2:agent", 2);
  assert.equal(cache.get("org1:admin"), 42); // refresh LRU
  cache.set("org3:viewer", 3);
  assert.equal(
    cache.get("org2:agent"),
    undefined,
    "least recently used key evicted",
  );
  assert.equal(cache.get("org1:admin"), 42);

  cache.invalidate("org1:*", false);
  assert.equal(
    cache.get("org1:admin"),
    undefined,
    "prefix invalidation clears matching keys",
  );
  assert.equal(cache.get("org3:viewer"), 3);

  // 2. Hybrid RRF fusion boosts chunks ranked by both vector and keyword FTS
  const fused = fuseHybridRetrievalResults(
    [
      {
        chunkId: "vec-only-1",
        content: "general info",
        similarity: 0.81,
        metadata: {},
      },
      {
        chunkId: "shared-best",
        content: "ERR-4092 SAML assertion expired",
        similarity: 0.78,
        metadata: {},
      },
    ],
    [
      {
        chunkId: "shared-best",
        content: "ERR-4092 SAML assertion expired",
        similarity: 0.9,
        metadata: {},
      },
      {
        chunkId: "exact-sku",
        content: "SKU-9981 hardware reset procedure",
        similarity: 0.5,
        metadata: {},
      },
    ],
    3,
  );
  assert.equal(fused.length, 3);
  assert.equal(
    fused[0].chunkId,
    "shared-best",
    "overlap between vector and lexical must rank highest",
  );
  assert.ok(
    fused.some((item) => item.chunkId === "exact-sku"),
    "lexical-only hit must survive fusion",
  );

  console.log("Cache LRU coalescing and hybrid RRF fusion tests passed.");
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
