import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../../apps/api/src/app';

const app = createApp();

describe('TripSphere API Integration & Security Guards', () => {
  it('GET /health returns 200 with service status and request ID', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.service).toBe('tripsphere-api');
    expect(res.headers['x-request-id']).toBeDefined();
  });

  it('GET /metrics exposes Prometheus metrics text', async () => {
    const res = await request(app).get('/metrics');
    expect(res.status).toBe(200);
    expect(res.text).toContain('tripsphere_uptime_seconds');
  });

  it('returns 404 envelope for unknown API routes', async () => {
    const res = await request(app).get('/api/v1/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('ROUTE_NOT_FOUND');
    expect(res.body.meta.requestId).toBeDefined();
  });

  it('rejects unauthenticated access to protected endpoints', async () => {
    expect((await request(app).get('/api/v1/auth/profile')).status).toBe(401);
    expect((await request(app).get('/api/v1/bookings')).status).toBe(401);
    expect((await request(app).post('/api/v1/bookings/hold').send({})).status).toBe(401);
    expect((await request(app).get('/api/v1/admin/analytics')).status).toBe(401);
  });

  it('rejects invalid registration input with Zod validation details', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      email: 'not-an-email',
      password: 'weak',
      firstName: '',
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects invalid webhook HMAC signature', async () => {
    const res = await request(app)
      .post('/api/v1/payments/webhook')
      .set('X-Sandbox-Signature', 'invalid_signature')
      .send({ providerEventId: 'evt_test', providerPaymentId: 'pay_test', eventType: 'payment.captured' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_SIGNATURE');
  });

  it('rejects invalid date range on property search', async () => {
    const res = await request(app)
      .get('/api/v1/properties/search?checkIn=2026-12-25&checkOut=2026-12-20');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});
