export type RoleName = 'TRAVELER' | 'PROPERTY_MANAGER' | 'SUPPORT_AGENT' | 'ADMIN';

export type PropertyStatus = 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'ARCHIVED';
export type PropertyType = 'HOTEL' | 'RESORT' | 'BOUTIQUE' | 'VILLA' | 'APARTMENT' | 'LODGE';

export type HoldStatus = 'ACTIVE' | 'CONVERTED' | 'EXPIRED' | 'RELEASED';

export type ReservationStatus =
  | 'PENDING_PAYMENT'
  | 'CONFIRMED'
  | 'CHECKED_IN'
  | 'CHECKED_OUT'
  | 'CANCELLED'
  | 'PAYMENT_FAILED'
  | 'EXPIRED';

export type PaymentStatus = 'PENDING' | 'AUTHORIZED' | 'CAPTURED' | 'FAILED' | 'REFUNDED' | 'PARTIALLY_REFUNDED';

export type RefundStatus = 'REQUESTED' | 'APPROVED' | 'PROCESSED' | 'REJECTED' | 'FAILED';

export type TicketStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';
export type TicketPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
  meta?: {
    requestId: string;
    timestamp: string;
    pagination?: PaginationMeta;
  };
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

/**
 * Explicit allowed state transitions for Reservation lifecycle.
 * Prevents invalid jumps (e.g. CANCELLED -> CONFIRMED or PENDING_PAYMENT -> CHECKED_IN).
 */
export const RESERVATION_TRANSITIONS: Record<ReservationStatus, ReservationStatus[]> = {
  PENDING_PAYMENT: ['CONFIRMED', 'PAYMENT_FAILED', 'EXPIRED', 'CANCELLED'],
  CONFIRMED: ['CHECKED_IN', 'CANCELLED'],
  CHECKED_IN: ['CHECKED_OUT'],
  CHECKED_OUT: [],
  CANCELLED: [],
  PAYMENT_FAILED: [],
  EXPIRED: [],
};

export const HOLD_TRANSITIONS: Record<HoldStatus, HoldStatus[]> = {
  ACTIVE: ['CONVERTED', 'EXPIRED', 'RELEASED'],
  CONVERTED: [],
  EXPIRED: [],
  RELEASED: [],
};

export const REFUND_TRANSITIONS: Record<RefundStatus, RefundStatus[]> = {
  REQUESTED: ['APPROVED', 'REJECTED'],
  APPROVED: ['PROCESSED', 'FAILED'],
  PROCESSED: [],
  REJECTED: [],
  FAILED: ['APPROVED', 'REJECTED'],
};

export function canTransition<T extends string>(
  map: Record<T, T[]>,
  from: T,
  to: T
): boolean {
  return map[from]?.includes(to) ?? false;
}

export const ROLES: readonly RoleName[] = [
  'TRAVELER',
  'PROPERTY_MANAGER',
  'SUPPORT_AGENT',
  'ADMIN',
] as const;

export const CURRENCY_MINOR_UNIT_FACTOR = 100;

export function toMinorUnits(amount: number): number {
  return Math.round(amount * CURRENCY_MINOR_UNIT_FACTOR);
}

export function fromMinorUnits(minor: number): number {
  return Number((minor / CURRENCY_MINOR_UNIT_FACTOR).toFixed(2));
}

export function formatCurrency(amount: number, currency = 'USD'): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

/**
 * Strict date helper enforcing check-in inclusive / check-out exclusive semantics.
 * All date strings use YYYY-MM-DD in UTC midnight to eliminate timezone drift.
 */
export function parseIsoDateOnly(dateStr: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) {
    throw new Error(`Invalid date format "${dateStr}". Expected YYYY-MM-DD.`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month ||
    date.getUTCDate() !== day
  ) {
    throw new Error(`Invalid calendar date "${dateStr}".`);
  }
  return date;
}

export function formatIsoDateOnly(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Returns every night date [checkIn, checkOut) (check-in inclusive, check-out exclusive).
 */
export function enumerateStayNights(checkIn: string, checkOut: string): string[] {
  const start = parseIsoDateOnly(checkIn);
  const end = parseIsoDateOnly(checkOut);
  if (end <= start) {
    throw new Error('Check-out date must be strictly after check-in date.');
  }
  const nights: string[] = [];
  const cursor = new Date(start.getTime());
  while (cursor < end) {
    nights.push(formatIsoDateOnly(cursor));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return nights;
}

export function calculateNights(checkIn: string, checkOut: string): number {
  const start = parseIsoDateOnly(checkIn);
  const end = parseIsoDateOnly(checkOut);
  return Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
}

export function rangesOverlap(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string
): boolean {
  // Half-open intervals [start, end) overlap iff aStart < bEnd && bStart < aEnd
  return aStart < bEnd && bStart < aEnd;
}
