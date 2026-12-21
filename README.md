# TripSphere — Travel Search, Hotel Inventory & Reservation Platform

TripSphere is a production-style, full-stack hospitality search, inventory-locking, and reservation platform built with **Next.js App Router**, **Express.js / TypeScript**, **Python FastAPI**, **PostgreSQL (Prisma ORM)**, **Redis + BullMQ**, **Docker Compose**, and **GitHub Actions** — implementing all **15 mandatory assessments** from Project 11.

## Quick Start (Docker Compose)

```bash
cp .env.example .env
docker compose up --build -d
docker compose exec backend npx prisma db push
docker compose exec backend npx tsx prisma/seed/index.ts
```

- **Frontend (Next.js)**: http://localhost:3000
- **Backend API (Express)**: http://localhost:4000/api/v1
- **Swagger / OpenAPI Docs**: http://localhost:4000/api/docs
- **Python Pricing & Search Service**: http://localhost:8000/health

## Synthetic Demo Accounts

Password for all demo accounts: **`TripSphere@2026`**

| Role | Email | Portal |
|---|---|---|
| Traveler | `traveler@tripsphere.demo` | `/trips` |
| Property Manager | `manager@tripsphere.demo` | `/manager` |
| Booking Support Agent | `support@tripsphere.demo` | `/support` |
| Platform Administrator | `admin@tripsphere.demo` | `/admin` |

## Local Development (Without Docker)

```bash
npm install
npx prisma generate
npx prisma db push
npm run db:seed
npm run build
npm run dev:api      # http://localhost:4000
npm run dev:web      # http://localhost:3000
npm run dev:worker   # BullMQ background worker
npm run python:dev   # http://localhost:8000 (FastAPI)
```

## Running Tests

```bash
npm run test:unit         # Vitest unit tests (dates, state machines, HMAC, schemas)
npm run test:integration  # Supertest API & security guard tests
npm run test:concurrency  # Real PostgreSQL concurrency / double-booking test
npm run python:test       # Pytest FastAPI pricing & ranking tests
npm run test:e2e          # Playwright end-to-end tests
```

## Documentation Index

- [Architecture & Sequence Diagrams](docs/ARCHITECTURE.md)
- [Database Design & ER Diagram](docs/DATABASE_DESIGN.md)
- [API Documentation](docs/API_DOCUMENTATION.md)
- [Security Architecture](docs/SECURITY.md)
- [Testing Strategy](docs/TESTING.md)
- [Deployment & Backup Guide](docs/DEPLOYMENT.md)
- [Incident Simulation & RCA](docs/INCIDENT_RCA.md)
- [Assessment 01–15 Matrix](docs/ASSESSMENT_MATRIX.md)
- [Project Report](docs/PROJECT_REPORT.md)
- [Technical Documentation](docs/TECHNICAL_DOCUMENTATION.md)
- [Demo Guide](docs/DEMO_GUIDE.md)
- [Known Limitations](docs/KNOWN_LIMITATIONS.md)
