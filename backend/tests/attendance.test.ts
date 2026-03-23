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
import { makeAttendanceRow } from './helpers/mockData';

const token = makeAccessToken();

beforeEach(() => {
  vi.clearAllMocks();
  mockExecute.mockResolvedValue({ affectedRows: 1 });
});

// ─── POST /attendance/check-in ───────────────────────────────────────────────

describe('POST /attendance/check-in', () => {
  it('[POSITIVE] creates attendance record with gpsCoords and returns checkedInAt and status', async () => {
    const res = await request(app)
      .post('/attendance/check-in')
      .set('Authorization', `Bearer ${token}`)
      .send({ gpsCoords: '19.0760,72.8777' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body).toHaveProperty('checkedInAt');
    expect(['present', 'late']).toContain(res.body.status);
    expect(res.body.gpsCoords).toBe('19.0760,72.8777');
    expect(mockExecute).toHaveBeenCalledOnce();
    expect(mockExecute).toHaveBeenCalledWith(
      expect.stringContaining('ON DUPLICATE KEY UPDATE'),
      expect.any(Array),
    );
  });

  it('[POSITIVE] works without gpsCoords (optional field returns null)', async () => {
    const res = await request(app)
      .post('/attendance/check-in')
      .set('Authorization', `Bearer ${token}`)
      .send({});

    expect(res.status).toBe(200);
    expect(res.body.gpsCoords).toBeUndefined();
  });

  it('[NEGATIVE] returns 401 without token', async () => {
    const res = await request(app).post('/attendance/check-in').send({});
    expect(res.status).toBe(401);
  });
});

// ─── POST /attendance/check-out ──────────────────────────────────────────────

describe('POST /attendance/check-out', () => {
  it('[POSITIVE] records check-out and returns durationMin', async () => {
    const checkInTime = new Date(Date.now() - 5 * 60 * 60 * 1000); // 5 hours ago
    mockQueryOne.mockResolvedValueOnce({ id: 'att-uuid-001', check_in_at: checkInTime });

    const res = await request(app)
      .post('/attendance/check-out')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body).toHaveProperty('checkedOutAt');
    expect(res.body.durationMin).toBeGreaterThan(0);
    expect(mockExecute).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE attendance SET check_out_at = ?'),
      expect.any(Array),
    );
  });

  it('[NEGATIVE] returns 400 when no attendance record exists for today', async () => {
    mockQueryOne.mockResolvedValueOnce(null);

    const res = await request(app)
      .post('/attendance/check-out')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/not checked in today/i);
  });

  it('[NEGATIVE] returns 400 when check_in_at is null in the record', async () => {
    mockQueryOne.mockResolvedValueOnce({ id: 'att-uuid-001', check_in_at: null });

    const res = await request(app)
      .post('/attendance/check-out')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/check-in record missing/i);
  });
});

// ─── GET /attendance ─────────────────────────────────────────────────────────

describe('GET /attendance', () => {
  it('[POSITIVE] returns summary and records for default month', async () => {
    mockQuery.mockResolvedValueOnce([
      makeAttendanceRow({ status: 'present' }),
      makeAttendanceRow({ id: 'att-2', attend_date: new Date('2024-01-16'), status: 'late' }),
      makeAttendanceRow({ id: 'att-3', attend_date: new Date('2024-01-17'), status: 'absent', check_in_at: null, check_out_at: null }),
    ]);

    const res = await request(app)
      .get('/attendance')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.summary.present).toBe(1);
    expect(res.body.summary.late).toBe(1);
    expect(res.body.summary.absent).toBe(1);
    expect(res.body.records).toHaveLength(3);
    expect(res.body.records[2].checkIn).toBeNull();
  });

  it('[POSITIVE] passes month query param to DB', async () => {
    mockQuery.mockResolvedValueOnce([]);

    const res = await request(app)
      .get('/attendance?month=2024-01')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.month).toBe('2024-01');
    expect(mockQuery).toHaveBeenCalledWith(
      expect.any(String),
      expect.arrayContaining(['user-uuid-001', '2024-01']),
    );
  });

  it('[EDGE] returns zero summary and empty records when no attendance exists', async () => {
    mockQuery.mockResolvedValueOnce([]);

    const res = await request(app)
      .get('/attendance?month=2020-01')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.summary).toEqual({ present: 0, absent: 0, late: 0 });
    expect(res.body.records).toEqual([]);
  });
});
