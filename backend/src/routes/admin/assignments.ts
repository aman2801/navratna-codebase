import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { query, queryOne, execute } from '../../db';
import { getScopeFilter, isInManagerScope } from '../../middleware/scopeFilter';
import { getTodayIST } from '../../utils/dateUtils';

const router = Router();

// GET /admin/assignments
router.get('/', async (req: Request, res: Response) => {
  const date   = (req.query.date as string) || getTodayIST();
  const userId = req.query.userId as string | undefined;
  const scope  = getScopeFilter(req.user);

  // scope.clause uses `u` alias; users already joined below
  const conditions: string[] = ['va.assigned_date = ?'];
  const params: any[] = [date];

  if (userId) { conditions.push('va.user_id = ?'); params.push(userId); }
  if (scope.clause) { conditions.push(scope.clause.replace(/^AND /, '')); params.push(...scope.params); }

  const rows = await query(
    `SELECT va.*, u.name AS user_name, s.name AS salon_name
     FROM visit_assignments va
     JOIN users  u ON u.id = va.user_id
     JOIN salons s ON s.id = va.salon_id
     WHERE ${conditions.join(' AND ')}
     ORDER BY u.name, s.name`,
    params
  );
  res.json((rows as any[]).map(r => ({
    id:           r.id,
    userId:       r.user_id,
    userName:     r.user_name,
    salonId:      r.salon_id,
    salonName:    r.salon_name,
    assignedDate: r.assigned_date,
    visitId:      r.visit_id ?? null,
    status:       r.visit_id ? 'completed' : 'pending',
  })));
});

// POST /admin/assignments
router.post('/', async (req: Request, res: Response) => {
  const { userId, salonIds, date } = req.body;
  if (!userId || !salonIds?.length || !date) {
    res.status(400).json({ error: 'userId, salonIds[], date required' }); return;
  }

  // Managers can only assign visits to their own team members
  if (req.user.role === 'manager') {
    const target = await queryOne('SELECT manager_id FROM users WHERE id = ?', [userId]) as any;
    if (!target || !isInManagerScope(req.user, target.manager_id)) {
      res.status(403).json({ error: 'You can only assign visits to your team members' }); return;
    }
  }

  const adminId = req.user.userId;
  let inserted = 0;

  for (const salonId of salonIds) {
    const id = uuidv4();
    await execute(
      `INSERT IGNORE INTO visit_assignments (id, user_id, salon_id, assigned_date, assigned_by)
       VALUES (?, ?, ?, ?, ?)`,
      [id, userId, salonId, date, adminId]
    );
    inserted++;
  }

  res.status(201).json({ assigned: inserted });
});

// DELETE /admin/assignments/:id
router.delete('/:id', async (req: Request, res: Response) => {
  // Managers can only delete assignments for their own team
  if (req.user.role === 'manager') {
    const row = await queryOne(
      'SELECT u.manager_id FROM visit_assignments va JOIN users u ON u.id = va.user_id WHERE va.id = ?',
      [req.params.id]
    ) as any;
    if (!row) { res.status(404).json({ error: 'Assignment not found' }); return; }
    if (!isInManagerScope(req.user, row.manager_id)) {
      res.status(403).json({ error: 'Access denied' }); return;
    }
  }

  await execute('DELETE FROM visit_assignments WHERE id = ?', [req.params.id]);
  res.json({ success: true });
});

export default router;
