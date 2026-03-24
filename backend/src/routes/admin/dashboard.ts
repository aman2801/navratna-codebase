import { Router, Request, Response } from 'express';
import { query, queryOne, execute } from '../../db';
import { v4 as uuidv4 } from 'uuid';
import { auditLog } from '../../audit';
import { getScopeFilter, isInManagerScope } from '../../middleware/scopeFilter';
import { getTodayIST, formatTimeIST } from '../../utils/dateUtils';

const router = Router();

// GET /admin/dashboard/summary
router.get('/summary', async (req: Request, res: Response) => {
  const today = getTodayIST();
  const scope = getScopeFilter(req.user);

  // Scope clause uses `u` alias; for unscoped queries we still need to join users for consistency
  const scopeJoin = scope.clause ? `JOIN users u ON u.id = v.user_id` : '';
  const scopeJoinAttend = scope.clause ? `JOIN users u ON u.id = a.user_id` : '';
  const scopeJoinPhoto = scope.clause ? `JOIN users u ON u.id = v2.user_id` : '';

  const [totalVisits, activePromoters, activePromotersList, photosToday, gpsAccuracy, weeklyTrend, attendanceBreakdown, totalActiveUsers] = await Promise.all([
    queryOne<{ count: number }>(
      `SELECT COUNT(*) AS count FROM visits v ${scopeJoin}
       WHERE v.visit_date = ? AND v.status IN ('completed','synced') ${scope.clause}`,
      [today, ...scope.params]
    ),
    queryOne<{ count: number }>(
      `SELECT COUNT(DISTINCT a.user_id) AS count FROM attendance a ${scopeJoinAttend}
       WHERE a.attend_date = ? AND a.check_out_at IS NULL ${scope.clause}`,
      [today, ...scope.params]
    ),
    query<{ id: string; name: string; employeeId: string; checkInTime: string }>(
      `SELECT u2.id, u2.name, u2.employee_id AS employeeId,
              DATE_FORMAT(a2.check_in_at, '%h:%i %p') AS checkInTime
       FROM attendance a2
       JOIN users u2 ON u2.id = a2.user_id
       WHERE a2.attend_date = ? AND a2.check_out_at IS NULL ${scope.clause ? scope.clause.replace(/\bu\./g, 'u2.') : ''}
       ORDER BY a2.check_in_at ASC`,
      [today, ...scope.params]
    ),
    queryOne<{ count: number }>(
      `SELECT COUNT(*) AS count FROM visit_photos vp
       JOIN visits v ON v.id = vp.visit_id ${scopeJoin}
       WHERE v.visit_date = ? ${scope.clause}`,
      [today, ...scope.params]
    ),
    queryOne<{ avg: number }>(
      `SELECT ROUND(AVG(vp.gps_accuracy), 1) AS avg FROM visit_photos vp
       JOIN visits v2 ON v2.id = vp.visit_id ${scopeJoinPhoto}
       WHERE vp.gps_accuracy IS NOT NULL AND vp.taken_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)
       ${scope.clause}`,
      scope.params
    ),
    (() => {
      const wsd = new Date(today + 'T00:00:00+05:30');
      wsd.setDate(wsd.getDate() - 6);
      const ws = wsd.toISOString().split('T')[0];
      return query<{ day: string; count: number }>(
        `SELECT DATE_FORMAT(v.visit_date,'%a') AS day, COUNT(*) AS count
         FROM visits v ${scopeJoin}
         WHERE v.visit_date >= ?
           AND v.status IN ('completed','synced') ${scope.clause}
         GROUP BY v.visit_date ORDER BY v.visit_date ASC`,
        [ws, ...scope.params]
      );
    })(),
    // Attendance breakdown: present vs late for today
    queryOne<{ presentCount: number; lateCount: number }>(
      `SELECT
         SUM(CASE WHEN a.status = 'present' THEN 1 ELSE 0 END) AS presentCount,
         SUM(CASE WHEN a.status = 'late' THEN 1 ELSE 0 END) AS lateCount
       FROM attendance a ${scopeJoinAttend}
       WHERE a.attend_date = ? ${scope.clause}`,
      [today, ...scope.params]
    ),
    // Total active sales_rep users (to calculate absent)
    queryOne<{ count: number }>(
      `SELECT COUNT(*) AS count FROM users u
       WHERE u.role = 'sales_rep' AND u.is_active = 1 ${scope.clause}`,
      scope.params
    ),
  ]);

  const presentCount = attendanceBreakdown?.presentCount ?? 0;
  const lateCount = attendanceBreakdown?.lateCount ?? 0;
  const totalActive = totalActiveUsers?.count ?? 0;
  const absentCount = Math.max(0, totalActive - presentCount - lateCount);

  res.json({
    today,
    totalVisitsToday: totalVisits?.count ?? 0,
    activePromoters: activePromoters?.count ?? 0,
    activePromotersList: activePromotersList ?? [],
    photosToday: photosToday?.count ?? 0,
    avgGpsAccuracy: gpsAccuracy?.avg ?? null,
    weeklyTrend,
    attendance: {
      present: presentCount,
      late: lateCount,
      absent: absentCount,
      total: totalActive,
    },
  });
});

