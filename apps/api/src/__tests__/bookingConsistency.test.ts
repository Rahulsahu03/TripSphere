import { describe, it, expect } from 'vitest';
import {
  enumerateStayNights,
  calculateNights,
  rangesOverlap,
  canTransition,
  RESERVATION_TRANSITIONS,
  HOLD_TRANSITIONS,
  REFUND_TRANSITIONS,
  toMinorUnits,
  fromMinorUnits,
  createHoldSchema,
  confirmBookingSchema,
} from '@tripsphere/shared';
import { computeWebhookSignature, verifyWebhookSignature } from '../lib/sandboxProviders';

describe('Booking date boundaries (check-in inclusive, check-out exclusive)', () => {
  it('enumerates nights properly without including checkout date', () => {
    const nights = enumerateStayNights('2026-12-20', '2026-12-23');
    expect(nights).toEqual(['2026-12-20', '2026-12-21', '2026-12-22']);
    expect(calculateNights('2026-12-20', '2026-12-23')).toBe(3);
  });

  it('allows back-to-back reservations (checkout == next checkin)', () => {
    expect(rangesOverlap('2026-12-10', '2026-12-13', '2026-12-13', '2026-12-15')).toBe(false);
  });

  it('detects overlapping stays accurately', () => {
    expect(rangesOverlap('2026-12-10', '2026-12-14', '2026-12-12', '2026-12-16')).toBe(true);
    expect(rangesOverlap('2026-12-10', '2026-12-14', '2026-12-10', '2026-12-11')).toBe(true);
  });

  it('rejects same-day or reversed checkout dates', () => {
    expect(() => enumerateStayNights('2026-12-20', '2026-12-20')).toThrow();
    expect(() => enumerateStayNights('2026-12-22', '2026-12-20')).toThrow();
  });
});

describe('Explicit reservation, hold & refund state transitions', () => {
  it('permits valid reservation transitions and rejects invalid jumps', () => {
    expect(canTransition(RESERVATION_TRANSITIONS, 'PENDING_PAYMENT', 'CONFIRMED')).toBe(true);
    expect(canTransition(RESERVATION_TRANSITIONS, 'PENDING_PAYMENT', 'PAYMENT_FAILED')).toBe(true);
    expect(canTransition(RESERVATION_TRANSITIONS, 'CONFIRMED', 'CANCELLED')).toBe(true);
    expect(canTransition(RESERVATION_TRANSITIONS, 'CANCELLED', 'CONFIRMED')).toBe(false);
    expect(canTransition(RESERVATION_TRANSITIONS, 'PAYMENT_FAILED', 'CONFIRMED')).toBe(false);
    expect(canTransition(RESERVATION_TRANSITIONS, 'PENDING_PAYMENT', 'CHECKED_IN')).toBe(false);
  });

  it('enforces hold and refund state machines', () => {
    expect(canTransition(HOLD_TRANSITIONS, 'ACTIVE', 'CONVERTED')).toBe(true);
    expect(canTransition(HOLD_TRANSITIONS, 'EXPIRED', 'CONVERTED')).toBe(false);
    expect(canTransition(REFUND_TRANSITIONS, 'REQUESTED', 'APPROVED')).toBe(true);
    expect(canTransition(REFUND_TRANSITIONS, 'PROCESSED', 'REJECTED')).toBe(false);
  });
});

describe('Currency precision & validation schemas', () => {
  it('converts minor units cleanly', () => {
    expect(toMinorUnits(349.99)).toBe(34999);
    expect(fromMinorUnits(34999)).toBe(349.99);
  });

  it('rejects invalid hold & booking payloads', () => {
    const badHold = createHoldSchema.safeParse({
      roomTypeId: 'rt_1',
      ratePlanId: 'rp_1',
      checkIn: '2026-12-25',
      checkOut: '2026-12-24',
    });
    expect(badHold.success).toBe(false);

    const badConfirm = confirmBookingSchema.safeParse({
      holdId: 'h_1',
      idempotencyKey: 'short',
      guests: [],
    });
    expect(badConfirm.success).toBe(false);
  });
});

describe('Sandbox webhook HMAC verification', () => {
  it('accepts valid HMAC signature and rejects tampered payloads', () => {
    const payload = JSON.stringify({ eventId: 'evt_1', status: 'CAPTURED' });
    const sig = computeWebhookSignature(payload);
    expect(verifyWebhookSignature(payload, sig)).toBe(true);
    expect(verifyWebhookSignature(payload + ' ', sig)).toBe(false);
    expect(verifyWebhookSignature(payload, 'deadbeef')).toBe(false);
  });
});
