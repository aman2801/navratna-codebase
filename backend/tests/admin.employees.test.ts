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
import { makeAccessToken, makeAdminToken, makeManagerToken } from './helpers/tokens';
import { makeUserRow } from './helpers/mockData';

const adminToken   = makeAdminToken();
const regularToken = makeAccessToken(); // role=sales_rep

beforeEach(() => {
  vi.clearAllMocks();
  mockExecute.mockResolvedValue({ affectedRows: 1 });
});

// ─── GET /admin/employees ─────────────────────────────────────────────────────

describe('GET /admin/employees', () => {
  it('[POSITIVE] returns list of all employees for admin role', async () => {
    mockQuery.mockResolvedValueOnce([
      makeUserRow(),
      makeUserRow({ id: 'u2', employee_id: 'EMP002', name: 'Rahul K' }),
    ]);

    const res = await request(app)
      .get('/admin/employees')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
  });

  it('[POSITIVE] also accessible to manager role', async () => {
    mockQuery.mockResolvedValueOnce([]);

    const res = await request(app)
      .get('/admin/employees')
      .set('Authorization', `Bearer ${makeManagerToken()}`);

    expect(res.status).toBe(200);
  });

  it('[NEGATIVE] returns 403 when sales_rep accesses admin route', async () => {
    const res = await request(app)
      .get('/admin/employees')
      .set('Authorization', `Bearer ${regularToken}`);

    expect(res.status).toBe(403);
  });

  it('[NEGATIVE] returns 401 without any token', async () => {
    const res = await request(app).get('/admin/employees');
    expect(res.status).toBe(401);
  });
});

// ─── POST /admin/employees ────────────────────────────────────────────────────

describe('POST /admin/employees', () => {
  it('[POSITIVE] creates a new employee and returns 201 with initials', async () => {
    mockQueryOne.mockResolvedValueOnce(null); // no duplicate

    const res = await request(app)
      .post('/admin/employees')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ employeeId: 'EMP999', name: 'New Employee', password: 'pass123', role: 'sales_rep' });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      employeeId: 'EMP999',
      name:       'New Employee',
      role:       'sales_rep',
    });
    expect(res.body).toHaveProperty('id');
    expect(res.body.initials).toBe('NE');
  });

  it('[POSITIVE] defaults to sales_rep role when role not specified', async () => {
    mockQueryOne.mockResolvedValueOnce(null);

    const res = await request(app)
      .post('/admin/employees')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ employeeId: 'EMP888', name: 'Default Role User', password: 'pass123' });

    expect(res.body.role).toBe('sales_rep');
  });

  it('[NEGATIVE] returns 400 when employeeId is missing', async () => {
    const res = await request(app)
      .post('/admin/employees')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'No ID User', password: 'pass123' });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/employeeId, name, password required/i);
  });

  it('[NEGATIVE] returns 400 when name is missing', async () => {
    const res = await request(app)
      .post('/admin/employees')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ employeeId: 'EMP777', password: 'pass123' });

    expect(res.status).toBe(400);
  });

  it('[NEGATIVE] returns 400 when password is missing', async () => {
    const res = await request(app)
      .post('/admin/employees')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ employeeId: 'EMP666', name: 'No Pass User' });

    expect(res.status).toBe(400);
  });

  it('[NEGATIVE] returns 409 when employeeId already exists', async () => {
    mockQueryOne.mockResolvedValueOnce({ id: 'existing-id' });

    const res = await request(app)
      .post('/admin/employees')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ employeeId: 'EMP001', name: 'Duplicate', password: 'pass123' });

    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/already exists/i);
  });

  it('[NEGATIVE] returns 403 when sales_rep tries to create employee', async () => {
    const res = await request(app)
      .post('/admin/employees')
      .set('Authorization', `Bearer ${regularToken}`)
      .send({ employeeId: 'EMP555', name: 'Test', password: 'pass123' });

    expect(res.status).toBe(403);
  });
});

// ─── PATCH /admin/employees/:id ───────────────────────────────────────────────

describe('PATCH /admin/employees/:id', () => {
  it('[POSITIVE] updates employee name and dailyTarget', async () => {
    const res = await request(app)
      .patch('/admin/employees/user-uuid-001')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Updated Name', dailyTarget: 8 });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(mockExecute).toHaveBeenCalledWith(
      expect.stringContaining('name = ?'),
      expect.arrayContaining(['Updated Name', 8, 'user-uuid-001']),
    );
  });

  it('[POSITIVE] soft-deactivates employee when isActive=false', async () => {
    await request(app)
      .patch('/admin/employees/user-uuid-001')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false });

    expect(mockExecute).toHaveBeenCalledWith(
      expect.stringContaining('is_active = ?'),
      expect.arrayContaining([0]),
    );
  });

  it('[NEGATIVE] returns 400 when no fields are provided', async () => {
    const res = await request(app)
      .patch('/admin/employees/user-uuid-001')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/nothing to update/i);
  });
});

// ─── DELETE /admin/employees/:id ─────────────────────────────────────────────

describe('DELETE /admin/employees/:id', () => {
  it('[POSITIVE] soft-deletes employee by setting is_active=0', async () => {
    const res = await request(app)
      .delete('/admin/employees/user-uuid-001')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(mockExecute).toHaveBeenCalledWith(
      'UPDATE users SET is_active = 0 WHERE id = ?',
      ['user-uuid-001'],
    );
  });
});