// GET /admin/visits/:id — full visit detail with photos
router.get('/visits/:id', async (req: Request, res: Response) => {
  const { id } = req.params;

  const row = await queryOne(
    `SELECT v.id, v.salon_id, v.status, v.visit_date, v.start_time, v.end_time, v.duration_min,
            v.gps_coords, v.gps_accuracy, v.notes, v.synced_at, v.fraud_score, v.validation_flags,
            s.name AS salon_name, s.address,
            u.name AS promoter_name, u.employee_id, u.manager_id
     FROM visits v
     JOIN salons s ON s.id = v.salon_id
     JOIN users u ON u.id = v.user_id
     WHERE v.id = ?`,
    [id]
  ) as any;

  if (!row) { res.status(404).json({ error: 'Visit not found' }); return; }
  if (!isInManagerScope(req.user, row.manager_id)) {
    res.status(403).json({ error: 'Access denied' }); return;
  }

  const photos = await query(
    `SELECT id, file_path, photo_type, gps_coords, geo_tagged, taken_at, gps_accuracy,
            is_duplicate, duplicate_of, validation_flags
     FROM visit_photos WHERE visit_id = ? ORDER BY taken_at ASC`,
    [id]
  );

  const BASE = process.env.BASE_URL || '';
  const v: any = row;

  res.json({
    id: v.id,
    salonId: v.salon_id,
    salonName: v.salon_name,
    address: v.address,
    promoterName: v.promoter_name,
    employeeId: v.employee_id,
    status: v.status,
    date: v.visit_date instanceof Date ? v.visit_date.toISOString().split('T')[0] : v.visit_date,
    startTime: v.start_time ? formatTimeIST(v.start_time) : null,
    endTime:   v.end_time   ? formatTimeIST(v.end_time)  : null,
    durationMin: v.duration_min,
    gpsCoords: v.gps_coords,
    gpsAccuracy: v.gps_accuracy ? Number(v.gps_accuracy) : null,
    notes: v.notes,
    syncedAt: v.synced_at ? new Date(v.synced_at).toISOString() : null,
    fraudScore: Number(v.fraud_score ?? 0),
    validationFlags: v.validation_flags
      ? (typeof v.validation_flags === 'string' ? JSON.parse(v.validation_flags) : v.validation_flags)
      : [],
    photos: photos.map((p: any) => ({
      id: p.id,
      uri: p.file_path ? `${BASE}/${p.file_path}` : null,
      type: p.photo_type,
      gpsCoords: p.gps_coords,
      geoTagged: Boolean(p.geo_tagged),
      takenAt: new Date(p.taken_at).toISOString(),
      gpsAccuracy: p.gps_accuracy ? Number(p.gps_accuracy) : null,
      isDuplicate: Boolean(p.is_duplicate),
      duplicateOf: p.duplicate_of ?? null,
      validationFlags: p.validation_flags
        ? (typeof p.validation_flags === 'string' ? JSON.parse(p.validation_flags) : p.validation_flags)
        : [],
    })),
  });
});

// GET /admin/visits?date=YYYY-MM-DD&from=YYYY-MM-DD&to=YYYY-MM-DD&status=&promoterId=&limit=&offset=
router.get('/visits', async (req: Request, res: Response) => {
  const { date, from, to, status, promoterId } = req.query as Record<string, string>;
  const limit = Math.min(Number(req.query.limit) || 50, 200);
  const offset = Number(req.query.offset) || 0;
  const scope = getScopeFilter(req.user);

  const conditions: string[] = [];
  const params: any[] = [];

  if (from && to) {
    conditions.push('v.visit_date BETWEEN ? AND ?');
    params.push(from, to);
  } else if (date) {
    conditions.push('v.visit_date = ?');
    params.push(date);
  }
  if (status) { conditions.push('v.status = ?'); params.push(status); }
  if (promoterId) { conditions.push('v.user_id = ?'); params.push(promoterId); }

  const flagged = req.query.flagged === 'true';
  if (flagged) { conditions.push('v.fraud_score > 0'); }

  // scope.clause uses `u` alias (already joined as users u below)
  const where = [...conditions.map(c => c), ...(scope.clause ? [scope.clause.replace(/^AND /, '')] : [])];
  const whereClause = where.length ? 'WHERE ' + where.join(' AND ') : '';

  const rows = await query(
    `SELECT v.id, v.salon_id, v.status, v.visit_date, v.start_time, v.end_time, v.duration_min,
            v.gps_coords, v.gps_accuracy, v.notes, v.fraud_score, v.validation_flags,
            s.name AS salon_name, s.address,
            u.name AS promoter_name, u.employee_id,
            COUNT(vp.id) AS photo_count
     FROM visits v
     JOIN salons s ON s.id = v.salon_id
     JOIN users u ON u.id = v.user_id
     LEFT JOIN visit_photos vp ON vp.visit_id = v.id
     ${whereClause}
     GROUP BY v.id
     ORDER BY v.visit_date DESC, v.created_at DESC
     LIMIT ${Number(limit)} OFFSET ${Number(offset)}`,
    [...params, ...scope.params]
  );

  res.json(rows.map((v: any) => ({
    id: v.id,
    salonId: v.salon_id,
    status: v.status,
    date: v.visit_date instanceof Date ? v.visit_date.toISOString().split('T')[0] : v.visit_date,
    startTime: v.start_time ? formatTimeIST(v.start_time) : null,
    endTime: v.end_time ? formatTimeIST(v.end_time) : null,
    durationMin: v.duration_min,
    gpsCoords: v.gps_coords,
    gpsAccuracy: v.gps_accuracy ? Number(v.gps_accuracy) : null,
    notes: v.notes,
    salonName: v.salon_name,
    address: v.address,
    promoterName: v.promoter_name,
    employeeId: v.employee_id,
    photoCount: Number(v.photo_count),
    fraudScore: Number(v.fraud_score ?? 0),
    validationFlags: v.validation_flags
      ? (typeof v.validation_flags === 'string' ? JSON.parse(v.validation_flags) : v.validation_flags)
      : [],
  })));
});

