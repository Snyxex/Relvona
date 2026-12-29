import "dotenv/config";
import { spawnSync } from "node:child_process";
import pg from "pg";
import type { SqlRunner } from "../scripts/_shared.js";
import { runEnableRls } from "../scripts/enableRls.js";
import { runEnsureAgentInboxSchema } from "../scripts/ensureAgentInboxSchema.js";
import { runEnsureApplicationSchema } from "../scripts/ensureApplicationSchema.js";
import { runEnsureAuthSecuritySchema } from "../scripts/ensureAuthSecuritySchema.js";
import { runEnsureEmployeeDirectorySchema } from "../scripts/ensureEmployeeDirectorySchema.js";
import { runEnsureIngestionSchema } from "../scripts/ensureIngestionSchema.js";
import { runEnsureKnowledgeRetrievalTracking } from "../scripts/ensureKnowledgeRetrievalTracking.js";
import { runEnsureKnowledgeRevisionTracking } from "../scripts/ensureKnowledgeRevisionTracking.js";
import { runEnsureMailServerSchema } from "../scripts/ensureMailServerSchema.js";
import { runEnsurePerformanceIndexes } from "../scripts/ensurePerformanceIndexes.js";
import { runEnsurePlatformAuditSchema } from "../scripts/ensurePlatformAuditSchema.js";
import { runEnsurePlatformRolesSchema } from "../scripts/ensurePlatformRolesSchema.js";
import { runEnsureProfileAvatarUploadSchema } from "../scripts/ensureProfileAvatarUploadSchema.js";
import { runEnsureRbacSchema } from "../scripts/ensureRbacSchema.js";
import { runEnsureVectorExtension } from "../scripts/ensureVectorExtension.js";
import { runEnsureVectorIndexes } from "../scripts/ensureVectorIndexes.js";
import { runEnsureWidgetIntegrationSchema } from "../scripts/ensureWidgetIntegrationSchema.js";
import { runMigrateLegacyApiKeys } from "../scripts/migrateLegacyApiKeys.js";
import { runMigrateLegacyPasswordHashes } from "../scripts/migrateLegacyPasswordHashes.js";
import { runMigratePlatformRoles } from "../scripts/migratePlatformRoles.js";
import { runNormalizeEmbeddingConfig } from "../scripts/normalizeEmbeddingConfig.js";

export interface MigrationStep {
  name: string;
  phase: "pre" | "post";
  run: (client: SqlRunner) => Promise<void>;
}

export const PRE_PUSH_MIGRATION_STEPS: readonly MigrationStep[] = [
  {
    name: "ensureVectorExtension",
    phase: "pre",
    run: runEnsureVectorExtension,
  },
  { name: "ensureRbacSchema", phase: "pre", run: runEnsureRbacSchema },
  {
    name: "ensureAuthSecuritySchema",
    phase: "pre",
    run: runEnsureAuthSecuritySchema,
  },
  {
    name: "ensurePlatformRolesSchema",
    phase: "pre",
    run: runEnsurePlatformRolesSchema,
  },
];

export const POST_PUSH_MIGRATION_STEPS: readonly MigrationStep[] = [
  {
    name: "ensurePlatformRolesSchema",
    phase: "post",
    run: runEnsurePlatformRolesSchema,
  },
  { name: "ensureRbacSchema", phase: "post", run: runEnsureRbacSchema },
  {
    name: "ensureAuthSecuritySchema",
    phase: "post",
    run: runEnsureAuthSecuritySchema,
  },
  {
    name: "ensureProfileAvatarUploadSchema",
    phase: "post",
    run: runEnsureProfileAvatarUploadSchema,
  },
  {
    name: "ensureApplicationSchema",
    phase: "post",
    run: runEnsureApplicationSchema,
  },
  {
    name: "ensureMailServerSchema",
    phase: "post",
    run: runEnsureMailServerSchema,
  },
  {
    name: "ensureEmployeeDirectorySchema",
    phase: "post",
    run: runEnsureEmployeeDirectorySchema,
  },
  {
    name: "ensureWidgetIntegrationSchema",
    phase: "post",
    run: runEnsureWidgetIntegrationSchema,
  },
  {
    name: "ensureIngestionSchema",
    phase: "post",
    run: runEnsureIngestionSchema,
  },
  {
    name: "ensureAgentInboxSchema",
    phase: "post",
    run: runEnsureAgentInboxSchema,
  },
  {
    name: "migrateLegacyPasswordHashes",
    phase: "post",
    run: runMigrateLegacyPasswordHashes,
  },
  { name: "migratePlatformRoles", phase: "post", run: runMigratePlatformRoles },
  { name: "migrateLegacyApiKeys", phase: "post", run: runMigrateLegacyApiKeys },
  {
    name: "normalizeEmbeddingConfig",
    phase: "post",
    run: runNormalizeEmbeddingConfig,
  },
  { name: "ensureVectorIndexes", phase: "post", run: runEnsureVectorIndexes },
  {
    name: "ensurePerformanceIndexes",
    phase: "post",
    run: runEnsurePerformanceIndexes,
  },
  {
    name: "ensurePlatformAuditSchema",
    phase: "post",
    run: runEnsurePlatformAuditSchema,
  },
  { name: "enableRls", phase: "post", run: runEnableRls },
  {
    name: "ensureKnowledgeRetrievalTracking",
    phase: "post",
    run: runEnsureKnowledgeRetrievalTracking,
  },
  {
    name: "ensureKnowledgeRevisionTracking",
    phase: "post",
    run: runEnsureKnowledgeRevisionTracking,
  },
];

async function runSteps(
  connectionString: string,
  steps: readonly MigrationStep[],
): Promise<void> {
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    for (const step of steps) {
      const startedAt = Date.now();
      await step.run(client);
      console.log(
        `[migrate] ${step.phase}:${step.name} ok (${Date.now() - startedAt}ms)`,
      );
    }
  } finally {
    await client.end();
  }
}

function runDrizzlePush(): void {
  const command = process.platform === "win32" ? "npx.cmd" : "npx";
  const result = spawnSync(command, ["drizzle-kit", "push"], {
    stdio: "inherit",
    env: process.env,
  });
  if (result.error) throw result.error;
  if ((result.status ?? 1) !== 0) {
    throw new Error(`drizzle-kit push exited with code ${result.status ?? 1}`);
  }
}

async function main(): Promise<void> {
  const args = new Set(process.argv.slice(2));
  if (args.has("--dry-plan")) {
    console.log(
      JSON.stringify({
        pre: PRE_PUSH_MIGRATION_STEPS.map((s) => s.name),
        push: !args.has("--skip-push"),
        post: POST_PUSH_MIGRATION_STEPS.map((s) => s.name),
      }),
    );
    return;
  }

  const connectionString =
    process.env.DATABASE_ADMIN_URL || process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_ADMIN_URL or DATABASE_URL is required");
  }

  const startedAt = Date.now();
  await runSteps(connectionString, PRE_PUSH_MIGRATION_STEPS);
  if (!args.has("--skip-push")) {
    runDrizzlePush();
  }
  await runSteps(connectionString, POST_PUSH_MIGRATION_STEPS);
  console.log(
    `[migrate] Completed ${PRE_PUSH_MIGRATION_STEPS.length + POST_PUSH_MIGRATION_STEPS.length} migration steps in ${Date.now() - startedAt}ms.`,
  );
}

main().catch((error) => {
  console.error("[migrate] Migration runner failed:", error);
  process.exitCode = 1;
});
