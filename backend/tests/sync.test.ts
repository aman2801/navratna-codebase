import { vi, describe, it, expect, beforeEach } from 'vitest';
import { mockQuery, mockQueryOne, mockExecute, mockPool } from './helpers/dbMock';

vi.mock('../src/db', () => ({
  query:    mockQuery,
  queryOne: mockQueryOne,
  execute:  mockExecute,
  pool:     mockPool,
}));

import request from 'supertest';
import app from '../src/app';
import { makeAccessToken } from './helpers/tokens';

const token = makeAccessToken();

beforeEach(() => {
  vi.clearAllMocks();
  mockExecute.mockResolvedValue({ affectedRows: 1 });
});

const SALON_ITEM = {
  id:   'client-salon-1',
  type: 'salon',
  data: { name: 'New Salon', address: '1 Test Road', ownerName: 'Owner' },
};

const VISIT_ITEM = {
  id:   'client-visit-1',
  type: 'visit',
  data: { salonId: 'salon-uuid-001', status: 'completed', date: '2024-01-15' },
};

const ORDER_ITEM = {
  id:   'client-order-1',
  type: 'order',
  data: {
    salonId: 'salon-uuid-001',
    items:   [{ productId: 'p1', productName: 'Oil', sku: 'OIL', price: 75, quantity: 2 }],
  },
};

// ─── POST /sync ───────────────────────────────────────────────────────────────

describe('POST /sync', () => {
  it('[POSITIVE] returns 200 with success when salon item syncs correctly', async () => {
    mockQueryOne.mockResolvedValueOnce(null); // salon does not exist yet

    const res = await request(app)
      .post('/sync')
      .set('Authorization', `Bearer ${token}`)
      .send({ items: [SALON_ITEM] });

    expect(res.status).toBe(200);
    expect(res.body.results[0].id).toBe('client-salon-1');
    expect(res.body.results[0].success).toBe(true);
    expect(res.body.results[0]).toHaveProperty('serverId');
  });

  it('[POSITIVE] syncs a visit item successfully', async () => {
    const res = await request(app)
      .post('/sync')
      .set('Authorization', `Bearer ${token}`)
      .send({ items: [VISIT_ITEM] });

    expect(res.status).toBe(200);
    expect(res.body.results[0].success).toBe(true);
  });

  it('[POSITIVE] syncs an order item successfully', async () => {
    const res = await request(app)
      .post('/sync')
      .set('Authorization', `Bearer ${token}`)
      .send({ items: [ORDER_ITEM] });

    expect(res.status).toBe(200);
    expect(res.body.results[0].success).toBe(true);
  });

  it('[POSITIVE] returns 207 when some items fail (partial success)', async () => {
    mockQueryOne.mockResolvedValueOnce(null); // salon check
    mockExecute
      .mockResolvedValueOnce({ affectedRows: 1 }) // salon INSERT succeeds
      .mockRejectedValueOnce(new Error('FK constraint')); // visit INSERT fails

    const res = await request(app)
      .post('/sync')
      .set('Authorization', `Bearer ${token}`)
      .send({ items: [SALON_ITEM, VISIT_ITEM] });

    expect(res.status).toBe(207);
    expect(res.body.results[0].success).toBe(true);
    expect(res.body.results[1].success).toBe(false);
    expect(res.body.results[1].error).toBeDefined();
  });

  it('[NEGATIVE] returns 400 when items is not provided', async () => {
    const res = await request(app)
      .post('/sync')
      .set('Authorization', `Bearer ${token}`)
      .send({});

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/items array required/i);
  });

  it('[NEGATIVE] returns 400 when items array is empty', async () => {
    const res = await request(app)
      .post('/sync')
      .set('Authorization', `Bearer ${token}`)
      .send({ items: [] });

    expect(res.status).toBe(400);
  });

  it('[NEGATIVE] marks item as failed for unknown type (returns 207)', async () => {
    const res = await request(app)
      .post('/sync')
      .set('Authorization', `Bearer ${token}`)
      .send({ items: [{ id: 'client-x', type: 'unknown_type', data: {} }] });

    expect(res.status).toBe(207);
    expect(res.body.results[0].success).toBe(false);
    expect(res.body.results[0].error).toMatch(/unknown type/i);
  });

  it('[EDGE] skips INSERT when salon with same ID already exists in DB', async () => {
    mockQueryOne.mockResolvedValueOnce({ id: 'existing-salon' }); // already exists

    const res = await request(app)
      .post('/sync')
      .set('Authorization', `Bearer ${token}`)
      .send({
        items: [{
          id: 'client-1', type: 'salon',
          data: { id: 'existing-salon', name: 'Salon', address: '1 Rd' },
        }],
      });

    expect(res.status).toBe(200);
    expect(mockExecute).not.toHaveBeenCalled();
  });

  it('[NEGATIVE] returns 401 without auth token', async () => {
    const res = await request(app).post('/sync').send({ items: [SALON_ITEM] });
    expect(res.status).toBe(401);
  });
});
