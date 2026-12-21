# Live Technical Review & Demo Guide

1. Start stack via Docker Compose or local dev commands.
2. Open `/` and demonstrate the hero search bar, popular destinations, featured hotels, and newsletter subscription.
3. Search `Paris` → filter by star rating/amenities → toggle Map/List view → open *Le Grand Lumière Paris*.
4. Select a room & rate plan (requires login — use `traveler@tripsphere.demo` / `TripSphere@2026`).
5. On `/checkout`, point out the 15-minute hold countdown. Optionally demonstrate **Simulate Decline** first (verify room hold is released and no booking confirmed), then re-book with **Approve Payment**.
6. Open `/trips` to show the confirmed reservation, itinerary, and policy-based cancellation refund.
7. Sign in as `manager@tripsphere.demo` on `/manager` to show KPIs, chart, and inventory updater.
8. Sign in as `support@tripsphere.demo` on `/support` and `admin@tripsphere.demo` on `/admin` to show RBAC, ticket resolution, audit logs, and manual expired-hold sweep.
