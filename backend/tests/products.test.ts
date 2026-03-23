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
import { makeProductRow } from './helpers/mockData';

const token = makeAccessToken();

beforeEach(() => {
  vi.clearAllMocks();
});

// ─── GET /products ────────────────────────────────────────────────────────────

describe('GET /products', () => {
  it('[POSITIVE] returns all active products with correct field types', async () => {
    mockQuery.mockResolvedValueOnce([
      makeProductRow(),
      makeProductRow({ id: 'prod-2', name: 'Navratna Almond', is_free: 1 }),
    ]);

    const res = await request(app)
      .get('/products')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    expect(res.body[0]).toMatchObject({
      id:       'prod-uuid-001',
      name:     'Navratna Cool Oil',
      sku:      'NTO-100',
      category: 'oil',
    });
    expect(typeof res.body[0].price).toBe('number');
    expect(typeof res.body[0].isFree).toBe('boolean');
    expect(res.body[0].isFree).toBe(false);
    expect(res.body[1].isFree).toBe(true);
  });

  it('[POSITIVE] filters by category when query param provided', async () => {
    mockQuery.mockResolvedValueOnce([makeProductRow()]);

    await request(app)
      .get('/products?category=oil')
      .set('Authorization', `Bearer ${token}`);

    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining('AND category = ?'),
      ['oil'],
    );
  });

  it('[EDGE] returns empty array when category has no products', async () => {
    mockQuery.mockResolvedValueOnce([]);

    const res = await request(app)
      .get('/products?category=marketing')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('[NEGATIVE] returns 401 without auth token', async () => {
    const res = await request(app).get('/products');
    expect(res.status).toBe(401);
  });

  it('[POSITIVE] returns all products without category filter when no query param', async () => {
    mockQuery.mockResolvedValueOnce([makeProductRow()]);

    await request(app)
      .get('/products')
      .set('Authorization', `Bearer ${token}`);

    // No-category path calls query(sql) with no second argument
    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining('ORDER BY category, name'),
    );
  });
});
