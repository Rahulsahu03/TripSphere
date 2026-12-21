# Assessment 04 — Booking Security
- **Implementation**: `apps/api/src/middleware/auth.ts`, `helmet`, `cors`, `express-rate-limit`, `bcryptjs`, SHA-256 refresh token rotation & reuse revocation, HMAC-SHA256 webhook verification, secret-redacting logger.
- **Authorization**: Server-side RBAC + resource ownership (`userId` for travelers, `managerId` for property managers).
