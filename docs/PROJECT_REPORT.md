# TripSphere Project Report

TripSphere delivers a cohesive, modular travel search, hotel inventory, and reservation platform spanning all 15 mandatory assessments of Project 11. It combines a responsive luxury-inspired Next.js App Router interface with an Express.js/TypeScript business API, a dedicated Python FastAPI pricing and ranking engine, PostgreSQL row-level locking via Prisma ORM, Redis/BullMQ background workers, Docker Compose orchestration, and GitHub Actions CI/CD.

Key engineering highlights include check-in-inclusive / check-out-exclusive date semantics, atomic `SELECT ... FOR UPDATE` inventory holds with configurable expiry, verified-payment-first confirmation with idempotency keys, HMAC-verified duplicate-protected webhooks, Decimal-precision pricing math, and strict server-side RBAC across four user roles.
