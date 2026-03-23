import { Router, Request, Response } from 'express';
import { auth } from '../middleware/auth';
import { adminOnly } from '../middleware/adminOnly';
import { query, queryOne, execute } from '../db';
import { v4 as uuidv4 } from 'uuid';

const DEFAULT_SALON_TYPES = ['Hair Salon', 'Beauty Parlour', 'Unisex Salon', 'Spa & Salon', 'Barber Shop'];

async function getAllowedSalonTypes(): Promise<string[]> {
  const row = await queryOne(
    "SELECT config_value FROM app_config WHERE config_key = 'salon_types'"
  ) as { config_value: string } | null;
  if (!row) return DEFAULT_SALON_TYPES;
  try { return JSON.parse(row.config_value); } catch { return DEFAULT_SALON_TYPES; }
}

const router = Router();
router.use(auth);

function mapSalon(s: any) {
  return {
    id: s.id, name: s.name, ownerName: s.owner_name, phone: s.phone,
    email: s.email ?? null, address: s.address, city: s.city ?? null,
    pinCode: s.pin_code, salonType: s.salon_type,
    gpsCoords: s.gps_coords,
    isActive: Boolean(s.is_active),
    assignedPromoterId: s.assigned_promoter_id ?? null,
    assignedPromoterName: s.assigned_promoter_name ?? null,
    createdAt: new Date(s.created_at).toISOString(),
  };
}

const SALON_JOIN = `
  SELECT s.*, u.name AS assigned_promoter_name
  FROM salons s LEFT JOIN users u ON u.id = s.assigned_promoter_id
`;

// GET /salons
router.get('/', async (req: Request, res: Response) => {
  const search = req.query.q as string | undefined;
  const isAdmin = req.user?.role === 'admin' || req.user?.role === 'manager';
  const activeFilter = isAdmin ? '' : 's.is_active = 1';
  const conditions: string[] = [];
  if (activeFilter) conditions.push(activeFilter);
  if (search) conditions.push('s.name LIKE ?');

  // Manager scoping: only see salons assigned to or created by their team members
  const params: any[] = search ? [`%${search}%`] : [];
  if (req.user?.role === 'manager') {
    conditions.push(
      `(s.assigned_promoter_id IN (SELECT id FROM users WHERE manager_id = ?) OR s.created_by IN (SELECT id FROM users WHERE manager_id = ?))`
    );
    params.push(req.user.employeeId, req.user.employeeId);
  }

  const whereClause = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';
  const limit = isAdmin ? 500 : (search ? 50 : 100);
  const rows = await query(`${SALON_JOIN} ${whereClause} ORDER BY s.name LIMIT ${Number(limit)}`, [...params]);
  res.json(rows.map(mapSalon));
});

// GET /salons/stats — aggregated visit stats per salon (admin/manager only)
router.get('/stats', async (req: Request, res: Response) => {
  const rows = await query(
    `SELECT
       s.id AS salon_id,
       COUNT(CASE WHEN v.status IN ('completed','synced') THEN 1 END) AS total_visits,
       MAX(CASE WHEN v.status IN ('completed','synced') THEN v.visit_date END) AS last_visit_date,
       COUNT(DISTINCT CASE WHEN v.status IN ('completed','synced') THEN v.user_id END) AS unique_promoters
     FROM salons s
     LEFT JOIN visits v ON v.salon_id = s.id
     GROUP BY s.id`
  );
  res.json(rows.map((r: any) => ({
    salonId: r.salon_id,
    totalVisits: Number(r.total_visits),
    lastVisitDate: r.last_visit_date
      ? (r.last_visit_date instanceof Date ? r.last_visit_date.toISOString().split('T')[0] : r.last_visit_date)
      : null,
    uniquePromoters: Number(r.unique_promoters),
  })));
});

// GET /salons/:id
router.get('/:id', async (req: Request, res: Response) => {
  const row = await queryOne(`${SALON_JOIN} WHERE s.id = ? AND s.is_active = 1`, [req.params.id]);
  if (!row) { res.status(404).json({ error: 'Salon not found' }); return; }
  res.json(mapSalon(row));
});

