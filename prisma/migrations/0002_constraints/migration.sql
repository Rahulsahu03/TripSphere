-- =============================================================================
-- TripSphere Initial Schema Safety Constraints & Partial Indexes
-- Companion to Prisma schema (apply after `prisma migrate deploy` or `db push`)
-- =============================================================================

-- Prevent negative inventory counters or overbooking at the database engine level
ALTER TABLE "RoomInventory"
  ADD CONSTRAINT "chk_inventory_total_nonneg" CHECK ("totalRooms" >= 0),
  ADD CONSTRAINT "chk_inventory_reserved_nonneg" CHECK ("reservedRooms" >= 0),
  ADD CONSTRAINT "chk_inventory_held_nonneg" CHECK ("heldRooms" >= 0),
  ADD CONSTRAINT "chk_inventory_no_overbooking" CHECK (("reservedRooms" + "heldRooms") <= "totalRooms");

-- Ensure check-out is strictly after check-in (check-in inclusive, check-out exclusive)
ALTER TABLE "InventoryHold"
  ADD CONSTRAINT "chk_hold_date_order" CHECK ("checkOutDate" > "checkInDate"),
  ADD CONSTRAINT "chk_hold_rooms_pos" CHECK ("roomsCount" >= 1),
  ADD CONSTRAINT "chk_hold_total_nonneg" CHECK ("totalMinor" >= 0);

ALTER TABLE "Reservation"
  ADD CONSTRAINT "chk_reservation_date_order" CHECK ("checkOutDate" > "checkInDate"),
  ADD CONSTRAINT "chk_reservation_nights_pos" CHECK ("nights" >= 1),
  ADD CONSTRAINT "chk_reservation_rooms_pos" CHECK ("roomsCount" >= 1),
  ADD CONSTRAINT "chk_reservation_total_nonneg" CHECK ("totalMinor" >= 0);

-- Ensure monetary amounts on payments and refunds are non-negative
ALTER TABLE "Payment"
  ADD CONSTRAINT "chk_payment_amount_nonneg" CHECK ("amountMinor" >= 0);

ALTER TABLE "Refund"
  ADD CONSTRAINT "chk_refund_amount_nonneg" CHECK ("amountMinor" >= 0);

-- Fast partial index for active hold expiry sweeps
CREATE INDEX IF NOT EXISTS "idx_active_holds_expiry"
  ON "InventoryHold" ("expiresAt")
  WHERE "status" = 'ACTIVE';

-- Fast partial index for open support tickets queue
CREATE INDEX IF NOT EXISTS "idx_open_support_tickets"
  ON "SupportTicket" ("priority", "createdAt")
  WHERE "status" IN ('OPEN', 'IN_PROGRESS');
