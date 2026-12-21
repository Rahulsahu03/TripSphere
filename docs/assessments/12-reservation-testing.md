# Assessment 12 — Reservation Testing
- **Suites**: Vitest unit (`apps/api/src/__tests__/bookingConsistency.test.ts`), Supertest API (`tests/integration/api.test.ts`), PostgreSQL concurrency (`tests/concurrency/doubleBooking.test.ts`), Pytest (`services/pricing-search/tests/test_pricing_search.py`), Playwright E2E (`tests/e2e/tripsphere.spec.ts`).
- **Coverage**: Date boundaries, overlapping stays, expired holds, payment failures, duplicate webhook HMAC, cancellations, invalid inputs, unauthenticated guards.
