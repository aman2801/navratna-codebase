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
import { makeNotificationRow } from './helpers/mockData';

const token = makeAccessToken();

beforeEach(() => {
  vi.clearAllMocks();
  mockExecute.mockResolvedValue({ affectedRows: 1 });
});

// ─── GET /notifications ───────────────────────────────────────────────────────

describe('GET /notifications', () => {
  it('[POSITIVE] returns notifications with is_read mapped to boolean and ISO createdAt', async () => {
    mockQuery.mockResolvedValueOnce([
      makeNotificationRow({ is_read: 0 }),
      makeNotificationRow({ id: 'n2', is_read: 1 }),
    ]);

    const res = await request(app)
      .get('/notifications')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    expect(res.body[0].read).toBe(false);
    expect(res.body[1].read).toBe(true);
    expect(typeof res.body[0].createdAt).toBe('string');
    expect(() => new Date(res.body[0].createdAt)).not.toThrow();
  });

  it('[POSITIVE] returns empty array when no notifications', async () => {
    mockQuery.mockResolvedValueOnce([]);

    const res = await request(app)
      .get('/notifications')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });
});

// ─── PATCH /notifications/:id/read ───────────────────────────────────────────

describe('PATCH /notifications/:id/read', () => {
  it('[POSITIVE] marks notification as read and scopes to authenticated user', async () => {
    const res = await request(app)
      .patch('/notifications/notif-uuid-001/read')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(mockExecute).toHaveBeenCalledWith(
      'UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?',
      ['notif-uuid-001', 'user-uuid-001'],
    );
  });
});

// ─── POST /notifications/mark-all-read ───────────────────────────────────────

describe('POST /notifications/mark-all-read', () => {
  it('[POSITIVE] marks all notifications as read for authenticated user', async () => {
    const res = await request(app)
      .post('/notifications/mark-all-read')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(mockExecute).toHaveBeenCalledWith(
      'UPDATE notifications SET is_read = 1 WHERE user_id = ?',
      ['user-uuid-001'],
    );
  });
});
