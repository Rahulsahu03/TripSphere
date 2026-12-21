# TripSphere Security Architecture

- **Authentication**: JWT access tokens (15m) + rotating refresh tokens (7d) hashed with SHA-256 in PostgreSQL `RefreshToken` table. Refresh token reuse triggers family-wide revocation.
- **Cookies**: HTTP-only, `SameSite=Lax`, `Secure` configurable via `COOKIE_SECURE=true` in production HTTPS.
- **RBAC & Resource Authorization**:
  - `TRAVELER`: Can read/cancel only their own bookings, holds, itineraries, and notifications.
  - `PROPERTY_MANAGER`: Scoped exclusively to properties where `managerId === req.user.id`.
  - `SUPPORT_AGENT`: Lookup, ticket resolution, and refund assistance without user/system admin privileges.
  - `ADMIN`: Full platform analytics, user management, audit logs, and manual hold sweeps.
- **Input Validation**: Every REST route validates untrusted input server-side using Zod schemas; FastAPI validates using Pydantic v2.
- **Webhook Protection**: HMAC-SHA256 verification using `crypto.timingSafeEqual` + unique `providerEventId` deduplication.
- **Hardening**: Helmet headers, strict CORS origins, `/api` rate limiting, JSON structured logs with automatic secret/PII redaction (`[REDACTED]`).
