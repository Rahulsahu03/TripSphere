import { env } from '../config/env';
import { logger } from './logger';

export interface PricingNightInput {
  date: string;
  basePriceMinor: number;
  priceOverrideMinor?: number | null;
  seasonalMultiplier?: number;
}

export interface PricingRequest {
  currency: string;
  roomsCount: number;
  adultsCount: number;
  childrenCount: number;
  ratePlanModifierPct: number;
  nights: PricingNightInput[];
  discount?: {
    code: string;
    type: 'PERCENTAGE' | 'FIXED_MINOR';
    value: number;
    minNights: number;
    minAmountMinor: number;
  } | null;
  tax: {
    ratePercent: number;
    fixedMinor: number;
  };
}

export interface PricingResponse {
  source: 'python_fastapi' | 'local_fallback';
  currency: string;
  nightsCount: number;
  nightlyBreakdown: Array<{
    date: string;
    baseMinor: number;
    weekendSurchargeMinor: number;
    occupancySurchargeMinor: number;
    ratePlanAdjustedMinor: number;
    nightTotalMinor: number;
  }>;
  subtotalMinor: number;
  discountMinor: number;
  taxMinor: number;
  totalMinor: number;
  appliedDiscountCode: string | null;
}

function isWeekend(dateStr: string): boolean {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return dow === 5 || dow === 6; // Friday or Saturday night
}

/**
 * Deterministic local fallback calculator mirroring the Python Decimal engine.
 * Used ONLY if the FastAPI pricing service is unreachable/timed out.
 */
function calculateLocalFallback(req: PricingRequest): PricingResponse {
  let subtotalMinor = 0;
  const extraAdults = Math.max(0, req.adultsCount - 2 * req.roomsCount);
  const extraChildren = Math.max(0, req.childrenCount);

  const nightlyBreakdown = req.nights.map((n) => {
    const rawBase = n.priceOverrideMinor ?? n.basePriceMinor;
    const seasonalBase = Math.round(rawBase * (n.seasonalMultiplier ?? 1));
    const weekendSurchargeMinor = isWeekend(n.date) ? Math.round(seasonalBase * 0.1) : 0;
    const ratePlanAdjustedMinor = Math.round(
      (seasonalBase + weekendSurchargeMinor) * (1 + req.ratePlanModifierPct / 100)
    );
    const occupancySurchargeMinor = extraAdults * 2500 + extraChildren * 1000;
    const nightTotalMinor = ratePlanAdjustedMinor * req.roomsCount + occupancySurchargeMinor;
    subtotalMinor += nightTotalMinor;

    return {
      date: n.date,
      baseMinor: seasonalBase,
      weekendSurchargeMinor,
      occupancySurchargeMinor,
      ratePlanAdjustedMinor,
      nightTotalMinor,
    };
  });

  let discountMinor = 0;
  let appliedDiscountCode: string | null = null;
  if (
    req.discount &&
    req.nights.length >= req.discount.minNights &&
    subtotalMinor >= req.discount.minAmountMinor
  ) {
    if (req.discount.type === 'PERCENTAGE') {
      discountMinor = Math.round(subtotalMinor * (req.discount.value / 100));
    } else {
      discountMinor = Math.min(Math.round(req.discount.value), subtotalMinor);
    }
    appliedDiscountCode = req.discount.code;
  }

  const taxableBase = Math.max(0, subtotalMinor - discountMinor);
  const taxMinor = Math.round(taxableBase * (req.tax.ratePercent / 100)) + req.tax.fixedMinor * req.nights.length;
  const totalMinor = taxableBase + taxMinor;

  return {
    source: 'local_fallback',
    currency: req.currency,
    nightsCount: req.nights.length,
    nightlyBreakdown,
    subtotalMinor,
    discountMinor,
    taxMinor,
    totalMinor,
    appliedDiscountCode,
  };
}

function resolvePricingBaseUrl(): string {
  // Read process.env at runtime so Vercel service bindings inject the internal URL properly
  const raw = process.env.PYTHON_SERVICE_URL || env.PYTHON_SERVICE_URL || 'http://localhost:8000';
  return raw.endsWith('/') ? raw : `${raw}/`;
}

export async function calculatePrice(req: PricingRequest, requestId?: string): Promise<PricingResponse> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), env.PYTHON_SERVICE_TIMEOUT_MS);

  try {
    const targetUrl = new URL('api/pricing/calculate', resolvePricingBaseUrl());
    const res = await fetch(targetUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Internal-API-Key': env.PYTHON_SERVICE_API_KEY,
        ...(requestId ? { 'X-Request-Id': requestId } : {}),
      },
      body: JSON.stringify(req),
      signal: controller.signal,
    });

    if (!res.ok) {
      throw new Error(`Pricing service returned HTTP ${res.status}`);
    }

    const data = (await res.json()) as Omit<PricingResponse, 'source'>;
    return { ...data, source: 'python_fastapi' };
  } catch (err) {
    logger.warn('FastAPI pricing service unavailable — using deterministic local fallback', {
      error: (err as Error).message,
      requestId,
    });
    return calculateLocalFallback(req);
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchRankedSearch(query: Record<string, string | number | undefined>, requestId?: string) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), env.PYTHON_SERVICE_TIMEOUT_MS);
  try {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null && v !== '') {
        params.set(k, String(v));
      }
    }
    const targetUrl = new URL('api/search/properties', resolvePricingBaseUrl());
    targetUrl.search = params.toString();
    const res = await fetch(targetUrl, {
      headers: {
        'X-Internal-API-Key': env.PYTHON_SERVICE_API_KEY,
        ...(requestId ? { 'X-Request-Id': requestId } : {}),
      },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`Search service HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    logger.warn('FastAPI search service unavailable — falling back to direct PostgreSQL query', {
      error: (err as Error).message,
      requestId,
    });
    return null;
  } finally {
    clearTimeout(timeout);
  }
}
