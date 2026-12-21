# Assessment 03 — Reservation Database
- **Implementation**: `prisma/schema.prisma` (26 models), `prisma/migrations/0002_constraints/migration.sql` (CHECK constraints & partial indexes), `prisma/seed/index.ts`.
- **Key Safeguards**: `reservedRooms + heldRooms <= totalRooms`, `checkOutDate > checkInDate`, UTC `@db.Date`, minor-unit money integers.
