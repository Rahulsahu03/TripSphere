# Known Limitations & Honest Disclosure

- **External Integrations Are Local Sandboxes**: Payments, email dispatch, geocoding, and external hotel inventory sync use clearly labeled local sandbox implementations (`local_sandbox`) so no real money, SMTP credentials, or proprietary API keys are required.
- **No Live Cloud Deployment Included**: Production deployment topology, Docker Compose, reverse-proxy HTTPS guidance, and GitHub Actions deployment stages are complete, but live cloud credentials/domains are intentionally left to the operator.
- **Map View Uses Sandbox Geocoder Cards**: Rather than embedding a paid third-party map SDK key, the Map toggle displays geocoded property coordinates in an interactive selector grid.
- **Concurrency Test Requires Live PostgreSQL**: When executed without a reachable `DATABASE_URL`, `tests/concurrency/doubleBooking.test.ts` prints a warning and skips cleanly; in CI/Docker with PostgreSQL it executes real concurrent transactions.
