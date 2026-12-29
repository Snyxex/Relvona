import { runStandalone, type SqlRunner } from "./_shared.js";

export async function runEnsureVectorExtension(client: SqlRunner): Promise<void> {
  await client.query("CREATE EXTENSION IF NOT EXISTS vector");
  console.log("Verified pgvector extension.");
}

if (require.main === module) {
  runStandalone("ensureVectorExtension", runEnsureVectorExtension).catch(
    (error) => {
      console.error("pgvector extension setup failed:", error);
      process.exitCode = 1;
    },
  );
}
