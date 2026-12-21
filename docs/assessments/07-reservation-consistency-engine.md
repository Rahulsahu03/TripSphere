# Assessment 07 — Reservation Consistency Engine
- **Implementation**: `apps/api/src/services/bookingEngine.ts`.
- **Safeguards**: Ordered `SELECT ... FOR UPDATE` row locking on `RoomInventory`, 15-minute atomic holds, BullMQ expiry sweep, idempotency keys, verified-payment-first confirmation, failed-payment hold release, explicit state transitions.
- **Tests**: `tests/concurrency/doubleBooking.test.ts` & `apps/api/src/__tests__/bookingConsistency.test.ts`.
