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
import { makeAccessToken, makeAdminToken } from './helpers/tokens';

const adminToken   = makeAdminToken();
const regularToken = makeAccessToken();

beforeEach(() => {
  vi.clearAllMocks();
});

// ─── GET /admin/reports/visits ────────────────────────────────────────────────

describe('GET /admin/reports/visits', () => {
  it('[POSITIVE] returns visit report data for a given month', async () => {
    mockQuery.mockResolvedValueOnce([
      { rep_name: 'Rajan Sharma', employee_id: 'EMP001', total_visits: 22, completed: 18, synced: 15 },
      { rep_name: 'Priya Kumar',  employee_id: 'EMP002', total_visits: 15, completed: 10, synced: 8 },
    ]);

    const res = await request(app)
      .get('/admin/reports/visits?month=2024-01')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.month).toBe('2024-01');
    expect(res.body.data).toHaveLength(2);
    expect(res.body.data[0]).toMatchObject({
      rep_name:  'Rajan Sharma',
      completed: 18,
    });
  });

  it('[POSITIVE] defaults to current month format (YYYY-MM) when no param', async () => {
    mockQuery.mockResolvedValueOnce([]);

    const res = await request(app)
      .get('/admin/reports/visits')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.month).toMatch(/^\d{4}-\d{2}$/);
  });

  it('[NEGATIVE] returns 403 for non-admin', async () => {
    const res = await request(app)
      .get('/admin/reports/visits?month=2024-01')
      .set('Authorization', `Bearer ${regularToken}`);

    expect(res.status).toBe(403);
  });
});

// ─── GET /admin/reports/orders ────────────────────────────────────────────────

describe('GET /admin/reports/orders', () => {
  it('[POSITIVE] returns order report with total_value', async () => {
    mockQuery.mockResolvedValueOnce([
      { rep_name: 'Rajan Sharma', employee_id: 'EMP001', total_orders: 12, total_value: 5400 },
    ]);

    const res = await request(app)
      .get('/admin/reports/orders?month=2024-01')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data[0].total_value).toBe(5400);
    expect(res.body.data[0].total_orders).toBe(12);
  });

  it('[POSITIVE] defaults to current month when no param', async () => {
    mockQuery.mockResolvedValueOnce([]);

    const res = await request(app)
      .get('/admin/reports/orders')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.month).toMatch(/^\d{4}-\d{2}$/);
  });

  it('[NEGATIVE] returns 403 for non-admin', async () => {
    const res = await request(app)
      .get('/admin/reports/orders?month=2024-01')
      .set('Authorization', `Bearer ${regularToken}`);

    expect(res.status).toBe(403);
  });
});

// ─── GET /admin/reports/attendance ───────────────────────────────────────────

describe('GET /admin/reports/attendance', () => {
  it('[POSITIVE] returns attendance report grouped by rep', async () => {
    mockQuery.mockResolvedValueOnce([
      { rep_name: 'Rajan Sharma', employee_id: 'EMP001', present: 18, late: 3, absent: 2 },
    ]);

    const res = await request(app)
      .get('/admin/reports/attendance?month=2024-01')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data[0]).toMatchObject({ present: 18, late: 3, absent: 2 });
  });

  it('[POSITIVE] defaults to current month when no param', async () => {
    mockQuery.mockResolvedValueOnce([]);

    const res = await request(app)
      .get('/admin/reports/attendance')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.month).toMatch(/^\d{4}-\d{2}$/);
  });

  it('[NEGATIVE] returns 403 for non-admin', async () => {
    const res = await request(app)
      .get('/admin/reports/attendance?month=2024-01')
      .set('Authorization', `Bearer ${regularToken}`);

    expect(res.status).toBe(403);
  });
});
