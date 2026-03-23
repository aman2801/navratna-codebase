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
import {
  makeAccessToken,
  makeExpiredToken,
  MALFORMED_TOKEN,
} from './helpers/tokens';
import { makeUserRow } from './helpers/mockData';

const token = makeAccessToken();

beforeEach(() => {
  vi.clearAllMocks();
  mockExecute.mockResolvedValue({ affectedRows: 1 });
});

// ─── GET /me/profile ─────────────────────────────────────────────────────────

describe('GET /me/profile', () => {
  it('[POSITIVE] returns full user profile without password_hash', async () => {
    mockQueryOne.mockResolvedValueOnce(makeUserRow());

    const res = await request(app)
      .get('/me/profile')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      id:         'user-uuid-001',
      employeeId: 'EMP001',
      name:       'Rajan Sharma',
      role:       'sales_rep',
    });
    expect(res.body).not.toHaveProperty('password_hash');
  });

  it('[POSITIVE] includes avatarUrl when avatar_path is set', async () => {
    mockQueryOne.mockResolvedValueOnce(makeUserRow({ avatar_path: 'uploads/avatars/user-uuid-001.jpg' }));

    const res = await request(app)
      .get('/me/profile')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.avatarUrl).toContain('uploads/avatars/user-uuid-001.jpg');
  });

  it('[POSITIVE] returns null avatarUrl when no avatar is set', async () => {
    mockQueryOne.mockResolvedValueOnce(makeUserRow({ avatar_path: null }));

    const res = await request(app)
      .get('/me/profile')
      .set('Authorization', `Bearer ${token}`);

    expect(res.body.avatarUrl).toBeNull();
  });

  it('[NEGATIVE] returns 401 without token', async () => {
    const res = await request(app).get('/me/profile');
    expect(res.status).toBe(401);
  });

  it('[NEGATIVE] returns 401 with expired token', async () => {
    const res = await request(app)
      .get('/me/profile')
      .set('Authorization', `Bearer ${makeExpiredToken()}`);
    expect(res.status).toBe(401);
  });

  it('[NEGATIVE] returns 401 with malformed token', async () => {
    const res = await request(app)
      .get('/me/profile')
      .set('Authorization', `Bearer ${MALFORMED_TOKEN}`);
    expect(res.status).toBe(401);
  });

  it('[NEGATIVE] returns 401 when Authorization header is missing Bearer prefix', async () => {
    const res = await request(app)
      .get('/me/profile')
      .set('Authorization', token);
    expect(res.status).toBe(401);
  });

  it('[NEGATIVE] returns 404 when user is not found in DB', async () => {
    mockQueryOne.mockResolvedValueOnce(null);

    const res = await request(app)
      .get('/me/profile')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(404);
    expect(res.body.error).toMatch(/user not found/i);
  });
});

// ─── GET /me/stats ───────────────────────────────────────────────────────────

describe('GET /me/stats', () => {
  it('[POSITIVE] returns totalVisits, totalSalons, and syncRate', async () => {
    mockQuery
      .mockResolvedValueOnce([{ c: 42 }])
      .mockResolvedValueOnce([{ c: 15 }])
      .mockResolvedValueOnce([{ c: 38 }])
      .mockResolvedValueOnce([{ c: 42 }]);

    const res = await request(app)
      .get('/me/stats')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.totalVisits).toBe(42);
    expect(res.body.totalSalons).toBe(15);
    expect(res.body.syncRate).toBe('90%');
  });

  it('[EDGE] returns syncRate 100% when there are no completed visits (division-by-zero guard)', async () => {
    mockQuery
      .mockResolvedValueOnce([{ c: 0 }])
      .mockResolvedValueOnce([{ c: 0 }])
      .mockResolvedValueOnce([{ c: 0 }])
      .mockResolvedValueOnce([{ c: 0 }]);

    const res = await request(app)
      .get('/me/stats')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.syncRate).toBe('100%');
  });

  it('[NEGATIVE] returns 401 without token', async () => {
    const res = await request(app).get('/me/stats');
    expect(res.status).toBe(401);
  });
});

// ─── GET /me/daily-plan ──────────────────────────────────────────────────────

