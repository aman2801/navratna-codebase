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
import { makeAssignmentRow } from './helpers/mockData';

const adminToken   = makeAdminToken();
const regularToken = makeAccessToken();

beforeEach(() => {
  vi.clearAllMocks();
  mockExecute.mockResolvedValue({ affectedRows: 1 });
});

// ─── GET /admin/assignments ───────────────────────────────────────────────────

describe('GET /admin/assignments', () => {
  it('[POSITIVE] returns assignments for a specific date', async () => {
    mockQuery.mockResolvedValueOnce([makeAssignmentRow()]);

    const res = await request(app)
      .get('/admin/assignments?date=2024-01-15')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(mockQuery).toHaveBeenCalledWith(
      expect.any(String),
      expect.arrayContaining(['2024-01-15']),
    );
  });

  it('[POSITIVE] filters by userId when provided', async () => {
    mockQuery.mockResolvedValueOnce([makeAssignmentRow()]);

    await request(app)
      .get('/admin/assignments?date=2024-01-15&userId=user-uuid-001')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining('AND va.user_id = ?'),
      ['2024-01-15', 'user-uuid-001'],
    );
  });

  it('[NEGATIVE] returns 403 for non-admin', async () => {
    const res = await request(app)
      .get('/admin/assignments')
      .set('Authorization', `Bearer ${regularToken}`);

    expect(res.status).toBe(403);
  });

  it('[NEGATIVE] returns 401 without token', async () => {
    const res = await request(app).get('/admin/assignments');
    expect(res.status).toBe(401);
  });
});

// ─── POST /admin/assignments ──────────────────────────────────────────────────

describe('POST /admin/assignments', () => {
  it('[POSITIVE] creates assignments and returns count equal to salonIds length', async () => {
    const res = await request(app)
      .post('/admin/assignments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ userId: 'user-uuid-001', salonIds: ['salon-1', 'salon-2', 'salon-3'], date: '2024-01-16' });

    expect(res.status).toBe(201);
    expect(res.body.assigned).toBe(3);
    expect(mockExecute).toHaveBeenCalledTimes(3);
  });

  it('[NEGATIVE] returns 400 when userId is missing', async () => {
    const res = await request(app)
      .post('/admin/assignments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ salonIds: ['salon-1'], date: '2024-01-16' });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/userId, salonIds\[\], date required/i);
  });

  it('[NEGATIVE] returns 400 when salonIds is empty', async () => {
    const res = await request(app)
      .post('/admin/assignments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ userId: 'user-uuid-001', salonIds: [], date: '2024-01-16' });

    expect(res.status).toBe(400);
  });

  it('[NEGATIVE] returns 400 when date is missing', async () => {
    const res = await request(app)
      .post('/admin/assignments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ userId: 'user-uuid-001', salonIds: ['salon-1'] });

    expect(res.status).toBe(400);
  });

  it('[EDGE] creates 10 assignments in a single request', async () => {
    const salonIds = Array.from({ length: 10 }, (_, i) => `salon-${i}`);

    const res = await request(app)
      .post('/admin/assignments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ userId: 'user-uuid-001', salonIds, date: '2024-01-16' });

    expect(res.status).toBe(201);
    expect(res.body.assigned).toBe(10);
    expect(mockExecute).toHaveBeenCalledTimes(10);
  });
});

// ─── DELETE /admin/assignments/:id ────────────────────────────────────────────

describe('DELETE /admin/assignments/:id', () => {
  it('[POSITIVE] deletes an assignment', async () => {
    const res = await request(app)
      .delete('/admin/assignments/assign-uuid-001')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(mockExecute).toHaveBeenCalledWith(
      'DELETE FROM visit_assignments WHERE id = ?',
      ['assign-uuid-001'],
    );
  });
});
