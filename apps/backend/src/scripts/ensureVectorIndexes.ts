import { runStandalone, type SqlRunner } from "./_shared.js";

export async function runEnsureVectorIndexes(client: SqlRunner): Promise<void> {
  await client.query(
    "CREATE INDEX IF NOT EXISTS document_chunks_embedding_hnsw_idx ON document_chunks USING hnsw (embedding vector_cosine_ops) WITH (m = 16, ef_construction = 64) WHERE embedding IS NOT NULL",
  );
  console.log("Verified pgvector HNSW index for document chunks.");
}

if (require.main === module) {
  runStandalone("ensureVectorIndexes", runEnsureVectorIndexes).catch(
    (error) => {
      console.error("pgvector index setup failed:", error);
      process.exit(1);
    },
  );
}
