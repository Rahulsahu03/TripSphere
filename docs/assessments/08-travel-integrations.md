# Assessment 08 — Travel Integrations
- **Implementation**: `apps/api/src/lib/sandboxProviders.ts` (clearly labeled local sandboxes for Payment Gateway, Email Sink, Geocoder, and External Inventory Sync).
- **Safety**: HMAC-SHA256 webhook verification, unique `providerEventId` deduplication, timeouts via `AbortController`, zero real credentials or cards.
