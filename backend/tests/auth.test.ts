import { vi, describe, it, expect, beforeEach } from 'vitest';
import { mockQuery, mockQueryOne, mockExecute, mockPool } from './helpers/dbMock';

vi.mock('../src/db', () => ({
  query:    mockQuery,
  queryOne: mockQueryOne,
  execute:  mockExecute,
  pool:     mockPool,
}));

import request from 'supertest';
import bcrypt from 'bcryptjs';
import app from '../src/app';
import { makeRefreshToken, makeExpiredRefreshToken } from './helpers/tokens';
import { makeUserRow, makeRefreshTokenRow } from './helpers/mockData';

const KNOWN_PASSWORD = 'password123';
const KNOWN_HASH     = bcrypt.hashSync(KNOWN_PASSWORD, 1);

beforeEach(() => {
  vi.clearAllMocks();
  mockExecute.mockResolvedValue({ affectedRows: 1 });
});

// ─── POST /auth/login ────────────────────────────────────────────────────────

describe('POST /auth/login', () => {
  it('[POSITIVE] returns accessToken, refreshToken, and user on valid credentials', async () => {
    mockQueryOne.mockResolvedValueOnce(makeUserRow({ password_hash: KNOWN_HASH }));

    const res = await request(app)
      .post('/auth/login')
      .send({ employeeId: 'EMP001', password: KNOWN_PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('accessToken');
    expect(res.body).toHaveProperty('refreshToken');
    expect(res.body.user).toMatchObject({
      employeeId: 'EMP001',
      name:       'Rajan Sharma',
      role:       'sales_rep',
    });
    expect(res.body.user).not.toHaveProperty('password_hash');
    expect(mockExecute).toHaveBeenCalledOnce();
  });

  it('[NEGATIVE] returns 400 when employeeId is missing', async () => {
    const res = await request(app).post('/auth/login').send({ password: KNOWN_PASSWORD });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/employeeId and password are required/i);
  });

  it('[NEGATIVE] returns 400 when password is missing', async () => {
    const res = await request(app).post('/auth/login').send({ employeeId: 'EMP001' });
    expect(res.status).toBe(400);
  });

  it('[NEGATIVE] returns 400 when body is empty', async () => {
    const res = await request(app).post('/auth/login').send({});
    expect(res.status).toBe(400);
  });

  it('[NEGATIVE] returns 401 when employee does not exist', async () => {
    mockQueryOne.mockResolvedValueOnce(null);
    const res = await request(app).post('/auth/login').send({ employeeId: 'NOTEXIST', password: 'any' });
    expect(res.status).toBe(401);
    expect(res.body.error).toMatch(/invalid credentials/i);
  });

  it('[NEGATIVE] returns 401 when password is wrong', async () => {
    mockQueryOne.mockResolvedValueOnce(makeUserRow({ password_hash: KNOWN_HASH }));
    const res = await request(app).post('/auth/login').send({ employeeId: 'EMP001', password: 'wrong-password' });
    expect(res.status).toBe(401);
  });

  it('[EDGE] returns 401 for inactive user (queryOne returns null due to is_active=1 filter)', async () => {
    mockQueryOne.mockResolvedValueOnce(null);
    const res = await request(app).post('/auth/login').send({ employeeId: 'EMP001', password: KNOWN_PASSWORD });
    expect(res.status).toBe(401);
  });
});

// ─── POST /auth/refresh ──────────────────────────────────────────────────────

describe('POST /auth/refresh', () => {
  it('[POSITIVE] rotates refresh token and returns new tokens', async () => {
    const validRefresh = makeRefreshToken('user-uuid-001');
    mockQueryOne
      .mockResolvedValueOnce(makeRefreshTokenRow({ token: validRefresh }))
      .mockResolvedValueOnce(makeUserRow());
    mockExecute
      .mockResolvedValueOnce({ affectedRows: 1 })
      .mockResolvedValueOnce({ affectedRows: 1 });

    const res = await request(app).post('/auth/refresh').send({ refreshToken: validRefresh });

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('accessToken');
    expect(res.body).toHaveProperty('refreshToken');
    // Verify token rotation: DELETE old + INSERT new
    expect(mockExecute).toHaveBeenCalledTimes(2);
    expect(mockExecute).toHaveBeenNthCalledWith(1,
      expect.stringContaining('DELETE FROM refresh_tokens WHERE id = ?'),
      expect.any(Array),
    );
    expect(mockExecute).toHaveBeenNthCalledWith(2,
      expect.stringContaining('INSERT INTO refresh_tokens'),
      expect.any(Array),
    );
  });

  it('[NEGATIVE] returns 400 when refreshToken is not provided', async () => {
    const res = await request(app).post('/auth/refresh').send({});
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/refreshToken required/i);
  });

  it('[NEGATIVE] returns 401 for a malformed refresh token', async () => {
    const res = await request(app).post('/auth/refresh').send({ refreshToken: 'not.a.real.token' });
    expect(res.status).toBe(401);
    expect(res.body.error).toMatch(/invalid refresh token/i);
  });

  it('[EDGE] returns 401 for an expired refresh token', async () => {
    const expired = makeExpiredRefreshToken('user-uuid-001');
    const res = await request(app).post('/auth/refresh').send({ refreshToken: expired });
    expect(res.status).toBe(401);
  });

  it('[EDGE] returns 401 when token is valid JWT but not in DB (revoked)', async () => {
    const validRefresh = makeRefreshToken('user-uuid-001');
    mockQueryOne.mockResolvedValueOnce(null);
    const res = await request(app).post('/auth/refresh').send({ refreshToken: validRefresh });
    expect(res.status).toBe(401);
    expect(res.body.error).toMatch(/revoked or expired/i);
  });

  it('[EDGE] returns 401 when user is deactivated after token was issued', async () => {
    const validRefresh = makeRefreshToken('user-uuid-001');
    mockQueryOne
      .mockResolvedValueOnce(makeRefreshTokenRow())
      .mockResolvedValueOnce(null);
    const res = await request(app).post('/auth/refresh').send({ refreshToken: validRefresh });
    expect(res.status).toBe(401);
    expect(res.body.error).toMatch(/user not found/i);
  });
});

// ─── POST /auth/logout ───────────────────────────────────────────────────────

describe('POST /auth/logout', () => {
  it('[POSITIVE] returns success and deletes refresh token from DB', async () => {
    const refreshToken = makeRefreshToken();
    const res = await request(app).post('/auth/logout').send({ refreshToken });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true });
    expect(mockExecute).toHaveBeenCalledOnce();
    expect(mockExecute).toHaveBeenCalledWith(
      expect.stringContaining('DELETE FROM refresh_tokens WHERE token = ?'),
      [refreshToken],
    );
  });

  it('[POSITIVE] returns success without refreshToken (no-op)', async () => {
    const res = await request(app).post('/auth/logout').send({});
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true });
    expect(mockExecute).not.toHaveBeenCalled();
  });

  it('[POSITIVE] returns success with completely empty body', async () => {
    const res = await request(app).post('/auth/logout').send();
    expect(res.status).toBe(200);
  });
});

// ─── GET /health ─────────────────────────────────────────────────────────────

describe('GET /health', () => {
  it('[POSITIVE] returns status ok with ISO timestamp', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.ts).toBeDefined();
    expect(() => new Date(res.body.ts)).not.toThrow();
  });

  it('[POSITIVE] does not require authentication', async () => {
    const res = await request(app).get('/health');
    expect(res.status).not.toBe(401);
    expect(res.status).not.toBe(403);
  });
});
