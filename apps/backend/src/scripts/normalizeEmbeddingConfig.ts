import { runStandalone, type SqlRunner } from "./_shared.js";

export async function runNormalizeEmbeddingConfig(
  client: SqlRunner,
): Promise<void> {
  const result = await client.query(`
    UPDATE assistants
    SET embedding_provider = 'openai',
        embedding_model = 'text-embedding-3-small',
        embedding_base_url = NULL,
        updated_at = NOW()
    WHERE embedding_provider IS DISTINCT FROM 'openai'
       OR embedding_model IS DISTINCT FROM 'text-embedding-3-small'
       OR embedding_base_url IS NOT NULL
  `);
  console.log(
    `Normalized ${result.rowCount || 0} assistant embedding configuration(s) to the shared 1536-dimensional OpenAI index.`,
  );
}

if (require.main === module) {
  runStandalone(
    "normalizeEmbeddingConfig",
    runNormalizeEmbeddingConfig,
  ).catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
