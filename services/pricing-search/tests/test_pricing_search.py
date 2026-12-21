import time
from decimal import Decimal
import pytest
from fastapi.testclient import TestClient
from app.main import app, API_KEY
from app.pricing import compute_pricing, PricingRequest, PricingNightInput, DiscountInput, TaxInput

client = TestClient(app)
HEADERS = {"X-Internal-API-Key": API_KEY}


def test_health_endpoint():
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_pricing_requires_api_key():
    res = client.post(
        "/api/pricing/calculate",
        json={
            "currency": "USD",
            "roomsCount": 1,
            "adultsCount": 2,
            "childrenCount": 0,
            "nights": [{"date": "2026-12-22", "basePriceMinor": 20000}],
        },
    )
    assert res.status_code == 401


def test_decimal_pricing_with_weekend_seasonal_discount_and_tax():
    # 2026-12-25 is Friday (weekend surcharge +10%), 2026-12-26 is Saturday (+10%), 2026-12-27 is Sunday (regular)
    payload = {
        "currency": "USD",
        "roomsCount": 1,
        "adultsCount": 3,  # 1 extra adult -> +$25/night
        "childrenCount": 0,
        "ratePlanModifierPct": 10,  # Breakfast included +10%
        "nights": [
            {"date": "2026-12-25", "basePriceMinor": 20000, "seasonalMultiplier": 1.2},
            {"date": "2026-12-26", "basePriceMinor": 20000, "seasonalMultiplier": 1.2},
            {"date": "2026-12-27", "basePriceMinor": 20000, "seasonalMultiplier": 1.0},
        ],
        "discount": {
            "code": "SUMMER15",
            "type": "PERCENTAGE",
            "value": 15,
            "minNights": 2,
            "minAmountMinor": 20000,
        },
        "tax": {"ratePercent": 10, "fixedMinor": 500},
    }
    res = client.post("/api/pricing/calculate", json=payload, headers=HEADERS)
    assert res.status_code == 200
    data = res.json()
    assert data["nightsCount"] == 3
    assert data["appliedDiscountCode"] == "SUMMER15"
    assert data["subtotalMinor"] > 0
    assert data["discountMinor"] > 0
    assert data["totalMinor"] == (data["subtotalMinor"] - data["discountMinor"] + data["taxMinor"])


def test_invalid_date_rejected():
    res = client.post(
        "/api/pricing/calculate",
        headers=HEADERS,
        json={
            "currency": "USD",
            "roomsCount": 1,
            "adultsCount": 2,
            "nights": [{"date": "not-a-date", "basePriceMinor": 10000}],
        },
    )
    assert res.status_code == 422


def test_cancellation_fee_windows():
    free = client.post(
        "/api/pricing/cancellation-fee",
        headers=HEADERS,
        json={"totalMinor": 50000, "hoursUntilCheckIn": 72, "freeCancelHours": 48, "penaltyPercent": 50, "isRefundable": True},
    )
    assert free.status_code == 200
    assert free.json()["penaltyMinor"] == 0
    assert free.json()["refundMinor"] == 50000

    late = client.post(
        "/api/pricing/cancellation-fee",
        headers=HEADERS,
        json={"totalMinor": 50000, "hoursUntilCheckIn": 12, "freeCancelHours": 48, "penaltyPercent": 50, "isRefundable": True},
    )
    assert late.status_code == 200
    assert late.json()["penaltyMinor"] == 25000
    assert late.json()["refundMinor"] == 25000

    nonref = client.post(
        "/api/pricing/cancellation-fee",
        headers=HEADERS,
        json={"totalMinor": 50000, "hoursUntilCheckIn": 240, "freeCancelHours": 48, "penaltyPercent": 50, "isRefundable": False},
    )
    assert nonref.status_code == 200
    assert nonref.json()["refundMinor"] == 0


def test_ranking_and_destination_analytics():
    payload = {
        "destination": "Paris",
        "candidates": [
            {"id": "1", "name": "Lumiere", "city": "Paris", "country": "France", "guestRating": 9.5, "reviewCount": 600, "starRating": 5, "minPricePerNight": 340, "availableRooms": 4, "isFeatured": True},
            {"id": "2", "name": "Stay Kyoto", "city": "Kyoto", "country": "Japan", "guestRating": 8.7, "reviewCount": 300, "starRating": 3, "minPricePerNight": 110, "availableRooms": 5, "isFeatured": False},
        ],
    }
    rank_res = client.post("/api/search/rank", json=payload, headers=HEADERS)
    assert rank_res.status_code == 200
    results = rank_res.json()["results"]
    assert results[0]["city"] == "Paris"
    assert results[0]["relevanceScore"] > results[1]["relevanceScore"]

    analytics_res = client.post("/api/search/destination-analytics", json=payload, headers=HEADERS)
    assert analytics_res.status_code == 200
    assert analytics_res.json()["count"] == 2


def test_pricing_performance_benchmark():
    """Verify 500 pricing calculations complete well under 1 second."""
    req = PricingRequest(
        currency="USD",
        roomsCount=2,
        adultsCount=4,
        childrenCount=1,
        ratePlanModifierPct=Decimal("12"),
        nights=[PricingNightInput(date="2026-12-25", basePriceMinor=32000, seasonalMultiplier=Decimal("1.15"))],
        discount=DiscountInput(code="WELCOME10", type="PERCENTAGE", value=Decimal("10"), minNights=1, minAmountMinor=10000),
        tax=TaxInput(ratePercent=Decimal("12.5"), fixedMinor=300),
    )
    start = time.perf_counter()
    for _ in range(500):
        res = compute_pricing(req)
        assert res.totalMinor > 0
    elapsed = time.perf_counter() - start
    assert elapsed < 1.0, f"Benchmark too slow: {elapsed:.3f}s"
