from typing import List, Optional
from pydantic import BaseModel, Field


class SearchCandidate(BaseModel):
    id: str
    name: str
    city: str
    country: str
    guestRating: float = Field(..., ge=0, le=10)
    reviewCount: int = Field(..., ge=0)
    starRating: int = Field(..., ge=1, le=5)
    minPricePerNight: float = Field(..., ge=0)
    availableRooms: int = Field(..., ge=0)
    isFeatured: bool = False


class RankedProperty(SearchCandidate):
    relevanceScore: float
    rankingExplanation: str


class RankRequest(BaseModel):
    destination: Optional[str] = None
    candidates: List[SearchCandidate]
    budgetPreference: Optional[float] = Field(default=None, gt=0)


def rank_properties(req: RankRequest) -> List[RankedProperty]:
    """
    Documented composite ranking formula (0 - 100 scale):
      - Guest Rating (35%): normalized from [0, 10]
      - Popularity / Review volume (20%): log-like cap at 1000 reviews
      - Price Value (20%): rewards lower price relative to max candidate or budgetPreference
      - Availability Signal (10%): rewards healthy inventory (> 0 rooms)
      - Destination Relevance (15%): exact/prefix city or country match boost
    """
    if not req.candidates:
        return []

    max_price = max(c.minPricePerNight for c in req.candidates) or 1.0
    query = (req.destination or "").strip().lower()

    ranked: List[RankedProperty] = []
    for c in req.candidates:
        rating_score = (c.guestRating / 10.0) * 35.0
        popularity_score = min(c.reviewCount / 1000.0, 1.0) * 20.0

        if req.budgetPreference:
            diff = max(0.0, c.minPricePerNight - req.budgetPreference)
            value_score = max(0.0, 1.0 - (diff / req.budgetPreference)) * 20.0
        else:
            value_score = (1.0 - min(c.minPricePerNight / max_price, 1.0) * 0.7) * 20.0

        avail_score = 10.0 if c.availableRooms >= 3 else (6.0 if c.availableRooms > 0 else 0.0)

        relevance_bonus = 0.0
        if query:
            if query == c.city.lower():
                relevance_bonus = 15.0
            elif query in c.city.lower() or query in c.country.lower():
                relevance_bonus = 10.0
            elif query in c.name.lower():
                relevance_bonus = 6.0
        else:
            relevance_bonus = 12.0 if c.isFeatured else 6.0

        total = round(rating_score + popularity_score + value_score + avail_score + relevance_bonus, 2)
        ranked.append(
            RankedProperty(
                **c.model_dump(),
                relevanceScore=total,
                rankingExplanation=(
                    f"rating={rating_score:.1f} popularity={popularity_score:.1f} "
                    f"value={value_score:.1f} availability={avail_score:.1f} relevance={relevance_bonus:.1f}"
                ),
            )
        )

    ranked.sort(key=lambda x: x.relevanceScore, reverse=True)
    return ranked


def compute_destination_analytics(candidates: List[SearchCandidate]) -> List[dict]:
    buckets: dict[str, list[SearchCandidate]] = {}
    for c in candidates:
        key = f"{c.city}, {c.country}"
        buckets.setdefault(key, []).append(c)

    out = []
    for label, items in buckets.items():
        city, country = label.split(", ", 1)
        avg_price = round(sum(i.minPricePerNight for i in items) / len(items), 2)
        avg_rating = round(sum(i.guestRating for i in items) / len(items), 2)
        total_avail = sum(i.availableRooms for i in items)
        out.append(
            {
                "city": city,
                "country": country,
                "propertyCount": len(items),
                "averagePricePerNight": avg_price,
                "averageGuestRating": avg_rating,
                "totalAvailableRooms": total_avail,
            }
        )
    out.sort(key=lambda x: x["propertyCount"], reverse=True)
    return out
