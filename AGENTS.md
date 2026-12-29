# Relvona Development Guidelines

- Relvona is an Apache-2.0 self-hosted, multi-tenant AI customer support platform. Preserve upstream license and `NOTICE` attributions.
- Keep tenant boundaries strict: derive `organizationId` from authenticated server-side context, bind PostgreSQL RLS (`app.organization_id`), and never trust caller-supplied identity overrides.
- Never commit secrets, `.env` files, real customer data, or private infrastructure configurations. Use `.env.example` templates and synthetic test fixtures.
- Enforce SSRF, DNS-rebinding IP pinning, and egress policies (`OutboundUrlPolicy`, `CrawlerSecurity`, `assertWebhookUrlAllowed`, `assertMailHostAllowed`, `assertActiveDirectoryUrlAllowed`) on every outbound network path.
- Never leak raw exception messages on 5xx responses (`sendInternalError`) or raw secrets/PII in logs (`logger` + `OutputSanitizer`).
- Run `npm run typecheck`, `npm run lint`, `npm test`, and `npm run audit` before claiming readiness; do not claim checks passed without running them.
