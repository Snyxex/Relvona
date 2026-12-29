import { PLATFORM_ADMIN_ROLE } from "../db/platformRoles.js";
import { runStandalone, type SqlRunner } from "./_shared.js";

export async function runMigratePlatformRoles(client: SqlRunner): Promise<void> {
  await client.query("BEGIN");
  try {
    await client.query("SELECT pg_advisory_xact_lock(724021)");

    const legacyAdmins = await client.query<{ id: string }>(
      "SELECT id FROM users WHERE system_role = 'superadmin' ORDER BY created_at ASC FOR UPDATE",
    );

    if ((legacyAdmins.rowCount ?? 0) > 1) {
      throw new Error("MULTIPLE_LEGACY_PLATFORM_ADMINS_REQUIRE_MANUAL_REVIEW");
    }

    const legacyAdmin = legacyAdmins.rows[0];
    if (legacyAdmin) {
      // Never silently elevate a different user from a stale legacy marker.
      const existing = await client.query<{ user_id: string }>(
        "SELECT user_id FROM platform_roles WHERE role = $1",
        [PLATFORM_ADMIN_ROLE],
      );
      if (
        existing.rows.length &&
        !existing.rows.some((row) => row.user_id === legacyAdmin.id)
      ) {
        throw new Error(
          "LEGACY_PLATFORM_ADMIN_CONFLICT_REQUIRES_MANUAL_REVIEW",
        );
      }
      await client.query(
        `INSERT INTO platform_roles (user_id, role)
         VALUES ($1, $2)
         ON CONFLICT (user_id) DO UPDATE SET role = EXCLUDED.role`,
        [legacyAdmin.id, PLATFORM_ADMIN_ROLE],
      );
      await client.query(
        "UPDATE users SET system_role = 'user', updated_at = now() WHERE id = $1",
        [legacyAdmin.id],
      );
    }

    await client.query("COMMIT");
    console.log(
      `Platform role migration complete${legacyAdmin ? ` for user ${legacyAdmin.id}` : " (no legacy superadmin found)"}.`,
    );
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  }
}

if (require.main === module) {
  runStandalone("migratePlatformRoles", runMigratePlatformRoles).catch(
    (error) => {
      console.error("Platform role migration failed", error);
      process.exitCode = 1;
    },
  );
}
