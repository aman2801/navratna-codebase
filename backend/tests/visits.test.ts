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
import { makeVisitRow } from './helpers/mockData';

const token = makeAccessToken();

beforeEach(() => {
  vi.clearAllMocks();
  mockExecute.mockResolvedValue({ affectedRows: 1 });
});

// ─── GET /visits ─────────────────────────────────────────────────────────────

describe("GET /visits (today's visits)", () => {
  it("[POSITIVE] returns today's visits for authenticated user", async () => {
    mockQuery.mockResolvedValueOnce([makeVisitRow()]);

    const res = await request(app)
      .get('/visits')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body[0]).toMatchObject({ id: 'visit-uuid-001', salonName: 'Glamour Cuts' });
  });

  it('[POSITIVE] returns empty array when no visits today', async () => {
    mockQuery.mockResolvedValueOnce([]);

    const res = await request(app)
      .get('/visits')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('[NEGATIVE] returns 401 without auth token', async () => {
    const res = await request(app).get('/visits');
    expect(res.status).toBe(401);
  });
});

// ─── GET /visits/history ─────────────────────────────────────────────────────

describe('GET /visits/history', () => {
  it('[POSITIVE] returns paginated visit history', async () => {
    mockQuery.mockResolvedValueOnce([makeVisitRow(), makeVisitRow({ id: 'visit-uuid-002' })]);

    const res = await request(app)
      .get('/visits/history')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
  });

  it('[POSITIVE] passes date filter to DB when provided', async () => {
    mockQuery.mockResolvedValueOnce([makeVisitRow()]);

    await request(app)
      .get('/visits/history?date=2024-01-15')
      .set('Authorization', `Bearer ${token}`);

    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining('AND v.visit_date = ?'),
      expect.arrayContaining(['2024-01-15']),
    );
  });

  it('[EDGE] caps limit at 100 even when higher value is requested', async () => {
    mockQuery.mockResolvedValueOnce([]);

    await request(app)
      .get('/visits/history?limit=500&offset=0')
      .set('Authorization', `Bearer ${token}`);

    expect(mockQuery).toHaveBeenCalledWith(
      expect.any(String),
      expect.arrayContaining([100, 0]),
    );
  });

  it('[EDGE] defaults to limit 20 and offset 0', async () => {
    mockQuery.mockResolvedValueOnce([]);

    await request(app)
      .get('/visits/history')
      .set('Authorization', `Bearer ${token}`);

    expect(mockQuery).toHaveBeenCalledWith(
      expect.any(String),
      expect.arrayContaining([20, 0]),
    );
  });
});

// ─── GET /visits/:id ─────────────────────────────────────────────────────────

describe('GET /visits/:id', () => {
  it('[POSITIVE] returns visit with photos array', async () => {
    mockQueryOne.mockResolvedValueOnce(makeVisitRow());
    mockQuery.mockResolvedValueOnce([]);

    const res = await request(app)
      .get('/visits/visit-uuid-001')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.id).toBe('visit-uuid-001');
    expect(res.body.photos).toEqual([]);
  });

  it('[NEGATIVE] returns 404 when visit does not exist or belongs to another user', async () => {
    mockQueryOne.mockResolvedValueOnce(null);

    const res = await request(app)
      .get('/visits/nonexistent-id')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(404);
    expect(res.body.error).toMatch(/visit not found/i);
  });
});

// ─── POST /visits ─────────────────────────────────────────────────────────────

