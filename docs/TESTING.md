# Testing Strategy & Commands

| Suite | Tooling | Location | Command |
|---|---|---|---|
| Unit tests | Vitest | `apps/api/src/__tests__/bookingConsistency.test.ts` | `npm run test:unit` |
| API & Security tests | Vitest + Supertest | `tests/integration/api.test.ts` | `npm run test:integration` |
| Concurrency tests | Vitest + Prisma + PostgreSQL | `tests/concurrency/doubleBooking.test.ts` | `npm run test:concurrency` |
| Python Pricing & Search | Pytest + FastAPI TestClient | `services/pricing-search/tests/test_pricing_search.py` | `npm run python:test` |
| End-to-End | Playwright | `tests/e2e/tripsphere.spec.ts` | `npm run test:e2e` |

All suites run automatically in `.github/workflows/ci-cd.yml` against ephemeral PostgreSQL 16 and Redis 7 service containers.
