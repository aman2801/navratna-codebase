import { Router, Request, Response } from 'express';
import { auth } from '../middleware/auth';
import { queryOne, query, execute } from '../db';
import { v4 as uuidv4 } from 'uuid';
import { getTodayIST, getNowIST, formatTimeIST, getCurrentMonthIST } from '../utils/dateUtils';
import { getConfigStr } from '../utils/configHelper';

const router = Router();
router.use(auth);

// POST /attendance/check-in
router.post('/check-in', async (req: Request, res: Response) => {
  const { gpsCoords } = req.body;
  const uid   = req.user.userId;
  const today = getTodayIST();
  const now   = new Date();

  const nowIST = getNowIST();
  const hours = nowIST.getHours(), mins = nowIST.getMinutes();
  const lateThreshold = await getConfigStr('late_threshold_time', '09:30');
  const [lateHour, lateMin] = lateThreshold.split(':').map(Number);
  const status = (hours > lateHour || (hours === lateHour && mins > lateMin)) ? 'late' : 'present';

  await execute(
    `INSERT INTO attendance (id, user_id, attend_date, status, check_in_at, check_in_gps)
     VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE status = VALUES(status), check_in_at = VALUES(check_in_at), check_in_gps = VALUES(check_in_gps)`,
    [uuidv4(), uid, today, status, now, gpsCoords ?? null]
  );

  res.json({ success: true, checkedInAt: now.toISOString(), status, gpsCoords });
});

// POST /attendance/check-out
router.post('/check-out', async (req: Request, res: Response) => {
  const uid   = req.user.userId;
  const today = getTodayIST();
  const now   = new Date();

  const row = await queryOne<any>(
    'SELECT id, check_in_at FROM attendance WHERE user_id = ? AND attend_date = ?',
    [uid, today]
  );
  if (!row) { res.status(400).json({ error: 'Not checked in today' }); return; }
  if (!row.check_in_at) { res.status(400).json({ error: 'Check-in record missing' }); return; }

  await execute('UPDATE attendance SET check_out_at = ? WHERE id = ?', [now, row.id]);

  const durationMs = now.getTime() - new Date(row.check_in_at).getTime();
  const durationMin = Math.round(durationMs / 60000);

  res.json({ success: true, checkedOutAt: now.toISOString(), durationMin });
});

// GET /attendance/today — returns today's check-in status for restoring UI state
router.get('/today', async (req: Request, res: Response) => {
  const uid   = req.user.userId;
  const today = getTodayIST();

  const row = await queryOne<any>(
    'SELECT check_in_at, check_out_at, check_in_gps FROM attendance WHERE user_id = ? AND attend_date = ?',
    [uid, today]
  );

  if (!row || !row.check_in_at) {
    res.json({ checkedIn: false });
    return;
  }

  res.json({
    checkedIn: !row.check_out_at,
    checkInAt: new Date(row.check_in_at).toISOString(),
    checkOutAt: row.check_out_at ? new Date(row.check_out_at).toISOString() : null,
    gpsCoords: row.check_in_gps ?? null,
  });
});

// GET /attendance?month=YYYY-MM
router.get('/', async (req: Request, res: Response) => {
  const uid   = req.user.userId;
  const month = (req.query.month as string) || getCurrentMonthIST();

  const rows = await query(
    `SELECT attend_date, status, check_in_at, check_out_at
     FROM attendance
     WHERE user_id = ? AND DATE_FORMAT(attend_date, '%Y-%m') = ?
     ORDER BY attend_date ASC`,
    [uid, month]
  );

  const present = rows.filter((r: any) => r.status === 'present').length;
  const absent  = rows.filter((r: any) => r.status === 'absent').length;
  const late    = rows.filter((r: any) => r.status === 'late').length;

  res.json({
    month,
    summary: { present, absent, late },
    records: rows.map((r: any) => ({
      date:     r.attend_date instanceof Date ? r.attend_date.toISOString().split('T')[0] : r.attend_date,
      status:   r.status,
      checkIn:  r.check_in_at  ? formatTimeIST(r.check_in_at)  : null,
      checkOut: r.check_out_at ? formatTimeIST(r.check_out_at) : null,
    })),
  });
});

export default router;
