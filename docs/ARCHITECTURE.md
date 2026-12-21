# TripSphere Architecture

## System Architecture

```mermaid
flowchart TB
  User[Traveler / Staff Browser] --> Web["Next.js App Router (apps/web)"]
  Web -->|REST /api/v1 + Cookies| API["Express.js TypeScript API (apps/api)"]
  API -->|Prisma ORM + FOR UPDATE Locks| PG[("PostgreSQL 16 (System of Record)")]
  API -->|Cache & Rate State| Redis[("Redis 7")]
  API -->|Internal API Key + Timeout| Py["FastAPI Pricing & Search (services/pricing-search)"]
  Worker["BullMQ Worker (apps/worker)"] -->|Hold Expiry & Reconciliation| PG
  Worker -->|Job Queues| Redis
  API -->|Local Sandbox Adapters| Sandbox["Sandbox Payment / Email / Geocoder / Inventory Mock"]
```

## Booking Consistency Sequence Diagram

```mermaid
sequenceDiagram
  participant U as Traveler Browser
  participant API as Express API
  participant PG as PostgreSQL
  participant PY as FastAPI Pricing
  participant SBX as Sandbox Payment

  U->>API: POST /api/v1/bookings/hold
  API->>PG: BEGIN; SELECT RoomInventory ... ORDER BY date FOR UPDATE
  API->>PY: POST /api/pricing/calculate (Decimal math)
  PY-->>API: Nightly breakdown, discount, tax, totalMinor
  API->>PG: Increment heldRooms, insert InventoryHold (15m TTL); COMMIT
  API-->>U: 201 Hold Created + Expiry Timestamp

  U->>API: POST /api/v1/bookings/confirm (idempotencyKey)
  API->>SBX: Charge sandbox payment
  alt Payment CAPTURED
    API->>PG: BEGIN; Lock rows; heldRooms -> reservedRooms; CONFIRMED; Itinerary; COMMIT
    API-->>U: 201 Booking Confirmed
  else Payment FAILED
    API->>PG: BEGIN; Lock rows; release heldRooms; PAYMENT_FAILED; COMMIT
    API-->>U: 402 Payment Failed (No confirmed booking)
  end
```

## Service Ownership Boundaries

- **Next.js (`apps/web`)**: UI presentation, React Query state, client validation, accessible dashboards. Never enforces authoritative pricing or booking rules.
- **Express (`apps/api`)**: Authentication, RBAC, resource ownership, REST API contracts, transaction orchestration, webhook HMAC verification, sandbox adapters.
- **PostgreSQL (`prisma/`)**: Single authoritative source of truth for inventory, holds, reservations, payments, refunds, audits, and idempotency keys.
- **FastAPI (`services/pricing-search`)**: Stateless Decimal-precision pricing engine, cancellation penalty calculator, search ranking, and destination analytics.
- **BullMQ Worker (`apps/worker`)**: Asynchronous, retry-safe hold expiry sweeps and inventory anomaly reconciliation.
