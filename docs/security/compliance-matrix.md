# Authentication/IAM and AI security control matrix

**Refreshed:** 2026-12-25 (Issue #83 reassessment against `main` + branch `feat/nist-iam-security-hardening-83`). This is an engineering gap assessment, **not** a declaration of NIST compliance, ASVS conformance, GDPR legal compliance, ISO certification, or SOC 2 attestation.

## 1. IAM & Authentication Controls (SP 800-63B-4, SP 800-53 AC/IA/AU, ASVS 5.0)

| Reference | Requirement | Implementation / evidence | Test | Status |
| --- | --- | --- | --- | --- |
| OWASP ASVS 5.0 L2 | Cryptographically strong session with server validation | Better Auth `1.7.16` DB sessions (`auth_sessions`); `getSession({ query: { disableCookieCache: true } })`; `users.status` + org membership recheck | `authRegression.integration.test.ts`, `authorizationMiddleware.test.ts` | Implemented (Jenkins DB integration pending on branch) |
| NIST SP 800-63B-4 §5.1.1 | Password-only minimum (15–128 chars), no composition rules | `requireNewPasswordPolicy` (`password.ts`), `betterAuth.ts` `minPasswordLength: 15, maxPasswordLength: 128`, bcrypt cost 12 | `bootstrapGuard.test.ts` | Verified (unit) |
| NIST SP 800-63B-4 §5.1.1.2 | Compromised/breached-password screening | `isLocallyCompromisedPassword`, optional k-anonymity `isHibpCompromisedPassword` (`COMPROMISED_PASSWORD_HIBP_ENABLED=true`) wired into `betterAuth.ts` hooks, bootstrap, and invite accept | `bootstrapGuard.test.ts` | Implemented / Verified (unit; live HIBP opt-in) |
| FIDO2 / WebAuthn | Phishing-resistant passkeys and user verification | No Passkey/WebAuthn plugin configured yet | Not written | Not Implemented (Evaluated; planned P1/P2 follow-up) |
| NIST SP 800-63B-4 / AC-12 | Session assurance, step-up reauthentication, session inventory & revocation | `isSessionFresh` / `requireRecentAuth` (`session.ts`, `middleware/auth.ts`); `GET/DELETE /api/v1/auth/me/sessions` & `POST /me/sessions/revoke-others`; `grantPlatformAdministrator` revokes pre-grant sessions; no per-session `lastStrongAuthAt` yet | `sessionSecurity.test.ts` | Partially Implemented |
| OAuth 2.0 RFC 9700 / RFC 7636 | Code flow with PKCE, state and nonce | Custom Entra issuer/audience/nonce validation; S256 PKCE with encrypted verifier | `entraPkce.test.ts`, `authRegression.integration.test.ts` | Implemented (verification pending real Entra tenant) |
| OWASP ASVS V2 | Controlled first-admin bootstrap | Single-use advisory lock and production `PLATFORM_BOOTSTRAP_TOKEN` (>=32 chars) | `bootstrapGuard.test.ts` | Verified (unit) |
| OWASP ASVS V4 / AC-2 / AC-6 | Granular platform RBAC & tenant-aware resource authorization | `platformRbac.ts` (`PLATFORM_ADMIN`, `PLATFORM_SUPPORT`, `PLATFORM_AUDITOR`), `organizationRbacService`, `tenantContext` + PostgreSQL forced RLS (`app.organization_id`) | `platformRbac.test.ts`, `platformRbac.integration.test.ts`, `authorizationMiddleware.test.ts`, `databaseTenantContext.test.ts`, `tenantIsolation.integration.test.ts` | Implemented (unit verified; DB integration via Jenkins) |
| OWASP API Security / BOLA | No cross-tenant access | Per-request org membership, RLS, `rejectProfileIdentityOverride`, customer-scoped tool execution | `customerToolIsolation.integration.test.ts`, `bookingAccess.test.ts` | Implemented (Jenkins integration pending) |
| NIST SP 800-53 AC-6(1) / AC-5 | Time-bound privileged access & independent approval | `PlatformOperationsService.startSupportSession` (max 30 min, read-only `PLATFORM_SUPPORT_READ_PERMISSIONS`, atomic audit); `ActionExecutionService.assertIndependentDecision` (no self-approval, 30 min expiry); general tenant JIT elevation not implemented | `platformSupportSessionPermissions.integration.test.ts`, `actionApprovalSeparation.integration.test.ts` | Partially Implemented |
| OWASP ASVS V3 | Strong MFA and secure recovery | Better Auth Two Factor (TOTP + backup codes, lockout after 8 failed attempts / 900s), `platform_security_settings` (`required`/`recommended`/`disabled`) | `authRegression.integration.test.ts` | Partially Implemented |
| OWASP API Top 10 | Distributed rate limiting | Application Redis token bucket (`middleware/security.ts`); Express `trust proxy` topology requires deployment validation | `security.test.ts` | Partially Implemented |

## 2. AI, Agent, RAG & Tool Trust Boundaries (AI RMF / AI 600-1)

| Reference | Requirement | Implementation / evidence | Test | Status |
| --- | --- | --- | --- | --- |
| AI RMF / AI 600-1 | MCP, ACP, A2A protocol trust boundaries | No MCP, ACP, or A2A server/client protocols exist in the repository (`git grep` verified) | N/A | Not Applicable (must define per-server/per-agent auth & schema validation before any future adoption) |
| AI 600-1 / Least Privilege | Per-agent/per-tool permissions, data scoping & explicit approvals | `ToolRegistry` (`toolRegistry.ts`) blocks non-`read` tools for `viewer`; `ActionExecutionService` enforces `validateToolInput`, `requiresApproval` for `write` tools, 30-min expiry, and `assertIndependentDecision` | `toolRegistry.test.ts`, `actionApprovalSeparation.integration.test.ts`, `customerToolIsolation.integration.test.ts` | Partially Implemented (tenant/role scoping verified; per-assistant fine-grained ABAC open) |
| AI RMF / OWASP LLM01 | Tenant isolation & RAG authorization + indirect prompt injection defense | `ragService.ts` + `assistantKnowledgeScope.integration.test.ts` + `knowledgePublicationRls.integration.test.ts`; `untrustedContext.ts` (`wrapUntrustedKnowledgeSource`, `wrapUntrustedHistoricalContext`) neutralizes role labels, instruction overrides, `</UNTRUSTED_*>` breakout tags, and local paths | `untrustedContext.test.ts`, `assistantKnowledgeScope.integration.test.ts`, `knowledgePublicationRls.integration.test.ts` | Implemented / Verified (unit; DB integration via Jenkins) |
| P2 / Egress & Provider Transport | Provider transport, credential handling & SSRF/egress policy | `OutboundUrlPolicy` (`outboundUrlPolicy.ts`) + `CrawlerSecurity` (`crawlerSecurity.ts`) block private/internal IPs & DNS rebinding by default; `crypto.ts` encrypts stored provider secrets | `security.test.ts` | Implemented (unit verified) |

## 3. Audit, Incident Response & Supply-Chain Controls (SP 800-53 AU, SSDF, CSF 2.0)

| Reference | Requirement | Implementation / evidence | Test / Gate | Status |
| --- | --- | --- | --- | --- |
| OWASP ASVS V7 / SP 800-53 AU | Audit event coverage, atomicity & secret redaction | `PlatformOperationsService` writes required atomic audit logs in `withTenantTransaction`; `AuditService.logAction` redacts `password`, `apiKey`, `token`; `adminSettings.ts` scopes audit logs to `organizationId`; tamper-evident external SIEM export not implemented | `platformOperationsAudit.integration.test.ts`, `schedulingAudit.test.ts` | Partially Implemented |
| Incident Response | Technical IR runbook & containment | `docs/security/incident-response.md` defines triage, Entra callback containment, bootstrap token rotation, and Better Auth advisory handling; automated ATO scoring/SIEM export open | Manual runbook | Partially Implemented / Requires External Review |
| NIST SSDF / Supply-chain | Fail-closed CI security gates, dependency & secret scanning | `Jenkinsfile` runs `npm audit --audit-level=high` (backend + frontend), pinned `gitleaks` container scan, `run-ci-tests.mjs` (enforces 100% test-file classification), and SHA-256 artifact checksums; no `|| true` on security gates | `Jenkinsfile`, `run-ci-tests.mjs` | Implemented (Jenkins execution evidence per PR) |
| GDPR / ISO 27001 / SOC 2 | Data minimization, retention, ISMS & independent attestation | Technical tenant/retention boundaries exist; legal DPIA, retention policy sign-off, and external audit required | External audit | Requires External Review |

## Evidence status vocabulary

- **Implemented:** source code or configuration exists, but does not by itself prove production effectiveness.
- **Verified:** relevant automated test and outcome have been observed on the current branch.
- **Partially Implemented:** some controls exist; critical subrequirements remain.
- **Not Implemented:** no safe implementation exists yet.
- **Not Applicable:** protocol or feature does not exist in this repository; documented with prerequisites if introduced later.
- **Requires External Review:** operator, compliance/legal or auditor action is required.
