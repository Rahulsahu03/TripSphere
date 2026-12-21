import os
import time
from typing import Optional
from fastapi import FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from .pricing import (
    PricingRequest,
    PricingResponse,
    CancellationFeeRequest,
    CancellationFeeResponse,
    compute_pricing,
    compute_cancellation_fee,
)
from .ranking import RankRequest, rank_properties, compute_destination_analytics

API_KEY = os.getenv("PYTHON_SERVICE_API_KEY", "change_me_internal_service_key_local_only")
START_TIME = time.time()

app = FastAPI(
    title="TripSphere Pricing & Search Engine",
    version="1.0.0",
    description="Deterministic Decimal pricing calculator, cancellation penalty engine, and property ranking microservice.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


def verify_api_key(x_internal_api_key: Optional[str]):
    if API_KEY and x_internal_api_key != API_KEY:
        raise HTTPException(status_code=401, detail="Invalid internal service API key")


@app.get("/health")
def health():
    return {
        "status": "ok",
        "service": "tripsphere-pricing-search",
        "uptimeSeconds": round(time.time() - START_TIME, 2),
    }


@app.post("/api/pricing/calculate", response_model=PricingResponse)
def calculate_pricing_endpoint(
    payload: PricingRequest,
    x_internal_api_key: Optional[str] = Header(default=None),
):
    verify_api_key(x_internal_api_key)
    return compute_pricing(payload)


@app.post("/api/pricing/cancellation-fee", response_model=CancellationFeeResponse)
def cancellation_fee_endpoint(
    payload: CancellationFeeRequest,
    x_internal_api_key: Optional[str] = Header(default=None),
):
    verify_api_key(x_internal_api_key)
    return compute_cancellation_fee(payload)


@app.post("/api/search/rank")
def rank_endpoint(
    payload: RankRequest,
    x_internal_api_key: Optional[str] = Header(default=None),
):
    verify_api_key(x_internal_api_key)
    ranked = rank_properties(payload)
    return {"count": len(ranked), "results": [r.model_dump() for r in ranked]}


@app.post("/api/search/destination-analytics")
def analytics_endpoint(
    payload: RankRequest,
    x_internal_api_key: Optional[str] = Header(default=None),
):
    verify_api_key(x_internal_api_key)
    analytics = compute_destination_analytics(payload.candidates)
    return {"count": len(analytics), "destinations": analytics}
