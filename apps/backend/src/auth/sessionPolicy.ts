export const DEFAULT_STEP_UP_MAX_AGE_SECONDS = 15 * 60;

export function isSessionFresh(
  createdAt: Date | string | null | undefined,
  maxAgeSeconds = DEFAULT_STEP_UP_MAX_AGE_SECONDS,
  nowMs = Date.now(),
): boolean {
  if (!createdAt || !Number.isFinite(maxAgeSeconds) || maxAgeSeconds <= 0) return false;
  const createdMs = createdAt instanceof Date ? createdAt.getTime() : Date.parse(createdAt);
  if (!Number.isFinite(createdMs) || createdMs > nowMs + 60_000) return false;
  return nowMs - createdMs <= maxAgeSeconds * 1000;
}

export function serializeSessionSummary(
  row: {
    id: string;
    ipAddress: string | null;
    userAgent: string | null;
    createdAt: Date;
    updatedAt: Date;
    expiresAt: Date;
  },
  currentSessionId?: string | null,
) {
  return {
    id: row.id,
    ipAddress: row.ipAddress,
    userAgent: row.userAgent,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    expiresAt: row.expiresAt,
    isCurrent: Boolean(currentSessionId && row.id === currentSessionId),
  };
}