// PATCH /admin/visits/:id — update status (and optional notes)
router.patch('/visits/:id', async (req: Request, res: Response) => {
  const { id } = req.params;
  const { status, notes } = req.body;

  const VALID_STATUSES = ['pending', 'assigned', 'in_progress', 'completed', 'synced', 'failed', 'incomplete'];
  if (status && !VALID_STATUSES.includes(status)) {
    res.status(400).json({ error: `Invalid status. Must be one of: ${VALID_STATUSES.join(', ')}` });
    return;
  }

  const row = await queryOne(
    'SELECT v.id, u.manager_id FROM visits v JOIN users u ON u.id = v.user_id WHERE v.id = ?',
    [id]
  ) as any;
  if (!row) { res.status(404).json({ error: 'Visit not found' }); return; }
  if (!isInManagerScope(req.user, row.manager_id)) {
    res.status(403).json({ error: 'Access denied' }); return;
  }

  const fields: string[] = [];
  const vals: any[] = [];
  if (status !== undefined) {
    fields.push('status = ?'); vals.push(status);
    if (['completed', 'synced'].includes(status)) {
      fields.push('synced_at = NOW()');
    }
  }
  if (notes !== undefined) { fields.push('notes = ?'); vals.push(notes); }
  fields.push('updated_at = NOW()');

  await execute(`UPDATE visits SET ${fields.join(', ')} WHERE id = ?`, [...vals, id]);

  auditLog({
    actorId: req.user.userId,
    actorRole: req.user.role,
    action: 'visit.status_update',
    targetType: 'visit',
    targetId: id,
    details: { status, notes },
    ipAddress: req.ip,
  });

  res.json({ id, updated: true });
});

// POST /admin/visits — create a visit on behalf of a promoter
router.post('/visits', async (req: Request, res: Response) => {
  const { userId, salonId, date, status, notes } = req.body;
  if (!userId || !salonId) {
    res.status(400).json({ error: 'userId and salonId are required' });
    return;
  }

  // Managers can only create visits for their own team members
  if (req.user.role === 'manager') {
    const target = await queryOne('SELECT manager_id FROM users WHERE id = ?', [userId]) as any;
    if (!target || !isInManagerScope(req.user, target.manager_id)) {
      res.status(403).json({ error: 'You can only create visits for your team members' }); return;
    }
  }

  const visitId   = uuidv4();
  const visitDate = date || getTodayIST();
  const visitStatus = status || 'completed';
  const syncedAt  = ['completed', 'synced'].includes(visitStatus) ? new Date() : null;

  await execute(
    `INSERT INTO visits (id, salon_id, user_id, status, visit_date, notes, synced_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [visitId, salonId, userId, visitStatus, visitDate, notes || null, syncedAt]
  );

  const saved = await queryOne(
    `SELECT v.id, v.status, v.visit_date, v.start_time, v.end_time, v.duration_min,
            v.gps_coords, v.gps_accuracy, v.notes,
            s.name AS salon_name, s.address,
            u.name AS promoter_name, u.employee_id,
            0 AS photo_count
     FROM visits v
     JOIN salons s ON s.id = v.salon_id
     JOIN users u ON u.id = v.user_id
     WHERE v.id = ?`,
    [visitId]
  );

  if (!saved) { res.status(500).json({ error: 'Failed to retrieve saved visit' }); return; }
  const v: any = saved;
  res.status(201).json({
    id: v.id,
    status: v.status,
    date: v.visit_date instanceof Date ? v.visit_date.toISOString().split('T')[0] : v.visit_date,
    startTime: null,
    endTime: null,
    durationMin: null,
    gpsCoords: null,
    gpsAccuracy: null,
    notes: v.notes,
    salonName: v.salon_name,
    address: v.address,
    promoterName: v.promoter_name,
    employeeId: v.employee_id,
    photoCount: 0,
  });
});

export default router;
