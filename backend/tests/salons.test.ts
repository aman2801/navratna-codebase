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
import { makeSalonRow } from './helpers/mockData';

const token = makeAccessToken();

beforeEach(() => {
  vi.clearAllMocks();
  mockExecute.mockResolvedValue({ affectedRows: 1 });
});

// ─── GET /salons ─────────────────────────────────────────────────────────────

describe('GET /salons', () => {
  it('[POSITIVE] returns list of active salons', async () => {
    mockQuery.mockResolvedValueOnce([
      makeSalonRow(),
      makeSalonRow({ id: 'salon-2', name: 'Style Hub' }),
    ]);

    const res = await request(app)
      .get('/salons')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    expect(res.body[0]).toMatchObject({ id: 'salon-uuid-001', name: 'Glamour Cuts' });
  });

  it('[POSITIVE] passes search query as LIKE filter', async () => {
    mockQuery.mockResolvedValueOnce([makeSalonRow()]);

    await request(app)
      .get('/salons?q=Glamour')
      .set('Authorization', `Bearer ${token}`);

    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining('LIKE ?'),
      ['%Glamour%'],
    );
  });

  it('[EDGE] returns empty array when no salons match search', async () => {
    mockQuery.mockResolvedValueOnce([]);

    const res = await request(app)
      .get('/salons?q=nonexistent')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('[NEGATIVE] returns 401 without token', async () => {
    const res = await request(app).get('/salons');
    expect(res.status).toBe(401);
  });
});

// ─── GET /salons/:id ─────────────────────────────────────────────────────────

describe('GET /salons/:id', () => {
  it('[POSITIVE] returns a specific salon by ID', async () => {
    mockQueryOne.mockResolvedValueOnce(makeSalonRow());

    const res = await request(app)
      .get('/salons/salon-uuid-001')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.id).toBe('salon-uuid-001');
    expect(res.body.name).toBe('Glamour Cuts');
  });

  it('[NEGATIVE] returns 404 for a non-existent salon', async () => {
    mockQueryOne.mockResolvedValueOnce(null);

    const res = await request(app)
      .get('/salons/does-not-exist')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(404);
    expect(res.body.error).toMatch(/salon not found/i);
  });
});

// ─── POST /salons ─────────────────────────────────────────────────────────────

describe('POST /salons', () => {
  it('[POSITIVE] creates a salon and returns 201', async () => {
    mockQueryOne.mockResolvedValueOnce(makeSalonRow({ name: 'New Salon', address: '99 Test St' }));

    const res = await request(app)
      .post('/salons')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'New Salon', address: '99 Test St', ownerName: 'Test Owner', phone: '9000000000' });

    expect(res.status).toBe(201);
    expect(res.body.name).toBe('New Salon');
    expect(mockExecute).toHaveBeenCalledOnce();
  });

  it('[NEGATIVE] returns 400 when name is missing', async () => {
    const res = await request(app)
      .post('/salons')
      .set('Authorization', `Bearer ${token}`)
      .send({ address: '99 Test St' });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/name and address required/i);
  });

  it('[NEGATIVE] returns 400 when address is missing', async () => {
    const res = await request(app)
      .post('/salons')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'New Salon' });

    expect(res.status).toBe(400);
  });

  it('[EDGE] uses provided id for upsert', async () => {
    mockQueryOne.mockResolvedValueOnce(makeSalonRow({ id: 'custom-salon-id' }));

    const res = await request(app)
      .post('/salons')
      .set('Authorization', `Bearer ${token}`)
      .send({ id: 'custom-salon-id', name: 'Updated Salon', address: '1 Main St' });

    expect(res.status).toBe(201);
    expect(mockExecute).toHaveBeenCalledWith(
      expect.stringContaining('ON DUPLICATE KEY UPDATE'),
      expect.arrayContaining(['custom-salon-id']),
    );
  });
});
