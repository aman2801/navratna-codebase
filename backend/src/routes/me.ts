import { Router, Request, Response } from 'express';
import { auth } from '../middleware/auth';
import { uploadAvatar } from '../middleware/upload';
import { queryOne, query, execute } from '../db';
import path from 'path';
import { getTodayIST } from '../utils/dateUtils';

const router = Router();
router.use(auth);

// GET /me/profile
router.get('/profile', async (req: Request, res: Response) => {
  const user = await queryOne(
    `SELECT id, employee_id, name, initials, role, phone, email, territory,
            manager_name, manager_id, join_date, avatar_path, daily_target
     FROM users WHERE id = ?`,
    [req.user.userId]
  );
  if (!user) { res.status(404).json({ error: 'User not found' }); return; }

  const BASE = process.env.BASE_URL || '';
  res.json({
    id:             user.id,
    employeeId:     user.employee_id,
    name:           user.name,
    initials:       user.initials,
    role:           user.role,
    phone:          user.phone,
    email:          user.email,
    territory:      user.territory,
    managerName:    user.manager_name,
    managerId:      user.manager_id,
    joinDate:       user.join_date,
    avatarUrl:      user.avatar_path ? `${BASE}/${user.avatar_path}` : null,
    dailyTarget:    user.daily_target,
  });
});

// GET /me/stats
router.get('/stats', async (req: Request, res: Response) => {
  const uid = req.user.userId;
  const [totalVisits] = await query<{ c: number }>(
    "SELECT COUNT(*) AS c FROM visits WHERE user_id = ? AND status IN ('completed','synced')", [uid]
  );
  const [totalSalons] = await query<{ c: number }>(
    'SELECT COUNT(DISTINCT salon_id) AS c FROM visits WHERE user_id = ?', [uid]
  );
  const [synced] = await query<{ c: number }>(
    "SELECT COUNT(*) AS c FROM visits WHERE user_id = ? AND status = 'synced'", [uid]
  );
  const [completed] = await query<{ c: number }>(
    "SELECT COUNT(*) AS c FROM visits WHERE user_id = ? AND status IN ('completed','synced')", [uid]
  );
  const syncRate = completed.c > 0 ? Math.round((synced.c / completed.c) * 100) : 100;

  res.json({ totalVisits: totalVisits.c, totalSalons: totalSalons.c, syncRate: `${syncRate}%` });
});

// GET /me/daily-plan
router.get('/daily-plan', async (req: Request, res: Response) => {
  const uid   = req.user.userId;
  const today = getTodayIST();

  const assigned = await query(
    `SELECT va.id, s.id AS salon_id, s.name AS salon_name, s.address, va.visit_id,
            COALESCE(v.status, 'assigned') AS status
     FROM visit_assignments va
     JOIN salons s ON s.id = va.salon_id
     LEFT JOIN visits v ON v.id = va.visit_id
     WHERE va.user_id = ? AND va.assigned_date = ?`,
    [uid, today]
  );

  const target = assigned.length;
  const done   = assigned.filter((a: any) => ['completed','synced'].includes(a.status)).length;

  res.json({
    progress: { date: today, target, done, left: target - done },
    // Includes: assigned, in_progress, incomplete (not completed/synced)
    pendingSalons: assigned
      .filter((a: any) => !['completed','synced'].includes(a.status))
      .map((a: any) => ({
        salonId:   a.salon_id,
        salonName: a.salon_name,
        address:   a.address,
        status:    a.status,
        visitId:   a.visit_id ?? null,
      })),
  });
});

// PATCH /me/settings
router.patch('/settings', async (req: Request, res: Response) => {
  const { phone, language } = req.body;
  if (phone !== undefined) {
    await execute('UPDATE users SET phone = ? WHERE id = ?', [phone, req.user.userId]);
  }
  if (language) {
    await execute(
      `INSERT INTO user_settings (user_id, setting_key, setting_value)
       VALUES (?, 'language', ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
      [req.user.userId, language]
    );
  }
  res.json({ success: true });
});

// POST /me/push-token
router.post('/push-token', async (req: Request, res: Response) => {
  const { token } = req.body;
  if (!token || typeof token !== 'string') {
    res.status(400).json({ error: 'token is required' });
    return;
  }
  await execute('UPDATE users SET push_token = ? WHERE id = ?', [token, req.user.userId]);
  res.json({ success: true });
});

// GET /me/notifications
router.get('/notifications', async (req: Request, res: Response) => {
  const rows = await query(
    `SELECT id, type, title, body, is_read, created_at
     FROM notifications WHERE user_id = ?
     ORDER BY created_at DESC LIMIT 50`,
    [req.user.userId]
  );
  res.json(rows.map((r: any) => ({
    id:        r.id,
    type:      r.type,
    title:     r.title,
    body:      r.body,
    read:      r.is_read === 1,
    createdAt: r.created_at,
  })));
});

// PATCH /me/notifications/:id/read
router.patch('/notifications/:id/read', async (req: Request, res: Response) => {
  await execute(
    'UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?',
    [req.params.id, req.user.userId]
  );
  res.json({ success: true });
});

// PATCH /me/notifications/read-all
router.patch('/notifications/read-all', async (req: Request, res: Response) => {
  await execute(
    'UPDATE notifications SET is_read = 1 WHERE user_id = ?',
    [req.user.userId]
  );
  res.json({ success: true });
});

// PATCH /me/avatar
router.patch('/avatar', (req: Request, res: Response) => {
  uploadAvatar(req, res, async (err) => {
    if (err) { res.status(400).json({ error: err.message }); return; }
    if (!req.file) { res.status(400).json({ error: 'No file uploaded' }); return; }

    const relativePath = path.join('uploads', 'avatars', req.file.filename).replace(/\\/g, '/');
    await execute('UPDATE users SET avatar_path = ? WHERE id = ?', [relativePath, req.user.userId]);

    const BASE = process.env.BASE_URL || '';
    res.json({ avatarUrl: `${BASE}/${relativePath}` });
  });
});

export default router;