describe('GET /me/daily-plan', () => {
  it('[POSITIVE] returns progress and pendingSalons for mixed assignments', async () => {
    mockQuery.mockResolvedValueOnce([
      { id: 'a1', salon_id: 'salon-1', salon_name: 'Salon A', address: '1 MG Rd', visit_id: 'v1', status: 'completed' },
      { id: 'a2', salon_id: 'salon-2', salon_name: 'Salon B', address: '2 MG Rd', visit_id: null,  status: 'assigned' },
    ]);

    const res = await request(app)
      .get('/me/daily-plan')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.progress.target).toBe(2);
    expect(res.body.progress.done).toBe(1);
    expect(res.body.progress.left).toBe(1);
    expect(res.body.pendingSalons).toHaveLength(1);
    expect(res.body.pendingSalons[0].salonId).toBe('salon-2');
  });

  it('[EDGE] returns empty plan when no assignments exist', async () => {
    mockQuery.mockResolvedValueOnce([]);

    const res = await request(app)
      .get('/me/daily-plan')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.progress.target).toBe(0);
    expect(res.body.pendingSalons).toEqual([]);
  });

  it('[EDGE] returns empty pendingSalons when all are completed/synced', async () => {
    mockQuery.mockResolvedValueOnce([
      { id: 'a1', salon_id: 'salon-1', salon_name: 'Salon A', address: '1 MG Rd', visit_id: 'v1', status: 'synced' },
    ]);

    const res = await request(app)
      .get('/me/daily-plan')
      .set('Authorization', `Bearer ${token}`);

    expect(res.body.pendingSalons).toEqual([]);
    expect(res.body.progress.left).toBe(0);
  });
});

// ─── PATCH /me/settings ──────────────────────────────────────────────────────

describe('PATCH /me/settings', () => {
  it('[POSITIVE] updates phone when provided', async () => {
    const res = await request(app)
      .patch('/me/settings')
      .set('Authorization', `Bearer ${token}`)
      .send({ phone: '9999999999' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(mockExecute).toHaveBeenCalledWith(
      'UPDATE users SET phone = ? WHERE id = ?',
      ['9999999999', 'user-uuid-001'],
    );
  });

  it('[POSITIVE] updates language via upsert when provided', async () => {
    const res = await request(app)
      .patch('/me/settings')
      .set('Authorization', `Bearer ${token}`)
      .send({ language: 'hi' });

    expect(res.status).toBe(200);
    expect(mockExecute).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO user_settings'),
      expect.arrayContaining(['hi']),
    );
  });

  it('[POSITIVE] updates both phone and language when both provided', async () => {
    const res = await request(app)
      .patch('/me/settings')
      .set('Authorization', `Bearer ${token}`)
      .send({ phone: '8888888888', language: 'en' });

    expect(res.status).toBe(200);
    expect(mockExecute).toHaveBeenCalledTimes(2);
  });

  it('[EDGE] returns success when no fields provided (no-op)', async () => {
    const res = await request(app)
      .patch('/me/settings')
      .set('Authorization', `Bearer ${token}`)
      .send({});

    expect(res.status).toBe(200);
    expect(mockExecute).not.toHaveBeenCalled();
  });

  it('[NEGATIVE] returns 401 without token', async () => {
    const res = await request(app).patch('/me/settings').send({ phone: '9999999999' });
    expect(res.status).toBe(401);
  });
});

// ─── PATCH /me/avatar ────────────────────────────────────────────────────────

describe('PATCH /me/avatar', () => {
  it('[POSITIVE] updates avatar_path and returns avatarUrl when file is provided', async () => {
    const res = await request(app)
      .patch('/me/avatar')
      .set('Authorization', `Bearer ${token}`)
      .set('x-mock-upload', 'true');

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('avatarUrl');
    expect(res.body.avatarUrl).toContain('uploads/avatars/');
    expect(mockExecute).toHaveBeenCalledWith(
      'UPDATE users SET avatar_path = ? WHERE id = ?',
      [expect.stringContaining('uploads/avatars/'), 'user-uuid-001'],
    );
  });

  it('[NEGATIVE] returns 400 when no file is uploaded', async () => {
    const res = await request(app)
      .patch('/me/avatar')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/no file/i);
  });
});
