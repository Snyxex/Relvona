import { runStandalone, type SqlRunner } from "./_shared.js";

const statements = [
  `CREATE INDEX IF NOT EXISTS bookings_org_status_starts_idx
     ON bookings (organization_id, status, starts_at)`,
  `CREATE INDEX IF NOT EXISTS bookings_org_assignee_status_starts_idx
     ON bookings (organization_id, assigned_user_id, status, starts_at)`,
  `CREATE INDEX IF NOT EXISTS bookings_org_starts_idx
     ON bookings (organization_id, starts_at)`,
  `CREATE INDEX IF NOT EXISTS bookings_org_upcoming_idx
     ON bookings (organization_id, starts_at)
     WHERE status = 'confirmed'`,
  `CREATE INDEX IF NOT EXISTS availability_rules_slot_lookup_idx
     ON availability_rules (organization_id, enabled, meeting_type_id, user_id, weekday)`,
  `CREATE INDEX IF NOT EXISTS audit_logs_org_created_idx
     ON audit_logs (organization_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS booking_events_org_booking_created_idx
     ON booking_events (organization_id, booking_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS tickets_org_created_status_idx
     ON tickets (organization_id, created_at DESC, status)`,
  `CREATE INDEX IF NOT EXISTS conversations_org_created_idx
     ON conversations (organization_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS webhook_deliveries_due_idx
     ON webhook_deliveries (next_attempt_at, id)
     WHERE status IN ('pending', 'retrying')`,
  `CREATE INDEX IF NOT EXISTS knowledge_ingestion_jobs_queued_idx
     ON knowledge_ingestion_jobs (organization_id, next_attempt_at)
     WHERE status = 'queued'`,
  `CREATE INDEX IF NOT EXISTS document_chunks_content_fts_idx
     ON document_chunks USING gin (to_tsvector('simple', content))`,
];

export async function runEnsurePerformanceIndexes(
  client: SqlRunner,
): Promise<void> {
  for (const statement of statements) {
    await client.query(statement);
  }
  console.log(`Ensured ${statements.length} performance indexes.`);
}

if (require.main === module) {
  runStandalone(
    "ensurePerformanceIndexes",
    runEnsurePerformanceIndexes,
  ).catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
