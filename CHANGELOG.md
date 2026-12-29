# Changelog

All notable changes to **Relvona** are documented in this file.

## [1.0.0-rc.1] - Unreleased (Quality & Hardening Alignment)

### Security & Hardening
- **Mail Server SSRF & IP Pinning:** Enforced private/loopback/metadata IP blocking and DNS-pinned socket connections in `mailServerService` / `smtpService` with explicit `MAIL_ALLOW_PRIVATE_NETWORKS` and `ALLOWED_PRIVATE_MAIL_HOSTS` opt-in.
- **DNS-Rebinding TOCTOU Prevention:** Introduced `networkSafety.pinnedFetch` and `resolveAndAssertSafeTarget` for outbound webhook deliveries, customer portal magic-link webhooks, and local AI provider requests.
- **Metrics & Structured Logging:** Required constant-time `METRICS_TOKEN` or authenticated platform-admin authorization on `/metrics`, normalized metric route labels to prevent cardinality DoS, added Prometheus `# HELP`/`# TYPE` metadata, added recursive secret/PII redaction + request-ID validation in `observability/logger.ts`, and replaced raw runtime `console.*` calls with `logger`.
- **Runtime Configuration & Request Validation:** Enforced 32+ char entropy and placeholder rejection on production secrets (`config/runtime.ts`), mapped malformed JSON (`entity.parse.failed`) to HTTP `400 INVALID_JSON`, replaced in-memory route rate limiters with Redis-backed `createRateLimiter`, hardened `organizations`, `adminSettings`, `assistants`, `analytics`, `widget`, `tools`, `conversations`, `auth`, `knowledge`, `integrationConnections`, and `customerPortal` origin/input validation, and gated HSTS on production/HTTPS.
- **Dependency Security:** Resolved high-severity `engine.io`/`ws` and moderate `axios` advisories (`0` high/critical vulnerabilities in backend and frontend).

### Frontend Quality, CSP & Error Boundaries
- **Error Boundaries:** Fixed `admin/settings/[section]/error.tsx` (`reset` prop) and added root `app/error.tsx` and `app/global-error.tsx`.
- **CSP & Lint:** Tightened `next.config.ts` CSP (`style-src 'self'; style-src-elem 'self'; style-src-attr 'unsafe-inline'`) and HSTS in production, resolved all 52 frontend Biome errors (`useButtonType`, `useExhaustiveDependencies`, `noArrayIndexKey`, `noLabelWithoutControl`), added `frontend/.env.example`, and enabled Biome linting across `backend/src`.

### Testing, Containers, CI/CD & Governance
- **Automated Verification:** Added `backend/src/tests/hardeningRegression.test.ts`, Playwright multi-profile E2E suite (`frontend/playwright.config.ts`, `frontend/tests/e2e/`), and unified root `package.json` scripts.
- **Containers & Supply Chain:** Hardened `backend/Dockerfile`, `frontend/Dockerfile` (non-root `1001:1001`, `HEALTHCHECK`, OCI labels, stripped `npm`/`corepack`), and `docker-compose.prod.yml` (`read_only`, `cap_drop: [ALL]`, `no-new-privileges`, `pids_limit`). Added Trivy OCI vulnerability scanning, CycloneDX SBOMs, SLSA-style `provenance.json`, license compliance checks, and Playwright E2E gates to `Jenkinsfile`.
- **Governance & Documentation:** Added `NOTICE`, `THIRD-PARTY-NOTICES.md`, `ROADMAP.md`, `CODE_OF_CONDUCT.md`, `SUPPORT.md`, `AGENTS.md`, `.github/` templates, `docs/api/openapi.yaml`, and `docs/audits/production-readiness.md`.
