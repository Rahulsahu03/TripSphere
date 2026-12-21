# TripSphere Incident Simulation & Root Cause Analysis (Assessment 15)

All 5 controlled incident scenarios include reproduction steps, root cause, fix, regression test, recovery procedure, and recurrence prevention.

## Incident 1: Double Booking on Last Available Room
- **Reproduction**: Two concurrent `POST /api/v1/bookings/hold` requests target the same `roomTypeId` and overlapping dates when `availableRooms = 1`.
- **Root Cause**: Check-then-act race condition without row-level locking under default `READ COMMITTED`.
- **Fix**: Wrapped availability check and `heldRooms` increment inside `prisma.$transaction` with `SELECT ... FROM "RoomInventory" ... ORDER BY "date" ASC FOR UPDATE` plus DB `CHECK ("reservedRooms" + "heldRooms" <= "totalRooms")`.
- **Regression Test**: `tests/concurrency/doubleBooking.test.ts` proves exactly 1 succeeds and 1 returns `409 INSUFFICIENT_INVENTORY`.
- **Recovery**: Cancel duplicate booking, issue full refund, run `reconcile-inventory` worker job.

## Incident 2: Stale Inventory from Abandoned Checkout Holds
- **Reproduction**: User creates a hold, abandons browser past `expiresAt`.
- **Root Cause**: No scheduled expiry sweep releasing `heldRooms`.
- **Fix**: BullMQ recurring job `release-expired-holds` (every 30s) plus Express safety fallback sweep (every 60s) and manual Admin trigger `POST /api/v1/admin/holds/release-expired`.
- **Prevention**: Partial index `idx_active_holds_expiry` ensures sweeps stay fast even at high volume.

## Incident 3: Payment Mismatch / Confirmed Booking on Failed Payment
- **Reproduction**: Confirm booking with `paymentSimulation: "FAIL_DECLINED"` or `"FAIL_TIMEOUT"`.
- **Root Cause**: Creating a `CONFIRMED` reservation before verifying payment capture.
- **Fix**: `confirmBookingFromHold` charges and verifies sandbox payment FIRST; on failure, decrements `heldRooms`, marks hold `RELEASED`, stores `PAYMENT_FAILED`, and returns HTTP `402`.
- **Prevention**: `tests/concurrency/doubleBooking.test.ts` asserts `heldRooms === 0` and `reservedRooms === 0` after failed payment.

## Incident 4: Duplicate Payment Webhook Replay
- **Reproduction**: Replay identical `POST /api/v1/payments/webhook` payload with same `providerEventId`.
- **Root Cause**: Non-idempotent webhook handler mutating state twice.
- **Fix**: HMAC-SHA256 signature verification + unique constraint on `PaymentEvent.providerEventId`; duplicates return `200 { acknowledged: true, duplicate: true }` with no side effects.
- **Prevention**: Unit test in `apps/api/src/__tests__/bookingConsistency.test.ts` verifies HMAC tamper rejection.

## Incident 5: FastAPI Pricing Service Outage
- **Reproduction**: Stop `services/pricing-search` and call `/api/v1/bookings/hold` or `/api/v1/rooms/:id/availability`.
- **Root Cause**: Unbounded HTTP call or missing fallback during microservice outage.
- **Fix**: `pricingClient.ts` enforces `AbortController` timeout (`PYTHON_SERVICE_TIMEOUT_MS`), logs structured warning, and falls back deterministically to a mirrored minor-unit calculator labeled `source: "local_fallback"`.
- **Recovery**: Restart `python-service`, monitor `/health`, confirm `source: "python_fastapi"` resumes.
