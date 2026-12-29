import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { assertStrongProductionSecret } from "../config/runtime.js";
import { resolveRequestId, sanitizeLogValue } from "../observability/logger.js";
import { metrics, normalizedRouteLabel } from "../observability/metrics.js";
import { assertMailHostAllowed, isValidMailHost } from "../services/mailServerService.js";
import { resolveAndAssertSafeTarget } from "../services/networkSafety.js";
import { OutputSanitizer } from "../services/outputSanitizer.js";
import { assertWebhookUrlAllowed } from "../services/webhookSecurity.js";
import { requirePlainObject } from "../utils/httpErrors.js";

async function main() {
  const prevMailPrivate = process.env.MAIL_ALLOW_PRIVATE_NETWORKS;
  const prevMailAllowlist = process.env.ALLOWED_PRIVATE_MAIL_HOSTS;
  const prevWebhookPrivate = process.env.WEBHOOK_ALLOW_PRIVATE_NETWORKS;

  try {
    // 1. Mail Server SSRF protection
    delete process.env.MAIL_ALLOW_PRIVATE_NETWORKS;
    delete process.env.ALLOWED_PRIVATE_MAIL_HOSTS;
    assert.equal(isValidMailHost("smtp.example.com"), true);
    assert.equal(isValidMailHost("bad host name"), false);

    for (const blocked of ["localhost", "127.0.0.1", "169.254.169.254", "10.0.0.1", "192.168.1.1", "postgres.internal", "mail.local"]) {
      await assert.rejects(
        assertMailHostAllowed(blocked),
        /Private\/internal mail server/,
        `Expected private mail host '${blocked}' to be blocked`,
      );
    }

    process.env.ALLOWED_PRIVATE_MAIL_HOSTS = "mail.internal,*.corp.local";
    const allowedExact = await assertMailHostAllowed("127.0.0.1").catch(() => null);
    assert.equal(allowedExact, null, "Non-allowlisted IP must stay blocked");
    process.env.ALLOWED_PRIVATE_MAIL_HOSTS = "127.0.0.1";
    const allowlistedIp = await assertMailHostAllowed("127.0.0.1");
    assert.equal(allowlistedIp.resolvedIp, "127.0.0.1");

    process.env.MAIL_ALLOW_PRIVATE_NETWORKS = "true";
    const optedIn = await assertMailHostAllowed("localhost");
    assert.equal(optedIn.hostname, "localhost");

    // 2. Network safety & webhook SSRF
    delete process.env.WEBHOOK_ALLOW_PRIVATE_NETWORKS;
    await assert.rejects(assertWebhookUrlAllowed("http://example.com/hook"), /HTTPS/);
    await assert.rejects(assertWebhookUrlAllowed("https://127.0.0.1/hook"), /Private\/internal webhook/);
    await assert.rejects(assertWebhookUrlAllowed("https://169.254.169.254/latest"), /Private\/internal webhook/);
    await assert.rejects(
      resolveAndAssertSafeTarget("file:///etc/passwd", { allowPrivate: false, policyLabel: "test" }),
      /Unsafe test URL/,
    );
    await assert.rejects(
      resolveAndAssertSafeTarget("https://user:pass@example.com/api", { allowPrivate: false, policyLabel: "test" }),
      /Unsafe test URL/,
    );

    // 3. Logger secret & PII redaction + request-ID sanitization
    const sanitized = sanitizeLogValue({
      password: "super-secret-password",
      apiKey: "plain-key",
      magicLink: "https://portal.example/verify?token=abc",
      nested: {
        authorization: "Bearer secret-token-value-123456",
        db: "postgresql://appuser:topsecret@postgres:5432/relvona",
        tokenLeak: "Bearer my_bearer_token_1234567890 and sk-1234567890abcdef and acs_live_1234567890abcdef",
      },
      err: new Error("Failed connecting to postgres://admin:secretpass@db:5432/prod"),
    }) as Record<string, any>;

    assert.equal(sanitized.password, "[REDACTED]");
    assert.equal(sanitized.apiKey, "[REDACTED]");
    assert.equal(sanitized.magicLink, "[REDACTED]");
    assert.equal(sanitized.nested.authorization, "[REDACTED]");
    assert.match(sanitized.nested.db, /^postgresql:\/\/\[REDACTED\]:\[REDACTED\]@postgres:5432\/relvona$/);
    assert.ok(!JSON.stringify(sanitized).includes("topsecret"));
    assert.ok(!JSON.stringify(sanitized).includes("secretpass"));
    assert.ok(!JSON.stringify(sanitized).includes("my_bearer_token_1234567890"));
    assert.ok(!JSON.stringify(sanitized).includes("sk-1234567890abcdef"));
    assert.ok(!JSON.stringify(sanitized).includes("acs_live_1234567890abcdef"));
    assert.equal(OutputSanitizer.redactPIIAndSecrets("ghp_1234567890abcdefghij"), "[REDACTED_API_KEY]");

    assert.equal(resolveRequestId("req-abc_123.45"), "req-abc_123.45");
    assert.notEqual(resolveRequestId("bad\r\nX-Injected: true"), "bad\r\nX-Injected: true");
    assert.notEqual(resolveRequestId("a".repeat(65)), "a".repeat(65));

    // 4. Metrics route normalization & Prometheus metadata
    metrics.resetForTests();
    assert.equal(
      normalizedRouteLabel({ route: undefined, baseUrl: "", path: "/random-404-scan-123" }, 404),
      "__unmatched__",
    );
    assert.equal(
      normalizedRouteLabel({ route: { path: "/:id" }, baseUrl: "/api/v1/tickets", path: "/api/v1/tickets/123" }, 200),
      "/api/v1/tickets/:id",
    );
    metrics.increment("supportai_http_requests_total", { method: "GET", route: "/health/live", status: 200 });
    const rendered = metrics.render();
    assert.match(rendered, /^# HELP supportai_http_requests_total /m);
    assert.match(rendered, /^# TYPE supportai_http_requests_total counter/m);

    // 5. Production secret strength checks
    assert.throws(() => assertStrongProductionSecret("BETTER_AUTH_SECRET", "short"), /at least 32/);
    assert.throws(
      () => assertStrongProductionSecret("BETTER_AUTH_SECRET", "replace-with-a-separate-32-character-minimum-random-secret"),
      /placeholder/,
    );
    assert.throws(
      () => assertStrongProductionSecret("ENCRYPTION_SECRET_CURRENT", "development-only-encryption-secret-123456"),
      /placeholder/,
    );
    assert.doesNotThrow(() =>
      assertStrongProductionSecret("BETTER_AUTH_SECRET", "a9f8c2d1e4b7063591f0a2b3c4d5e6f7"),
    );

    // 6. Plain object JSON guard + index.ts hardening contracts
    assert.deepEqual(requirePlainObject({ ok: true }), { ok: true });
    assert.equal(requirePlainObject(null), null);
    assert.equal(requirePlainObject([]), null);
    assert.equal(requirePlainObject("str"), null);
    assert.equal(requirePlainObject(42), null);

    const appSource = fs.readFileSync(path.resolve(process.cwd(), "src/app.ts"), "utf8");
    assert.match(appSource, /entity\.parse\.failed/, "app.ts must map malformed JSON to 400 INVALID_JSON");
    assert.match(appSource, /timingSafeEqual/, "/metrics token verification must use constant-time comparison");
    assert.match(appSource, /user\.isPlatformAdmin/, "/metrics fallback must require platform admin");

    console.log("Backend hardening regression tests passed.");
  } finally {
    if (prevMailPrivate === undefined) delete process.env.MAIL_ALLOW_PRIVATE_NETWORKS;
    else process.env.MAIL_ALLOW_PRIVATE_NETWORKS = prevMailPrivate;
    if (prevMailAllowlist === undefined) delete process.env.ALLOWED_PRIVATE_MAIL_HOSTS;
    else process.env.ALLOWED_PRIVATE_MAIL_HOSTS = prevMailAllowlist;
    if (prevWebhookPrivate === undefined) delete process.env.WEBHOOK_ALLOW_PRIVATE_NETWORKS;
    else process.env.WEBHOOK_ALLOW_PRIVATE_NETWORKS = prevWebhookPrivate;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
