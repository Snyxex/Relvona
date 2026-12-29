import { runStandalone, type SqlRunner } from "./_shared.js";

export async function runEnsureProfileAvatarUploadSchema(
  client: SqlRunner,
): Promise<void> {
  await client.query(`
    CREATE TABLE IF NOT EXISTS profile_avatar_uploads (
      id uuid PRIMARY KEY,
      user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      storage_key text NOT NULL UNIQUE,
      mime_type text NOT NULL,
      expected_size integer NOT NULL,
      status text NOT NULL DEFAULT 'PENDING_UPLOAD',
      expires_at timestamp NOT NULL,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )
  `);
  await client.query(`
    CREATE INDEX IF NOT EXISTS profile_avatar_uploads_cleanup_idx
      ON profile_avatar_uploads (status, expires_at)
  `);
  await client.query(`
    CREATE INDEX IF NOT EXISTS profile_avatar_uploads_user_idx
      ON profile_avatar_uploads (user_id, status)
  `);
  console.log("[db] profile avatar upload registry ready");
}

if (require.main === module) {
  runStandalone(
    "ensureProfileAvatarUploadSchema",
    runEnsureProfileAvatarUploadSchema,
  ).catch((error) => {
    console.error("[db] failed to ensure profile avatar upload registry", error);
    process.exitCode = 1;
  });
}
