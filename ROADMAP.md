# Roadmap — Relvona

This roadmap tracks Relvona's hardening, multi-tenant support operations, and production readiness milestones.

Status legend:
- **Planned**
- **In Progress**
- **Implemented**
- **Unit Tested**
- **Integration Tested**
- **Requires External Runtime**

---

## Foundation & Multi-Tenant Architecture
- **Multi-Tenant Isolation & PostgreSQL RLS**: Implemented & Integration Tested (`tenantContext`, `enableRls`, `tenantIsolation.integration.test.ts`, `tenantRlsCoverage.integration.test.ts`)
- **IAM, Better Auth, 2FA, Entra PKCE & Platform RBAC**: Implemented & Integration Tested (`betterAuth.ts`, `entraPlugin.ts`, `platformRbac.ts`, `bootstrapGuard.ts`, `authRegression.integration.test.ts`)
- **Bounded PDF Extraction Worker (`pdf-parse` v2)**: Implemented & Unit Tested (`pdfTextExtractor.ts`, `pdfTextWorker.ts`, `pdfParsing.test.ts`)
- **S3/RustFS Object Storage & Tenant Quotas**: Implemented & Integration Tested (`objectStorage.ts`, `storageQuota.test.ts`, `rustfs.integration.test.ts`)

## AI Support, RAG & Knowledge Engine
- **Universal AI Gateway & Streaming**: Implemented & Unit Tested (`aiGateway.ts`, `streaming.test.ts`)
- **Untrusted RAG Context Delimiting & Poisoning Defense**: Implemented & Unit Tested (`untrustedContext.ts`, `fileSecurity.ts`, `untrustedContext.test.ts`)
- **Knowledge Collections, Assistant Scopes, Revisions & Scheduled Recrawl**: Implemented & Integration Tested (`knowledgeCollections`, `knowledgeRevisionHistory`, `knowledgeRecrawlScheduling`)

## Operations, Integrations & Customer Experience
- **Ticketing, Support Teams, Coverage & Automations**: Implemented & Integration Tested (`supportCoverage`, `supportAutomation`, `supportOperationsAnalytics`)
- **Scheduling, Booking Concurrency & Google/Microsoft Calendar Sync**: Implemented & Integration Tested (`schedulingConcurrency`, `calendarReconciliation`)
- **HubSpot & Zendesk Sync + Inbound Webhooks**: Implemented & Integration Tested (`integrationConnections`, `integrationSync`, `integrationInbound`)
- **Customer Portal (Magic Link, Meetings, Attachments)**: Implemented & Integration Tested (`customerPortalMagicLink`, `customerPortalAttachments`)

## Quality & Production Readiness Hardening (InboxGate Standard Alignment)
- **SSRF IP Pinning & Mail Server Egress Policy**: Implemented & Unit Tested (`networkSafety.ts`, `mailServerService.ts`, `smtpService.ts`, `hardeningRegression.test.ts`)
- **Observability, Secret Redaction & Bounded Metrics**: Implemented & Unit Tested (`logger.ts`, `metrics.ts`, `runtime.ts`, `hardeningRegression.test.ts`)
- **Frontend CSP, Error Boundaries & Full-Repo Biome Lint**: Implemented & Verified (`next.config.ts`, `error.tsx`, `global-error.tsx`, `biome.json`)
- **Playwright Browser E2E & Security Header Suite**: Implemented (`playwright.config.ts`, `tests/e2e/`)
- **Rootless/Read-Only Containers, Trivy SBOM & Jenkins Supply-Chain Gates**: Implemented (`Dockerfile`, `docker-compose.prod.yml`, `Jenkinsfile`; full container/CI run requires Linux Podman Jenkins agent)
- **Follow-up / Future Scope**: WebAuthn/Passkeys, external SIEM tamper-evident log sink, full live-provider E2E credentials verification.
