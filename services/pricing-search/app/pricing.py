from datetime import date
from decimal import Decimal, ROUND_HALF_UP
from typing import List, Literal, Optional
from pydantic import BaseModel, Field


def to_minor_rounded(value: Decimal) -> int:
    """Round a Decimal minor-unit amount deterministically using ROUND_HALF_UP."""
    return int(value.quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def is_weekend_night(iso_date: str) -> bool:
    """Friday (4) and Saturday (5) nights carry a 10% weekend surcharge."""
    parsed = date.fromisoformat(iso_date)
    return parsed.weekday() in (4, 5)


class PricingNightInput(BaseModel):
    date: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    basePriceMinor: int = Field(..., ge=0)
    priceOverrideMinor: Optional[int] = Field(default=None, ge=0)
    seasonalMultiplier: Decimal = Field(default=Decimal("1.0"), gt=Decimal("0"), le=Decimal("10.0"))


class DiscountInput(BaseModel):
    code: str
    type: Literal["PERCENTAGE", "FIXED_MINOR"]
    value: Decimal = Field(..., ge=Decimal("0"))
    minNights: int = Field(default=1, ge=1)
    minAmountMinor: int = Field(default=0, ge=0)


class TaxInput(BaseModel):
    ratePercent: Decimal = Field(default=Decimal("12.0"), ge=Decimal("0"), le=Decimal("100.0"))
    fixedMinor: int = Field(default=0, ge=0)


class PricingRequest(BaseModel):
    currency: str = Field(default="USD", min_length=3, max_length=3)
    roomsCount: int = Field(..., ge=1, le=20)
    adultsCount: int = Field(..., ge=1, le=40)
    childrenCount: int = Field(default=0, ge=0, le=20)
    ratePlanModifierPct: Decimal = Field(default=Decimal("0"), ge=Decimal("-90"), le=Decimal("200"))
    nights: List[PricingNightInput] = Field(..., min_length=1, max_length=60)
    discount: Optional[DiscountInput] = None
    tax: TaxInput = Field(default_factory=TaxInput)
    extraAdultFeeMinor: int = Field(default=2500, ge=0)
    extraChildFeeMinor: int = Field(default=1000, ge=0)


class NightlyBreakdown(BaseModel):
    date: str
    baseMinor: int
    weekendSurchargeMinor: int
    occupancySurchargeMinor: int
    ratePlanAdjustedMinor: int
    nightTotalMinor: int


class PricingResponse(BaseModel):
    currency: str
    nightsCount: int
    nightlyBreakdown: List[NightlyBreakdown]
    subtotalMinor: int
    discountMinor: int
    taxMinor: int
    totalMinor: int
    appliedDiscountCode: Optional[str]


class CancellationFeeRequest(BaseModel):
    totalMinor: int = Field(..., ge=0)
    hoursUntilCheckIn: Decimal
    freeCancelHours: int = Field(default=48, ge=0)
    penaltyPercent: Decimal = Field(default=Decimal("50"), ge=Decimal("0"), le=Decimal("100"))
    isRefundable: bool = True


class CancellationFeeResponse(BaseModel):
    penaltyMinor: int
    refundMinor: int
    reason: str


def compute_pricing(req: PricingRequest) -> PricingResponse:
    """Authoritative Decimal-precision pricing calculator."""
    subtotal = Decimal("0")
    extra_adults = max(0, req.adultsCount - 2 * req.roomsCount)
    extra_children = max(0, req.childrenCount)
    modifier_factor = Decimal("1") + (req.ratePlanModifierPct / Decimal("100"))

    breakdown: List[NightlyBreakdown] = []

    for night in req.nights:
        raw_base = Decimal(night.priceOverrideMinor if night.priceOverrideMinor is not None else night.basePriceMinor)
        seasonal_base = Decimal(to_minor_rounded(raw_base * night.seasonalMultiplier))

        weekend_surcharge = (
            Decimal(to_minor_rounded(seasonal_base * Decimal("0.10")))
            if is_weekend_night(night.date)
            else Decimal("0")
        )

        adjusted_room_rate = Decimal(to_minor_rounded((seasonal_base + weekend_surcharge) * modifier_factor))
        occupancy_surcharge = Decimal(extra_adults * req.extraAdultFeeMinor + extra_children * req.extraChildFeeMinor)
        night_total = (adjusted_room_rate * req.roomsCount) + occupancy_surcharge
        subtotal += night_total

        breakdown.append(
            NightlyBreakdown(
                date=night.date,
                baseMinor=to_minor_rounded(seasonal_base),
                weekendSurchargeMinor=to_minor_rounded(weekend_surcharge),
                occupancySurchargeMinor=to_minor_rounded(occupancy_surcharge),
                ratePlanAdjustedMinor=to_minor_rounded(adjusted_room_rate),
                nightTotalMinor=to_minor_rounded(night_total),
            )
        )

    subtotal_minor = to_minor_rounded(subtotal)
    discount_minor = 0
    applied_code: Optional[str] = None

    if (
        req.discount
        and len(req.nights) >= req.discount.minNights
        and subtotal_minor >= req.discount.minAmountMinor
    ):
        if req.discount.type == "PERCENTAGE":
            discount_minor = to_minor_rounded(Decimal(subtotal_minor) * (req.discount.value / Decimal("100")))
        else:
            discount_minor = min(to_minor_rounded(req.discount.value), subtotal_minor)
        applied_code = req.discount.code

    taxable_base = max(0, subtotal_minor - discount_minor)
    tax_minor = to_minor_rounded(Decimal(taxable_base) * (req.tax.ratePercent / Decimal("100"))) + (
        req.tax.fixedMinor * len(req.nights)
    )
    total_minor = taxable_base + tax_minor

    return PricingResponse(
        currency=req.currency.upper(),
        nightsCount=len(req.nights),
        nightlyBreakdown=breakdown,
        subtotalMinor=subtotal_minor,
        discountMinor=discount_minor,
        taxMinor=tax_minor,
        totalMinor=total_minor,
        appliedDiscountCode=applied_code,
    )


def compute_cancellation_fee(req: CancellationFeeRequest) -> CancellationFeeResponse:
    if not req.isRefundable:
        return CancellationFeeResponse(
            penaltyMinor=req.totalMinor,
            refundMinor=0,
            reason="Non-refundable rate plan selected.",
        )

    if req.hoursUntilCheckIn >= Decimal(req.freeCancelHours):
        return CancellationFeeResponse(
            penaltyMinor=0,
            refundMinor=req.totalMinor,
            reason=f"Cancelled within free cancellation window (>= {req.freeCancelHours}h before check-in).",
        )

    penalty = to_minor_rounded(Decimal(req.totalMinor) * (req.penaltyPercent / Decimal("100")))
    refund = max(0, req.totalMinor - penalty)
    return CancellationFeeResponse(
        penaltyMinor=penalty,
        refundMinor=refund,
        reason=f"Late cancellation fee ({req.penaltyPercent}%) applied.",
    )
