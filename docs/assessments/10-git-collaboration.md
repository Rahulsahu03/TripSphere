# Assessment 10 — Git Collaboration
- **Branch Strategy**: Protected `main` (production releases + tags `v1.0.0`), `develop` integration branch, short-lived feature branches (`feat/...`, `fix/...`, `docs/...`).
- **Commit Convention**: Semantic commits (`feat:`, `fix:`, `test:`, `docs:`, `chore:`).
- **Review Rule**: Booking-state, pricing, and schema migration PRs require automated CI pass plus peer review before merge.
