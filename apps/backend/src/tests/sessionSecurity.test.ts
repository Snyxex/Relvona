import assert from "node:assert/strict";
import {
  DEFAULT_STEP_UP_MAX_AGE_SECONDS,
  isSessionFresh,
  serializeSessionSummary,
} from "../auth/sessionPolicy.js";

const now = Date.UTC(2026, 11, 25, 1, 0, 0);

// Positive freshness cases
assert.equal(isSessionFresh(new Date(now - 60_000), DEFAULT_STEP_UP_MAX_AGE_SECONDS, now), true);
assert.equal(isSessionFresh(new Date(now - DEFAULT_STEP_UP_MAX_AGE_SECONDS * 1000), DEFAULT_STEP_UP_MAX_AGE_SECONDS, now), true);

// Negative freshness cases (stale, missing, invalid, far-future)
assert.equal(isSessionFresh(new Date(now - (DEFAULT_STEP_UP_MAX_AGE_SECONDS + 1) * 1000), DEFAULT_STEP_UP_MAX_AGE_SECONDS, now), false);
assert.equal(isSessionFresh(null, DEFAULT_STEP_UP_MAX_AGE_SECONDS, now), false);
assert.equal(isSessionFresh("not-a-date", DEFAULT_STEP_UP_MAX_AGE_SECONDS, now), false);
assert.equal(isSessionFresh(new Date(now + 120_000), DEFAULT_STEP_UP_MAX_AGE_SECONDS, now), false);
assert.equal(isSessionFresh(new Date(now), 0, now), false);

// Session summary serialization must never leak raw session tokens
const rawRow = {
  id: "sess-1",
  token: "secret-session-token-must-never-leak",
  ipAddress: "203.0.113.10",
  userAgent: "Mozilla/5.0",
  createdAt: new Date(now - 10_000),
  updatedAt: new Date(now - 5_000),
  expiresAt: new Date(now + 3600_000),
};
const summary = serializeSessionSummary(rawRow, "sess-1");
assert.equal(summary.id, "sess-1");
assert.equal(summary.isCurrent, true);
assert.equal("token" in summary, false);
assert.equal(JSON.stringify(summary).includes("secret-session-token"), false);

const otherSummary = serializeSessionSummary(rawRow, "sess-2");
assert.equal(otherSummary.isCurrent, false);

console.log("Session security tests passed");
