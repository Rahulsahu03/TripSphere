# Assessment 11 — Travel CI/CD
- **Implementation**: `.github/workflows/ci-cd.yml`.
- **Pipeline Stages**: Ephemeral Postgres/Redis → Prisma generate/push/seed → Typecheck → Unit, Integration, Concurrency tests → Production Build → Python Pytest → Docker Compose build → Staging deploy placeholder → Manual Production approval gate.
