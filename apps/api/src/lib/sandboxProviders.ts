import crypto from 'crypto';
import { env } from '../config/env';
import { logger } from './logger';

/**
 * LOCAL SANDBOX INTEGRATIONS
 * Clearly labeled functional local sandboxes — NO real credit cards,
 * NO live external SMTP, and NO proprietary third-party API secrets.
 */

export interface SandboxPaymentChargeResult {
  provider: string;
  providerPaymentId: string;
  status: 'CAPTURED' | 'FAILED';
  failureReason?: string;
  rawEventId: string;
  signature: string;
}

export function computeWebhookSignature(payload: string): string {
  return crypto
    .createHmac('sha256', env.PAYMENT_WEBHOOK_SECRET)
    .update(payload)
    .digest('hex');
}

export function verifyWebhookSignature(payload: string, signature: string | undefined): boolean {
  if (!signature) return false;
  const expected = computeWebhookSignature(payload);
  try {
    return crypto.timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(signature, 'hex'));
  } catch {
    return false;
  }
}

export async function chargeSandboxPayment(params: {
  amountMinor: number;
  currency: string;
  bookingReference: string;
  simulation: 'SUCCEED' | 'FAIL_DECLINED' | 'FAIL_TIMEOUT' | 'DUPLICATE_CALLBACK';
}): Promise<SandboxPaymentChargeResult> {
  const providerPaymentId = `pay_sbx_${crypto.randomBytes(8).toString('hex')}`;
  const rawEventId = `evt_sbx_${crypto.randomBytes(8).toString('hex')}`;

  if (params.simulation === 'FAIL_DECLINED') {
    const payload = JSON.stringify({ providerPaymentId, status: 'FAILED', ref: params.bookingReference });
    return {
      provider: env.PAYMENT_PROVIDER,
      providerPaymentId,
      status: 'FAILED',
      failureReason: 'SANDBOX_CARD_DECLINED: Simulated insufficient funds.',
      rawEventId,
      signature: computeWebhookSignature(payload),
    };
  }

  if (params.simulation === 'FAIL_TIMEOUT') {
    const payload = JSON.stringify({ providerPaymentId, status: 'FAILED', ref: params.bookingReference });
    return {
      provider: env.PAYMENT_PROVIDER,
      providerPaymentId,
      status: 'FAILED',
      failureReason: 'SANDBOX_GATEWAY_TIMEOUT: Upstream payment provider timed out.',
      rawEventId,
      signature: computeWebhookSignature(payload),
    };
  }

  const payload = JSON.stringify({
    providerPaymentId,
    status: 'CAPTURED',
    amountMinor: params.amountMinor,
    currency: params.currency,
    ref: params.bookingReference,
  });

  return {
    provider: env.PAYMENT_PROVIDER,
    providerPaymentId,
    status: 'CAPTURED',
    rawEventId,
    signature: computeWebhookSignature(payload),
  };
}

export async function issueSandboxRefund(params: {
  providerPaymentId: string;
  amountMinor: number;
  currency: string;
}): Promise<{ providerRefundId: string; status: 'PROCESSED' }> {
  logger.info('Sandbox refund issued', {
    provider: env.PAYMENT_PROVIDER,
    paymentId: params.providerPaymentId,
    amountMinor: params.amountMinor,
    currency: params.currency,
  });
  return {
    providerRefundId: `ref_sbx_${crypto.randomBytes(8).toString('hex')}`,
    status: 'PROCESSED',
  };
}

export async function sendSandboxEmail(params: {
  to: string;
  subject: string;
  body: string;
  template?: string;
}): Promise<{ messageId: string; provider: string; delivered: boolean }> {
  const messageId = `msg_sbx_${crypto.randomBytes(6).toString('hex')}`;
  logger.info('Sandbox email dispatched (local sink — no external SMTP)', {
    provider: env.EMAIL_PROVIDER,
    messageId,
    template: params.template ?? 'generic',
    toMasked: params.to.replace(/^(.).+(@.+)$/, '$1***$2'),
    subject: params.subject,
  });
  return { messageId, provider: env.EMAIL_PROVIDER, delivered: true };
}

const SANDBOX_CITY_COORDS: Record<string, { lat: number; lng: number }> = {
  paris: { lat: 48.8566, lng: 2.3522 },
  tokyo: { lat: 35.6895, lng: 139.6917 },
  bali: { lat: -8.5069, lng: 115.2625 },
  santorini: { lat: 36.4618, lng: 25.3753 },
  'new york': { lat: 40.7248, lng: -73.9988 },
  london: { lat: 51.4988, lng: -0.179 },
  dubai: { lat: 25.1124, lng: 55.139 },
  barcelona: { lat: 41.3917, lng: 2.1649 },
  zermatt: { lat: 46.0207, lng: 7.7491 },
  kyoto: { lat: 35.0116, lng: 135.7681 },
};

export function geocodeSandboxCity(city: string): { lat: number; lng: number; provider: string } {
  const match = SANDBOX_CITY_COORDS[city.trim().toLowerCase()];
  return {
    ...(match ?? { lat: 0, lng: 0 }),
    provider: env.MAPS_PROVIDER,
  };
}

export async function syncExternalInventoryMock(propertyId: string): Promise<{
  synced: boolean;
  provider: string;
  checkedAt: string;
  discrepancies: number;
}> {
  return {
    synced: true,
    provider: env.INVENTORY_SYNC_PROVIDER,
    checkedAt: new Date().toISOString(),
    discrepancies: 0,
  };
}
