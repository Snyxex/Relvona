# Relvona HTTP API Reference

Relvona exposes versioned HTTP APIs under `/api/v1` (plus Better Auth endpoints under `/api/auth/*`, health probes under `/health/*`, and protected Prometheus metrics under `/metrics`).

- Machine-readable OpenAPI excerpt: [`openapi.yaml`](openapi.yaml)
- Route implementations: [`apps/backend/src/routes/`](../../apps/backend/src/routes/api.ts)

## Authentication & Tenancy

- **Dashboard routes** authenticate via `HttpOnly` Better Auth session cookies (`supportai.session_token` / `__Secure-supportai.session_token`) or scoped organization API keys (`X-API-Key`), enforce `Origin` validation on mutating cookie-authenticated requests, and derive tenant context from `X-Organization-Id` / `X-Organization-Slug` or verified dashboard domain.
- **Public widget routes** (`/api/v1/widget/*`) authenticate via `(assistantId, widgetKey)` paired with origin allowlisting (`widgetAllowedOrigins`) and signed HMAC conversation tokens (`conversationToken`).
- **Customer portal routes** (`/api/v1/customer-portal/*`) authenticate via one-time magic links exchanged for an `HttpOnly`, `SameSite=Lax` portal session cookie (`supportai_portal_session`).
- **Metrics endpoint** (`/metrics`) requires `Authorization: Bearer <METRICS_TOKEN>` or an authenticated platform administrator session.
