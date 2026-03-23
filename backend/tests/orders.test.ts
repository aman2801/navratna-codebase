import { vi, describe, it, expect, beforeEach } from 'vitest';
import { mockQuery, mockQueryOne, mockExecute, mockPool, mockConnection } from './helpers/dbMock';

vi.mock('../src/db', () => ({
  query:    mockQuery,
  queryOne: mockQueryOne,
  execute:  mockExecute,
  pool:     mockPool,
}));

import request from 'supertest';
import app from '../src/app';
import { makeAccessToken } from './helpers/tokens';
import { makeOrderRow, makeOrderItemRow } from './helpers/mockData';

const token = makeAccessToken();

const VALID_ITEM = { productId: 'prod-uuid-001', productName: 'Navratna Cool Oil', sku: 'NTO-100', price: 75, quantity: 3 };

beforeEach(() => {
  vi.clearAllMocks();
  mockExecute.mockResolvedValue({ affectedRows: 1 });
  mockConnection.beginTransaction.mockResolvedValue(undefined);
  mockConnection.execute.mockResolvedValue([{ affectedRows: 1 }]);
  mockConnection.commit.mockResolvedValue(undefined);
  mockConnection.rollback.mockResolvedValue(undefined);
  mockConnection.release.mockReset();
  mockPool.getConnection.mockResolvedValue(mockConnection);
});

// ─── GET /orders ──────────────────────────────────────────────────────────────

describe('GET /orders', () => {
  it('[POSITIVE] returns paginated orders with items', async () => {
    mockQuery.mockResolvedValueOnce([{ id: 'order-uuid-001' }]);
    mockQueryOne.mockResolvedValueOnce(makeOrderRow());
    mockQuery.mockResolvedValueOnce([makeOrderItemRow()]);

    const res = await request(app)
      .get('/orders')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0]).toMatchObject({ id: 'order-uuid-001', total: 225 });
    expect(res.body[0].items).toHaveLength(1);
  });

  it('[POSITIVE] returns empty array when no orders exist', async () => {
    mockQuery.mockResolvedValueOnce([]);

    const res = await request(app)
      .get('/orders')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('[EDGE] caps limit at 100 even when a higher limit is requested', async () => {
    mockQuery.mockResolvedValueOnce([]);

    await request(app)
      .get('/orders?limit=999')
      .set('Authorization', `Bearer ${token}`);

    expect(mockQuery).toHaveBeenCalledWith(
      expect.any(String),
      ['user-uuid-001', 100, 0],
    );
  });

  it('[NEGATIVE] returns 401 without token', async () => {
    const res = await request(app).get('/orders');
    expect(res.status).toBe(401);
  });
});

// ─── POST /orders ─────────────────────────────────────────────────────────────

describe('POST /orders', () => {
  it('[POSITIVE] creates order in a transaction and returns 201 with correct total', async () => {
    mockConnection.execute
      .mockResolvedValueOnce([{ affectedRows: 1 }])  // INSERT order
      .mockResolvedValueOnce([{ affectedRows: 0 }])  // DELETE items
      .mockResolvedValueOnce([{ affectedRows: 1 }]); // INSERT item
    mockQueryOne.mockResolvedValueOnce(makeOrderRow({ total: 225 }));
    mockQuery.mockResolvedValueOnce([makeOrderItemRow()]);

    const res = await request(app)
      .post('/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({ salonId: 'salon-uuid-001', items: [VALID_ITEM] });

    expect(res.status).toBe(201);
    expect(res.body.total).toBe(225);
    expect(mockConnection.beginTransaction).toHaveBeenCalledOnce();
    expect(mockConnection.commit).toHaveBeenCalledOnce();
    expect(mockConnection.release).toHaveBeenCalledOnce();
  });

  it('[POSITIVE] calculates total correctly for multiple items', async () => {
    mockConnection.execute
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([{ affectedRows: 0 }])
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([{ affectedRows: 1 }]);
    mockQueryOne.mockResolvedValueOnce(makeOrderRow({ total: 350 }));
    mockQuery.mockResolvedValueOnce([]);

    const res = await request(app)
      .post('/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        salonId: 'salon-uuid-001',
        items: [
          { productId: 'p1', productName: 'Oil A', sku: 'A1', price: 100, quantity: 2 },
          { productId: 'p2', productName: 'Oil B', sku: 'B2', price: 150, quantity: 1 },
        ],
      });

    expect(res.status).toBe(201);
    // 100*2 + 150*1 = 350 — passed to INSERT
    expect(mockConnection.execute).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO orders'),
      expect.arrayContaining([350]),
    );
  });

  it('[POSITIVE] updates visit with orderId when visitId is provided', async () => {
    mockConnection.execute
      .mockResolvedValueOnce([{ affectedRows: 1 }])  // INSERT order
      .mockResolvedValueOnce([{ affectedRows: 0 }])  // DELETE items
      .mockResolvedValueOnce([{ affectedRows: 1 }])  // INSERT item
      .mockResolvedValueOnce([{ affectedRows: 1 }]); // UPDATE visits
    mockQueryOne.mockResolvedValueOnce(makeOrderRow());
    mockQuery.mockResolvedValueOnce([]);

    await request(app)
      .post('/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({ salonId: 'salon-uuid-001', visitId: 'visit-uuid-001', items: [VALID_ITEM] });

    expect(mockConnection.execute).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE visits SET order_id = ?'),
      expect.any(Array),
    );
  });

  it('[NEGATIVE] returns 400 when salonId is missing (transaction never started)', async () => {
    const res = await request(app)
      .post('/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({ items: [VALID_ITEM] });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/salonId and items required/i);
    expect(mockConnection.beginTransaction).not.toHaveBeenCalled();
  });

  it('[NEGATIVE] returns 400 when items array is empty', async () => {
    const res = await request(app)
      .post('/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({ salonId: 'salon-uuid-001', items: [] });

    expect(res.status).toBe(400);
  });

  it('[NEGATIVE] returns 400 when items field is absent', async () => {
    const res = await request(app)
      .post('/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({ salonId: 'salon-uuid-001' });

    expect(res.status).toBe(400);
  });

  it('[EDGE] rolls back transaction and still releases connection when DB throws', async () => {
    mockConnection.execute
      .mockResolvedValueOnce([{ affectedRows: 1 }])   // INSERT order ok
      .mockResolvedValueOnce([{ affectedRows: 0 }])   // DELETE items ok
      .mockRejectedValueOnce(new Error('FK constraint')); // item INSERT fails

    const res = await request(app)
      .post('/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({ salonId: 'salon-uuid-001', items: [VALID_ITEM] });

    expect(res.status).toBe(500);
    expect(mockConnection.rollback).toHaveBeenCalledOnce();
    expect(mockConnection.release).toHaveBeenCalledOnce();
  });
});
