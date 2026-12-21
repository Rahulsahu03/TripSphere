# Technical Documentation

## Monorepo Layout
- `packages/shared/` — Shared TypeScript types, Zod validation schemas, state transition maps, currency minor-unit helpers, UTC date utilities.
- `apps/api/` — Express.js REST API under `/api/v1`, JWT/cookie auth, RBAC middleware, `bookingEngine.ts`, sandbox provider adapters, Swagger UI at `/api/docs`.
- `apps/worker/` — BullMQ worker processing `release-expired-holds` and `reconcile-inventory` jobs.
- `apps/web/` — Next.js 15 App Router frontend with Tailwind CSS, TanStack Query, Lucide icons, and Recharts.
- `services/pricing-search/` — Python 3.11 FastAPI microservice with Decimal pricing, cancellation fee calculator, composite ranking, and destination analytics.
- `prisma/` — PostgreSQL schema (26 models), companion CHECK constraint migration, and idempotent seed script.
- `tests/` — Integration (Supertest), concurrency (real PostgreSQL), and E2E (Playwright) test suites.
