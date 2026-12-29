# Relvona – Quality & Production Readiness Report (`InboxGate` Standard Alignment)

Datum: 2026-12-29
Basis: `main` (`43025ce`)

## 1. Übersicht der Optimierungen (P0–P2)

| ID | Priorität | Bereich | Problem | Behebung | Verifikation |
|---|---|---|---|---|---|
| P0-1 | P0 | SSRF (Mail Server) | `isValidMailHost` & `SmtpService` erlaubten beliebige interne Hosts/IPs (`localhost`, `127.0.0.1`, `169.254.169.254`, RFC1918) ohne Egress-Policy. | `assertMailHostAllowed` + DNS-gepinnte TCP/TLS-Verbindung mit Opt-in (`MAIL_ALLOW_PRIVATE_NETWORKS`, `ALLOWED_PRIVATE_MAIL_HOSTS`) in [mailServerService.ts](../../apps/backend/src/services/mailServerService.ts), [smtpService.ts](../../apps/backend/src/services/smtpService.ts), [networkSafety.ts](../../apps/backend/src/services/networkSafety.ts). | [hardeningRegression.test.ts](../../apps/backend/src/tests/hardeningRegression.test.ts) |
| P0-2 | P0 | SSRF (DNS-Rebinding) | Outbound-Webhooks, Portal-Webhooks und Local-AI-Requests lösten DNS vorab auf, riefen danach aber ungepinntes `fetch(url)` auf (TOCTOU). | Shared `resolveAndAssertSafeTarget` + IP-gepinntes `pinnedFetch` (`redirect: "error"`) in [networkSafety.ts](../../apps/backend/src/services/networkSafety.ts), [webhookDeliveryService.ts](../../apps/backend/src/services/webhookDeliveryService.ts), [aiGateway.ts](../../apps/backend/src/services/aiGateway.ts), [customerPortalDeliveryService.ts](../../apps/backend/src/services/customerPortalDeliveryService.ts). | [hardeningRegression.test.ts](../../apps/backend/src/tests/hardeningRegression.test.ts), [security.test.ts](../../apps/backend/src/tests/security.test.ts) |
| P0-3 | P0 | `/metrics` & Kardinalität | `/metrics` war bei fehlendem `METRICS_TOKEN` unauthentifiziert; Token-Check nicht constant-time; `req.path` erzeugte unbegrenzte 404-Kardinalität. | Constant-time `timingSafeEqual` oder `platformAdmin`-Session; `normalizedRouteLabel` + `MAX_METRIC_SERIES = 5000` + `# HELP`/`# TYPE` in [app.ts](../../apps/backend/src/app.ts), [metrics.ts](../../apps/backend/src/observability/metrics.ts). | [hardeningRegression.test.ts](../../apps/backend/src/tests/hardeningRegression.test.ts) |
| P0-4 | P0 | Supply-Chain & Dependencies | 6 Backend-Vulnerabilities (inkl. 3 HIGH: `engine.io`, `ws`) und 3 Frontend-Vulnerabilities (inkl. 2 HIGH: `ws`, `axios`). | `npm audit fix` in Backend & Frontend; 0 HIGH/CRITICAL Vulnerabilities. | `npm run audit` |
| P1-1 | P1 | Logging & Redaction | `logger.ts` hatte keine Secret/PII-Redaction; `customerPortalDeliveryService.ts` loggte `magicLink` im Dev-Log; ~20 Laufzeit-`console.*`-Aufrufe umgingen den strukturierten Logger. | Rekursives `sanitizeLogValue`, erweiterte `OutputSanitizer`-Muster, `resolveRequestId`-Validierung in [logger.ts](../../apps/backend/src/observability/logger.ts) und Bereinigung der Laufzeit-Services. | [hardeningRegression.test.ts](../../apps/backend/src/tests/hardeningRegression.test.ts) |
| P1-2 | P1 | Runtime & Route Hardening | Produktions-Secrets ohne Entropie-/Placeholder-Prüfung; kaputtes JSON lieferte HTTP 500; In-Memory-Rate-Limiter in Admin/Mail-Routen; rohe `.message`-Leaks und unvalidierte Felder (`logoUrl`, `analytics/overview`, `widget`). | `assertStrongProductionSecret` in [runtime.ts](../../apps/backend/src/config/runtime.ts), `400 INVALID_JSON` in [app.ts](../../apps/backend/src/app.ts), `requirePlainObject`, Redis-`createRateLimiter` und strikte Route-Validierung. | [hardeningRegression.test.ts](../../apps/backend/src/tests/hardeningRegression.test.ts), [errorResponses.test.ts](../../apps/backend/src/tests/errorResponses.test.ts) |
| P1-3 | P1 | Frontend CSP, Error Boundaries & Lint | `admin/settings/[section]/error.tsx` nutzte `retry` statt `reset`; fehlende Root-Error-Boundaries; `style-src 'unsafe-inline'`; 52 Biome-Fehler (u. a. `useButtonType`, `useExhaustiveDependencies`); fehlende `.env.example`. | `reset`-Prop repariert, `app/error.tsx` & `app/global-error.tsx` ergänzt, `style-src-elem 'self'` + `style-src-attr 'unsafe-inline'` + Prod-HSTS in [next.config.ts](../../apps/frontend/next.config.ts), alle 52 Frontend-Biome-Fehler und 5 Backend-Biome-Fehler behoben, `.env.example` ergänzt. | `npm run lint`, `npm run typecheck`, `npm run build:frontend`, Playwright E2E |
| P1-4 | P1 | Container, CI/CD & E2E | Frontend-Container lief als `root` ohne `HEALTHCHECK`; fehlende `cap_drop`/`read_only`/`no-new-privileges` in `docker-compose.prod.yml`; `Jenkinsfile` ohne Trivy/SBOM/Provenance, License-Gate und Playwright-E2E. | Non-root `1001:1001`, `HEALTHCHECK`, OCI-Labels, gestripptes `npm`/`corepack` in Dockerfiles; gehärtetes [docker-compose.prod.yml](../../docker-compose.prod.yml); Playwright-Suite ([playwright.config.ts](../../apps/frontend/playwright.config.ts)) und Trivy/SBOM/Provenance/License-Stages im [Jenkinsfile](../../Jenkinsfile). | Playwright Chromium lokal bestanden; Podman/Trivy-Stages für Linux-Jenkins-Agent konfiguriert |
| P2-1 | P2 | Governance & API-Doku | Fehlende Root-Skripte, `NOTICE`, `THIRD-PARTY-NOTICES.md`, `ROADMAP.md`, `CHANGELOG.md`, `CODE_OF_CONDUCT.md`, `SUPPORT.md`, `AGENTS.md`, `.github/`-Templates und OpenAPI-Spezifikation. | Vollständige Open-Source-, Governance- und API-Dokumentation ergänzt ([openapi.yaml](../api/openapi.yaml), [THIRD-PARTY-NOTICES.md](../../THIRD-PARTY-NOTICES.md), [ROADMAP.md](../../ROADMAP.md), [CHANGELOG.md](../../CHANGELOG.md)). | Dokumentations- & CI-Review |