describe('POST /visits', () => {
  it('[POSITIVE] creates a new visit and returns 201', async () => {
    const savedVisit = makeVisitRow({ status: 'in_progress' });
    mockExecute
      .mockResolvedValueOnce({ affectedRows: 1 })
      .mockResolvedValueOnce({ affectedRows: 0 });
    mockQueryOne.mockResolvedValueOnce(savedVisit);
    mockQuery.mockResolvedValueOnce([]);

    const res = await request(app)
      .post('/visits')
      .set('Authorization', `Bearer ${token}`)
      .send({ salonId: 'salon-uuid-001', status: 'in_progress' });

    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty('id');
    expect(res.body.status).toBe('in_progress');
    expect(res.body.photos).toEqual([]);
  });

  it('[POSITIVE] calculates durationMin from startTime and endTime', async () => {
    mockExecute
      .mockResolvedValueOnce({ affectedRows: 1 })
      .mockResolvedValueOnce({ affectedRows: 0 });
    mockQueryOne.mockResolvedValueOnce(makeVisitRow({ duration_min: 45 }));
    mockQuery.mockResolvedValueOnce([]);

    await request(app)
      .post('/visits')
      .set('Authorization', `Bearer ${token}`)
      .send({
        salonId:   'salon-uuid-001',
        startTime: '2024-01-15T09:00:00Z',
        endTime:   '2024-01-15T09:45:00Z',
      });

    expect(mockExecute).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO visits'),
      expect.arrayContaining([45]),
    );
  });

  it('[POSITIVE] uses provided id for upsert', async () => {
    const existingId = 'existing-visit-uuid';
    mockExecute
      .mockResolvedValueOnce({ affectedRows: 1 })
      .mockResolvedValueOnce({ affectedRows: 0 });
    mockQueryOne.mockResolvedValueOnce(makeVisitRow({ id: existingId }));
    mockQuery.mockResolvedValueOnce([]);

    await request(app)
      .post('/visits')
      .set('Authorization', `Bearer ${token}`)
      .send({ id: existingId, salonId: 'salon-uuid-001', status: 'completed' });

    expect(mockExecute).toHaveBeenCalledWith(
      expect.stringContaining('ON DUPLICATE KEY UPDATE'),
      expect.arrayContaining([existingId]),
    );
  });

  it('[NEGATIVE] returns 400 when salonId is missing', async () => {
    const res = await request(app)
      .post('/visits')
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'in_progress' });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/salonId required/i);
  });

  it('[NEGATIVE] returns 401 without token', async () => {
    const res = await request(app).post('/visits').send({ salonId: 'salon-uuid-001' });
    expect(res.status).toBe(401);
  });
});

// ─── POST /visits/photos/upload ───────────────────────────────────────────────

describe('POST /visits/photos/upload', () => {
  // Note: since multer is mocked, we send JSON body so express.json() parses req.body.
  // The mock multer middleware will inject req.file when x-mock-upload: true header is set.

  it('[POSITIVE] uploads photo and returns 201 with photo data', async () => {
    mockQueryOne.mockResolvedValueOnce({ id: 'visit-uuid-001' });
    mockExecute.mockResolvedValueOnce({ affectedRows: 1 });

    const res = await request(app)
      .post('/visits/photos/upload')
      .set('Authorization', `Bearer ${token}`)
      .set('x-mock-upload', 'true')
      .send({ visitId: 'visit-uuid-001', type: 'exterior' });

    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty('id');
    expect(res.body).toHaveProperty('uri');
    expect(res.body.type).toBe('exterior');
  });

  it('[NEGATIVE] returns 400 when visitId is not provided', async () => {
    const res = await request(app)
      .post('/visits/photos/upload')
      .set('Authorization', `Bearer ${token}`)
      .set('x-mock-upload', 'true')
      .send({ type: 'exterior' });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/visitId and type required/i);
  });

  it('[NEGATIVE] returns 400 when type is not provided', async () => {
    const res = await request(app)
      .post('/visits/photos/upload')
      .set('Authorization', `Bearer ${token}`)
      .set('x-mock-upload', 'true')
      .send({ visitId: 'visit-uuid-001' });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/visitId and type required/i);
  });

  it('[NEGATIVE] returns 403 when visit does not belong to authenticated user', async () => {
    mockQueryOne.mockResolvedValueOnce(null);

    const res = await request(app)
      .post('/visits/photos/upload')
      .set('Authorization', `Bearer ${token}`)
      .set('x-mock-upload', 'true')
      .send({ visitId: 'other-users-visit', type: 'interior' });

    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/access denied/i);
  });

  it('[NEGATIVE] returns 400 when no file is uploaded', async () => {
    const res = await request(app)
      .post('/visits/photos/upload')
      .set('Authorization', `Bearer ${token}`)
      .field('visitId', 'visit-uuid-001')
      .field('type', 'exterior');

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/no file/i);
  });
});
