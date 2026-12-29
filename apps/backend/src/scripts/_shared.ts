import "dotenv/config";
import pg from "pg";

export type SqlRunner = {
  query: pg.Client["query"];
};

export async function runStandalone(
  label: string,
  fn: (client: pg.Client) => Promise<void>,
): Promise<void> {
  const connectionString =
    process.env.DATABASE_ADMIN_URL || process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      `DATABASE_ADMIN_URL or DATABASE_URL is required (${label})`,
    );
  }
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    await fn(client);
  } finally {
    await client.end();
  }
}
