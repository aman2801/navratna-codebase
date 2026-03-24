import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { query, queryOne, execute } from '../../db';
import { auditLog } from '../../audit';
import { getScopeFilter, isInManagerScope } from '../../middleware/scopeFilter';
import { getCurrentMonthIST, getMonthStartIST, getTodayIST } from '../../utils/dateUtils';

const router = Router();

// GET /admin/employees?role=sales_rep|manager|admin
router.get('/', async (req: Request, res: Response) => {
  const role = req.query.role as string | undefined;
  const scope = getScopeFilter(req.user);

  const conditions: string[] = ['1=1'];
  const params: any[] = [];
  if (role) { conditions.push('u.role = ?'); params.push(role); }

  const currentMonth = getCurrentMonthIST();
  const rows = await query(
    `SELECT u.id, u.employee_id, u.name, u.initials, u.role, u.phone, u.email,
            u.territory, u.daily_target, u.is_active, u.created_at, u.manager_id,
            (SELECT COUNT(*) FROM visits v2
             WHERE v2.user_id = u.id AND v2.status = 'incomplete'
               AND DATE_FORMAT(v2.visit_date, '%Y-%m') = ?) AS incomplete_this_month
     FROM users u
     WHERE ${conditions.join(' AND ')} ${scope.clause}
     ORDER BY u.name`,
    [currentMonth, ...params, ...scope.params]
  );
  res.json(rows.map((u: any) => ({
    id: u.id,
    employeeId: u.employee_id,
    name: u.name,
    initials: u.initials,
    role: u.role,
    phone: u.phone,
    email: u.email,
    territory: u.territory,
    dailyTarget: u.daily_target,
    isActive: Boolean(u.is_active),
    createdAt: new Date(u.created_at).toISOString(),
    managerId: u.manager_id ?? null,
    incompleteThisMonth: Number(u.incomplete_this_month ?? 0),
  })));
});

// GET /admin/employees/stats — bulk promoter performance stats
router.get('/stats', async (req: Request, res: Response) => {
  const scope = getScopeFilter(req.user);

  const monthStart = getMonthStartIST();
  const currentMonth = getCurrentMonthIST();
  const rows = await query(
    `SELECT
       u.id,
       u.daily_target,
       u.join_date,
       COUNT(CASE WHEN v.visit_date >= ?
                   AND v.status IN ('completed','synced') THEN 1 END) AS mtd_visits,
       COUNT(DISTINCT CASE WHEN v.status IN ('completed','synced') THEN v.salon_id END) AS total_salons,
       MAX(CASE WHEN v.status IN ('completed','synced') THEN v.visit_date END) AS last_active,
       ROUND(AVG(CASE WHEN v.duration_min > 0 AND v.status IN ('completed','synced')
                       AND v.visit_date >= ? THEN v.duration_min END)) AS avg_duration_min,
       (SELECT COUNT(*) FROM visit_assignments va
        WHERE va.user_id = u.id AND DATE_FORMAT(va.assigned_date, '%Y-%m') = ?) AS mtd_assigned
     FROM users u
     LEFT JOIN visits v ON v.user_id = u.id
     WHERE u.role = 'sales_rep' AND u.is_active = 1 ${scope.clause}
     GROUP BY u.id`,
    [monthStart, monthStart, currentMonth, ...scope.params]
  );

  res.json(rows.map((r: any) => {
    const mtdAssigned = Number(r.mtd_assigned) || 0;
    const mtdTarget = mtdAssigned;
    const mtdVisits = Number(r.mtd_visits);
    const lastDate = r.last_active;
    const joinDate = r.join_date;
    return {
      userId: r.id,
      mtdVisits,
      mtdTarget,
      completionRate: mtdAssigned > 0 ? Math.round((mtdVisits / mtdAssigned) * 100) : 0,
      totalSalons: Number(r.total_salons),
      avgDurationMin: Number(r.avg_duration_min) || 0,
      lastActiveDate: lastDate
        ? (lastDate instanceof Date ? lastDate.toISOString().split('T')[0] : lastDate)
        : null,
      joinDate: joinDate
        ? (joinDate instanceof Date ? joinDate.toISOString().split('T')[0] : joinDate)
        : null,
    };
  }));
});