## 2. Lokale Verifikation (auf aktuellem Arbeitsstand)

- `npm run typecheck` (Backend + Frontend `tsc --noEmit`): **bestanden (0 Fehler)**
- `npm run lint` (Backend 282 Dateien, Frontend 103 Dateien via Biome `--diagnostic-level=error`): **bestanden (0 Fehler)**
- `npm run build:backend` (`tsc`) & `npm run build:frontend` (`next build`, 26 Routen): **bestanden**
- `npm --prefix backend run test:ci:unit` (`21` Testdateien): **bestanden**
- `npm --prefix backend run test:ci:security` (`4` Testdateien inkl. `hardeningRegression.test.ts` und `security.test.ts` 34/34): **bestanden**
- `backend` AI-Tests (`ingestion.test.js`, `streaming.test.js`, `toolRegistry.test.js`, `pdfParsing.test.js` einzeln unter Node `v26.15.1` Windows): **bestanden** *(Hinweis: unter Windows Node `v26.15.1` trat bei sequenzieller Ausführung von `pdfParsing.test.js` direkt im Sammelprozess nach `ingestion.test.js` ein sporadischer Native-Addon-Teardown-Crash `-1073741819` in `@napi-rs/canvas`/`worker.terminate()` auf; die produktive CI nutzt `node:22-bookworm`.)*
- `npm --prefix frontend run test:ui-utils`: **16/16 bestanden**
- `npm --prefix frontend run test:security`: **17/17 Fälle bestanden**
- `npm --prefix frontend run test:e2e -- --project=chromium`: **3/3 bestanden** (CSP/Runtime/Unhandled-Rejection-Audit, Security Headers, Protected-Page Redirects gegen Standalone-Server)
- `npm run audit` (`--audit-level=high`): **0 HIGH/CRITICAL Vulnerabilities** (Frontend: `0` gesamt; Backend: `0` HIGH/CRITICAL, `3` moderate transitive `bullmq@5.x` -> `cron-parser`/`semver` ohne Repeatable-Cron-Nutzung)

## 3. Verbleibende externe Laufzeitabhängigkeiten

Die folgenden Prüfungen erfordern den Linux-Podman-Jenkins-Agenten bzw. laufende Infrastruktur (`Postgres+pgvector`, `Redis`, `RustFS`, `Trivy`, `Gitleaks`, `Firefox`/`WebKit`):

- `npm --prefix backend run test:ci:integration` und `npm --prefix frontend run test:security:integration`
- `npm --prefix backend run test:pipex` und `check-orbis-compat.mjs`
- Multi-Browser Playwright (`firefox`, `webkit`, `mobile-chrome`, `tablet`)
- Rootless Podman OCI-Builds, `--read-only`-Container-Smoke-Test, Trivy HIGH/CRITICAL-Scan, CycloneDX-SBOM & SLSA-Provenance im [Jenkinsfile](../../Jenkinsfile)
