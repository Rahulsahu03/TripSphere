# TripSphere Database Design

## Core Entity Relationship Overview

```mermaid
erDiagram
  Role ||--o{ User : assigns
  User ||--o{ RefreshToken : owns
  User ||--o{ Property : manages
  User ||--o{ Reservation : books
  Property ||--o{ PropertyImage : has
  Property ||--o{ PropertyAmenity : offers
  Amenity ||--o{ PropertyAmenity : linked
  Property ||--o{ RoomType : contains
  RoomType ||--o{ RoomInventory : tracks_by_date
  RoomType ||--o{ RatePlan : prices
  RoomType ||--o{ SeasonalRate : modifies
  RoomType ||--o{ InventoryHold : locks
  InventoryHold ||--o| Reservation : converts_to
  Reservation ||--o{ ReservationGuest : lists
  Reservation ||--o{ Payment : paid_by
  Payment ||--o{ PaymentEvent : logs_webhooks
  Reservation ||--o{ Refund : refunds
  Reservation ||--o| Itinerary : generates
```

## Integrity & Concurrency Safeguards

1. **Date Semantics**: Check-in inclusive, check-out exclusive `[checkInDate, checkOutDate)`. All nights stored as UTC `@db.Date`.
2. **Engine-Level CHECK Constraints** (`prisma/migrations/0002_constraints/migration.sql`):
   - `reservedRooms + heldRooms <= totalRooms`
   - `reservedRooms >= 0`, `heldRooms >= 0`, `totalRooms >= 0`
   - `checkOutDate > checkInDate`
   - `amountMinor >= 0` on `Payment` and `Refund`
3. **Money Storage**: Integer minor units (cents) across PostgreSQL and Express; Python `Decimal` with `ROUND_HALF_UP` in FastAPI.
4. **Deadlock Prevention**: Every `SELECT ... FOR UPDATE` on `RoomInventory` locks rows ordered by `"date" ASC`.
5. **Duplicate Protection**: Unique `providerEventId` on `PaymentEvent`, unique `idempotencyKey` on `Reservation` and `IdempotencyKey`, and unique `bookingReference`.