// POST /admin/employees
router.post('/', async (req: Request, res: Response) => {
  const { name, role, phone, email, territory, joinDate, dailyTarget } = req.body;
  let { managerName, managerId } = req.body;
  if (!name) {
    res.status(400).json({ error: 'name is required' }); return;
  }

  // Managers can only create sales_reps assigned to themselves
  if (req.user.role === 'manager') {
    const managerRow = await queryOne(
      'SELECT name, employee_id FROM users WHERE id = ?', [req.user.userId]
    ) as { name: string; employee_id: string } | null;
    managerId   = managerRow?.employee_id ?? req.user.employeeId;
    managerName = managerRow?.name ?? '';
  }

  // Auto-generate employeeId: find highest numeric suffix and increment
  const lastRow = await queryOne(
    "SELECT employee_id FROM users WHERE employee_id REGEXP '^EMP[0-9]+$' ORDER BY CAST(SUBSTRING(employee_id, 4) AS UNSIGNED) DESC LIMIT 1"
  );
  const nextNum = lastRow ? Number((lastRow as any).employee_id.slice(3)) + 1 : 1;
  const employeeId = `EMP${String(nextNum).padStart(3, '0')}`;

  const initials     = name.split(' ').map((w: string) => w[0]).join('').toUpperCase().slice(0, 3);
  // OTP-based login — password not used, store a random unusable hash
  const passwordHash = await bcrypt.hash(uuidv4(), 10);

  const id = uuidv4();
  await execute(
    `INSERT INTO users (id, employee_id, name, initials, password_hash, role, phone, mobile_number, email, territory, manager_name, manager_id, join_date, daily_target)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, employeeId, name, initials, passwordHash, role || 'sales_rep',
     phone || null, phone || null, email || null, territory || null,
     managerName || null, managerId || null, joinDate || null,
     dailyTarget || 5]
  );

  res.status(201).json({ id, employeeId, name, initials, role: role || 'sales_rep' });
});

// PATCH /admin/employees/:id
router.patch('/:id', async (req: Request, res: Response) => {
  // Ownership check for managers
  const target = await queryOne(
    'SELECT manager_id FROM users WHERE id = ?', [req.params.id]
  ) as { manager_id: string | null } | null;
  if (!target) { res.status(404).json({ error: 'Employee not found' }); return; }
  if (!isInManagerScope(req.user, target.manager_id)) {
    res.status(403).json({ error: 'You can only manage employees in your team' }); return;
  }

  const { name, role, phone, email, territory, managerName, managerId, dailyTarget, isActive, password } = req.body;
  const updates: string[] = [];
  const params: any[]     = [];

  if (name         !== undefined) { updates.push('name = ?');          params.push(name); }
  if (role         !== undefined) { updates.push('role = ?');          params.push(role); }
  if (phone        !== undefined) { updates.push('phone = ?', 'mobile_number = ?'); params.push(phone, phone); }
  if (email        !== undefined) { updates.push('email = ?');         params.push(email); }
  if (territory    !== undefined) { updates.push('territory = ?');     params.push(territory); }
  if (managerName  !== undefined) { updates.push('manager_name = ?');  params.push(managerName); }
  if (managerId    !== undefined) { updates.push('manager_id = ?');    params.push(managerId); }
  if (dailyTarget  !== undefined) { updates.push('daily_target = ?');  params.push(dailyTarget); }
  if (isActive     !== undefined) { updates.push('is_active = ?');     params.push(isActive ? 1 : 0); }
  if (password) {
    const hash = await bcrypt.hash(password, 10);
    updates.push('password_hash = ?');
    params.push(hash);
  }

  if (!updates.length) { res.status(400).json({ error: 'Nothing to update' }); return; }
  params.push(req.params.id);
  await execute(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, params);

  auditLog({
    actorId: req.user.userId,
    actorRole: req.user.role,
    action: 'employee.update',
    targetType: 'user',
    targetId: req.params.id,
    details: { fields: updates.map((u) => u.split(' ')[0]) },
    ipAddress: req.ip,
  });

  res.json({ success: true });
});

// DELETE /admin/employees/:id (soft delete)
router.delete('/:id', async (req: Request, res: Response) => {
  const target = await queryOne('SELECT manager_id FROM users WHERE id = ?', [req.params.id]) as { manager_id: string | null } | null;
  if (!target) { res.status(404).json({ error: 'Employee not found' }); return; }
  if (!isInManagerScope(req.user, target.manager_id)) {
    res.status(403).json({ error: 'You can only manage employees in your team' }); return;
  }
  await execute('UPDATE users SET is_active = 0 WHERE id = ?', [req.params.id]);
  res.json({ success: true });
});

// POST /admin/employees/:id/reset-device — clear device binding so promoter can log in on new phone
router.post('/:id/reset-device', async (req: Request, res: Response) => {
  const row = await queryOne('SELECT id, manager_id FROM users WHERE id = ?', [req.params.id]) as { id: string; manager_id: string | null } | null;
  if (!row) { res.status(404).json({ error: 'User not found' }); return; }
  if (!isInManagerScope(req.user, row.manager_id)) {
    res.status(403).json({ error: 'You can only manage employees in your team' }); return;
  }

  await execute(
    'UPDATE users SET current_device_id = NULL, device_registered_at = NULL WHERE id = ?',
    [req.params.id]
  );

  auditLog({
    actorId: req.user.userId,
    actorRole: req.user.role,
    action: 'employee.device_reset',
    targetType: 'user',
    targetId: req.params.id,
    ipAddress: req.ip,
  });

  res.json({ id: req.params.id, deviceReset: true });
});

// GET /admin/employees/:id/stats — promoter performance stats
router.get('/:id/stats', async (req: Request, res: Response) => {
  const { id } = req.params;

  // Fetch user + scope check
  const user = await queryOne<any>(
    'SELECT id, daily_target, join_date, manager_id FROM users WHERE id = ?', [id]
  );
  if (!user) { res.status(404).json({ error: 'Employee not found' }); return; }
  if (!isInManagerScope(req.user, user.manager_id)) {
    res.status(403).json({ error: 'Access denied' }); return;
  }

  const currentMonth = getCurrentMonthIST();
  const todayIST = getTodayIST();
  const weekStartDate = new Date(todayIST + 'T00:00:00+05:30');
  weekStartDate.setDate(weekStartDate.getDate() - 6);
  const weekStart = weekStartDate.toISOString().split('T')[0];

  // Run all queries in parallel
  const [mtdRow, salonsRow, avgRow, lastActiveRow, recentVisits, weeklyRows, todayCompletedRow, todayAssignedRow, mtdAssignedRow, mtdAssignmentSalonsRow] = await Promise.all([
    // MTD completed/synced visits
    queryOne<{ count: number }>(
      `SELECT COUNT(*) AS count FROM visits
       WHERE user_id = ? AND status IN ('completed','synced')
         AND DATE_FORMAT(visit_date, '%Y-%m') = ?`,
      [id, currentMonth]
    ),
    // Total distinct salons
    queryOne<{ count: number }>(
      `SELECT COUNT(DISTINCT salon_id) AS count FROM visits
       WHERE user_id = ? AND status IN ('completed','synced')`,
      [id]
    ),
    // Avg duration this month
    queryOne<{ avg: number | null }>(
      `SELECT ROUND(AVG(duration_min)) AS avg FROM visits
       WHERE user_id = ? AND status IN ('completed','synced') AND duration_min IS NOT NULL
         AND DATE_FORMAT(visit_date, '%Y-%m') = ?`,
      [id, currentMonth]
    ),
    // Last active date
    queryOne<{ last_date: any }>(
      `SELECT MAX(visit_date) AS last_date FROM visits
       WHERE user_id = ? AND status IN ('completed','synced')`,
      [id]
    ),
    // Recent 5 visits
    query<any>(
      `SELECT v.id, s.name AS salon_name, v.visit_date, v.status,
              (SELECT COUNT(*) FROM visit_photos vp WHERE vp.visit_id = v.id) AS photo_count
       FROM visits v
       JOIN salons s ON s.id = v.salon_id
       WHERE v.user_id = ? AND v.status IN ('completed','synced')
       ORDER BY v.visit_date DESC, v.created_at DESC
       LIMIT 5`,
      [id]
    ),
    // Weekly data — last 7 days
    query<any>(
      `SELECT v.visit_date, COUNT(*) AS count
       FROM visits v
       WHERE v.user_id = ? AND v.status IN ('completed','synced')
         AND v.visit_date >= ?
       GROUP BY v.visit_date
       ORDER BY v.visit_date ASC`,
      [id, weekStart]
    ),
    // Today's completed visits
    queryOne<{ count: number }>(
      `SELECT COUNT(*) AS count FROM visits
       WHERE user_id = ? AND status IN ('completed','synced')
         AND visit_date = ?`,
      [id, todayIST]
    ),
    // Today's assignments
    queryOne<{ count: number }>(
      `SELECT COUNT(*) AS count FROM visit_assignments
       WHERE user_id = ? AND assigned_date = ?`,
      [id, todayIST]
    ),
    // MTD assignments (actual target)
    queryOne<{ count: number }>(
      `SELECT COUNT(*) AS count FROM visit_assignments
       WHERE user_id = ? AND DATE_FORMAT(assigned_date, '%Y-%m') = ?`,
      [id, currentMonth]
    ),
    // MTD distinct salons from assignments
    queryOne<{ count: number }>(
      `SELECT COUNT(DISTINCT salon_id) AS count FROM visit_assignments
       WHERE user_id = ? AND DATE_FORMAT(assigned_date, '%Y-%m') = ?`,
      [id, currentMonth]
    ),
  ]);

  const mtdVisits = mtdRow?.count ?? 0;
  const mtdAssigned = mtdAssignedRow?.count ?? 0;
  const mtdTarget = mtdAssigned;
  const todayCompleted = todayCompletedRow?.count ?? 0;
  const todayAssigned = todayAssignedRow?.count ?? 0;
  const completionRate = mtdAssigned > 0 ? Math.round((mtdVisits / mtdAssigned) * 100) : 0;

  // Build weeklyData with all 7 days (fill gaps with 0)
  const weeklyMap = new Map<string, number>();
  for (const r of weeklyRows) {
    const d = r.visit_date instanceof Date ? r.visit_date.toISOString().split('T')[0] : r.visit_date;
    weeklyMap.set(d, Number(r.count));
  }
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const weeklyData: { day: string; date: string; visits: number }[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(todayIST + 'T12:00:00+05:30'); // IST noon to avoid date boundary issues
    d.setDate(d.getDate() - i);
    const dateStr = d.toISOString().split('T')[0];
    weeklyData.push({
      day: dayNames[d.getDay()],
      date: dateStr,
      visits: weeklyMap.get(dateStr) ?? 0,
    });
  }

  const lastDate = lastActiveRow?.last_date;
  const joinDate = user.join_date;

  res.json({
    mtdVisits,
    mtdTarget,
    completionRate,
    todayCompleted,
    todayAssigned,
    totalSalons: mtdAssignmentSalonsRow?.count ?? 0,
    avgDurationMin: avgRow?.avg ?? 0,
    lastActiveDate: lastDate
      ? (lastDate instanceof Date ? lastDate.toISOString().split('T')[0] : lastDate)
      : null,
    joinDate: joinDate
      ? (joinDate instanceof Date ? joinDate.toISOString().split('T')[0] : joinDate)
      : null,
    recentVisits: recentVisits.map((v: any) => ({
      id: v.id,
      salonName: v.salon_name,
      visitDate: v.visit_date instanceof Date ? v.visit_date.toISOString().split('T')[0] : v.visit_date,
      status: v.status,
      photoCount: Number(v.photo_count),
    })),
    weeklyData,
  });
});

export default router;
