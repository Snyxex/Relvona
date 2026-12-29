# Third-Party Notices

Relvona incorporates open-source packages under permissive licenses. Consult each package's upstream notice and `backend/package-lock.json` / `frontend/package-lock.json` for complete license metadata.

## Key Backend Dependencies (`backend/package.json`)

| Package | Purpose | License |
| --- | --- | --- |
| `express`, `cors`, `multer` | HTTP API server and multipart handling | MIT |
| `socket.io`, `@socket.io/redis-adapter` | Realtime agent inbox updates | MIT |
| `better-auth`, `@better-auth/*`, `jose` | Session authentication, 2FA, OIDC/JWT | MIT |
| `drizzle-orm`, `pg` | PostgreSQL / pgvector ORM and driver | Apache-2.0 / MIT |
| `ioredis`, `bullmq` | Redis client and background job queue | MIT / Apache-2.0 |
| `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner` | S3-compatible object storage (RustFS) | Apache-2.0 |
| `@opentelemetry/*` | Distributed tracing and instrumentation | Apache-2.0 |
| `pdf-parse` | Bounded PDF text extraction | MIT |
| `ldapts` | LDAPS Active Directory verification | MIT |
| `bcryptjs` | Legacy hash verification compatibility | MIT |

## Key Frontend Dependencies (`frontend/package.json`)

| Package | Purpose | License |
| --- | --- | --- |
| `next`, `react`, `react-dom` | Web application framework and UI runtime | MIT |
| `axios` | Typed API client | MIT |
| `lucide-react` | Iconography | ISC |
| `react-hook-form`, `@hookform/resolvers`, `zod` | Form handling and schema validation | MIT |
| `socket.io-client` | Realtime agent inbox client | MIT |
| `qrcode` | TOTP MFA QR code generation | MIT |
| `tailwindcss`, `clsx`, `tailwind-merge` | Styling utilities | MIT |

Run `trivy image --format cyclonedx --output artifacts/sbom-backend.cdx.json <image.tar>` (automated in `Jenkinsfile`) or `npm sbom --sbom-format cyclonedx` for a machine-readable Software Bill of Materials.

## Base Image and CI Layer Attribution

| Image / Layer | Purpose | License / Upstream |
| --- | --- | --- |
| `docker.io/library/node:22.23.5-alpine3.24` | Production OCI runtime base image | MIT (Node.js), MIT/GPL-2.0/ISC/Apache-2.0 (Alpine Linux packages) |
| `pgvector/pgvector:pg16` | PostgreSQL 16 + pgvector database | PostgreSQL License |
| `redis:7-alpine` | Cache, rate limiting, and queue broker | BSD-3-Clause / RSALv2 / SSPLv1 (upstream image policy) |
| `rustfs/rustfs:1.0.6` | Self-hosted S3-compatible object storage | Apache-2.0 |
| `mcr.microsoft.com/playwright:v1.65.2-noble` | CI-only browser E2E runner (not shipped in runtime images) | Apache-2.0 (Playwright) |
| `docker.io/aquasec/trivy:latest` | CI-only vulnerability & CycloneDX SBOM scanner | Apache-2.0 |