// POST /salons — open to all authenticated users (promoters can add salons from the field)
router.post('/', async (req: Request, res: Response) => {
  const { id, name, ownerName, phone, email, address, city, pinCode, salonType, gpsCoords, assignedPromoterId } = req.body;
  if (!name || !address) { res.status(400).json({ error: 'name and address required' }); return; }

  if (salonType) {
    const allowed = await getAllowedSalonTypes();
    const types = (salonType as string).split(',').map((t: string) => t.trim()).filter(Boolean);
    const invalid = types.filter((t: string) => !allowed.includes(t));
    if (invalid.length) {
      res.status(400).json({ error: `Invalid salon type(s): ${invalid.join(', ')}. Allowed: ${allowed.join(', ')}` });
      return;
    }
  }

  const salonId = id || uuidv4();
  // Auto-assign to creator if they're a sales_rep and no explicit assignee
  const effectiveAssignee = assignedPromoterId || (req.user.role === 'sales_rep' ? req.user.userId : null);

  await execute(
    `INSERT INTO salons (id, name, owner_name, phone, email, address, city, pin_code, salon_type, gps_coords, assigned_promoter_id, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       name = VALUES(name), owner_name = VALUES(owner_name), phone = VALUES(phone),
       email = VALUES(email), address = VALUES(address), city = VALUES(city),
       pin_code = VALUES(pin_code), salon_type = VALUES(salon_type),
       gps_coords = VALUES(gps_coords), assigned_promoter_id = VALUES(assigned_promoter_id),
       updated_at = NOW()`,
    [salonId, name, ownerName || null, phone || null, email || null, address,
     city || null, pinCode || null, salonType || null, gpsCoords || null, effectiveAssignee, req.user.userId]
  );

  // Auto-create today's assignment so salon appears in creator's daily plan
  if (effectiveAssignee) {
    const today = new Date().toISOString().split('T')[0];
    await execute(
      `INSERT IGNORE INTO visit_assignments (id, salon_id, user_id, assigned_date, assigned_by)
       VALUES (?, ?, ?, ?, ?)`,
      [uuidv4(), salonId, effectiveAssignee, today, req.user.userId]
    );
  }

  const saved = await queryOne(`${SALON_JOIN} WHERE s.id = ?`, [salonId]);
  res.status(201).json(mapSalon(saved));
});

// PATCH /salons/:id
router.patch('/:id', adminOnly, async (req: Request, res: Response) => {
  const { name, ownerName, phone, email, address, city, pinCode, salonType, gpsCoords, assignedPromoterId } = req.body;
  const row = await queryOne('SELECT id FROM salons WHERE id = ?', [req.params.id]);
  if (!row) { res.status(404).json({ error: 'Salon not found' }); return; }

  if (salonType) {
    const allowed = await getAllowedSalonTypes();
    const types = (salonType as string).split(',').map((t: string) => t.trim()).filter(Boolean);
    const invalid = types.filter((t: string) => !allowed.includes(t));
    if (invalid.length) {
      res.status(400).json({ error: `Invalid salon type(s): ${invalid.join(', ')}. Allowed: ${allowed.join(', ')}` });
      return;
    }
  }

  const fields: string[] = [];
  const vals: any[] = [];
  if (name !== undefined)               { fields.push('name = ?');                 vals.push(name); }
  if (ownerName !== undefined)          { fields.push('owner_name = ?');           vals.push(ownerName); }
  if (phone !== undefined)              { fields.push('phone = ?');                vals.push(phone || null); }
  if (email !== undefined)              { fields.push('email = ?');                vals.push(email || null); }
  if (address !== undefined)            { fields.push('address = ?');              vals.push(address); }
  if (city !== undefined)               { fields.push('city = ?');                 vals.push(city || null); }
  if (pinCode !== undefined)            { fields.push('pin_code = ?');             vals.push(pinCode); }
  if (salonType !== undefined)          { fields.push('salon_type = ?');           vals.push(salonType); }
  if (gpsCoords !== undefined)          { fields.push('gps_coords = ?');           vals.push(gpsCoords); }
  if (assignedPromoterId !== undefined) { fields.push('assigned_promoter_id = ?'); vals.push(assignedPromoterId || null); }

  if (fields.length === 0) { res.status(400).json({ error: 'No fields to update' }); return; }
  fields.push('updated_at = NOW()');

  await execute(`UPDATE salons SET ${fields.join(', ')} WHERE id = ?`, [...vals, req.params.id]);
  const saved = await queryOne(`${SALON_JOIN} WHERE s.id = ?`, [req.params.id]);
  res.json(mapSalon(saved));
});

// PATCH /salons/:id/status
router.patch('/:id/status', adminOnly, async (req: Request, res: Response) => {
  const { active } = req.body;
  if (typeof active !== 'boolean') { res.status(400).json({ error: 'active (boolean) required' }); return; }
  const row = await queryOne('SELECT id FROM salons WHERE id = ?', [req.params.id]);
  if (!row) { res.status(404).json({ error: 'Salon not found' }); return; }
  await execute('UPDATE salons SET is_active = ?, updated_at = NOW() WHERE id = ?', [active ? 1 : 0, req.params.id]);
  res.json({ id: req.params.id, active });
});

// DELETE /salons/:id (soft-delete)
router.delete('/:id', adminOnly, async (req: Request, res: Response) => {
  const row = await queryOne('SELECT id FROM salons WHERE id = ?', [req.params.id]);
  if (!row) { res.status(404).json({ error: 'Salon not found' }); return; }
  await execute('UPDATE salons SET is_active = 0, updated_at = NOW() WHERE id = ?', [req.params.id]);
  res.json({ id: req.params.id, deleted: true });
});

export default router;
