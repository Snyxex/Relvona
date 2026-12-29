import { runStandalone, type SqlRunner } from "./_shared.js";

export async function runEnsureMailServerSchema(
  client: SqlRunner,
): Promise<void> {
  await client.query(`
    CREATE TABLE IF NOT EXISTS mail_server_settings (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      organization_id uuid NOT NULL UNIQUE REFERENCES organizations(id) ON DELETE CASCADE,
      enabled boolean NOT NULL DEFAULT false,
      host text,
      port integer NOT NULL DEFAULT 587 CHECK (port > 0 AND port <= 65535),
      security text NOT NULL DEFAULT 'starttls' CHECK (security IN ('none', 'starttls', 'tls')),
      username text,
      password_encrypted text,
      from_email text,
      from_name text NOT NULL DEFAULT 'Relvona',
      reply_to text,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )
  `);
  await client.query(
    "CREATE UNIQUE INDEX IF NOT EXISTS mail_server_settings_org_unique ON mail_server_settings (organization_id)",
  );
  await client.query("ALTER TABLE mail_server_settings ENABLE ROW LEVEL SECURITY");
  await client.query("ALTER TABLE mail_server_settings FORCE ROW LEVEL SECURITY");
  await client.query(
    "DROP POLICY IF EXISTS supportai_tenant_isolation ON mail_server_settings",
  );
  await client.query(`CREATE POLICY supportai_tenant_isolation ON mail_server_settings
    USING (organization_id::text = current_setting('app.organization_id', true))
    WITH CHECK (organization_id::text = current_setting('app.organization_id', true))`);
}

if (require.main === module) {
  runStandalone("ensureMailServerSchema", runEnsureMailServerSchema).catch(
    (error) => {
      console.error(error);
      process.exitCode = 1;
    },
  );
}
