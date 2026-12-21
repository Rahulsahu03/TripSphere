# Assessment 05 — Python Pricing Engine
- **Implementation**: `services/pricing-search/app/pricing.py` & `app/main.py` (FastAPI + Pydantic v2 + Python `Decimal` with `ROUND_HALF_UP`).
- **Features**: Seasonal multiplier, weekend surcharge (Fri/Sat +10%), extra occupancy fees, rate-plan modifier, discount rules, country tax rules, cancellation penalty calculator.
- **Tests & Benchmark**: `services/pricing-search/tests/test_pricing_search.py` (includes 500-iteration performance benchmark).
