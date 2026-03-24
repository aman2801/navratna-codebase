import { Router, Request, Response } from 'express';
import { query } from '../../db';
import { getScopeFilter } from '../../middleware/scopeFilter';
import { getConfigInt } from '../../utils/configHelper';
import { getCurrentMonthIST, getTodayIST } from '../../utils/dateUtils';

const router = Router();

// GET /admin/reports/visits?month=YYYY-MM
router.get('/visits', async (req: Request, res: Response) => {
  const month = (req.query.month as string) || getCurrentMonthIST();
  const scope = getScopeFilter(req.user);

  const rows = await query(
    `SELECT u.name AS rep_name, u.employee_id,
            COUNT(v.id) AS total_visits,
            SUM(CASE WHEN v.status IN ('completed','synced') THEN 1 ELSE 0 END) AS completed,
            SUM(CASE WHEN v.status = 'synced' THEN 1 ELSE 0 END) AS synced,
            SUM(CASE WHEN v.status = 'incomplete' THEN 1 ELSE 0 END) AS incomplete
     FROM users u
     LEFT JOIN visits v ON v.user_id = u.id AND DATE_FORMAT(v.visit_date,'%Y-%m') = ?
     WHERE u.is_active = 1 AND u.role = 'sales_rep' ${scope.clause}
     GROUP BY u.id ORDER BY completed DESC`,
    [month, ...scope.params]
  );
  res.json({ month, data: rows });
});

// GET /admin/reports/orders?month=YYYY-MM
router.get('/orders', async (req: Request, res: Response) => {
  const month = (req.query.month as string) || getCurrentMonthIST();
  const scope = getScopeFilter(req.user);

  const rows = await query(
    `SELECT u.name AS rep_name, u.employee_id,
            COUNT(o.id) AS total_orders,
            COALESCE(SUM(o.total), 0) AS total_value
     FROM users u
     LEFT JOIN orders o ON o.user_id = u.id AND DATE_FORMAT(o.created_at,'%Y-%m') = ?
     WHERE u.is_active = 1 AND u.role = 'sales_rep' ${scope.clause}
     GROUP BY u.id ORDER BY total_value DESC`,
    [month, ...scope.params]
  );
  res.json({ month, data: rows });
});

// GET /admin/reports/attendance?month=YYYY-MM[&userId=UUID]
router.get('/attendance', async (req: Request, res: Response) => {
  const month = (req.query.month as string) || getCurrentMonthIST();
  const userId = req.query.userId as string | undefined;
  const scope = getScopeFilter(req.user);

  // Calculate working days (Mon-Sat) in the month up to today
  const [yr, mo] = month.split('-').map(Number);
  const todayIST = getTodayIST();
  const [todayYr, todayMo, todayDay] = todayIST.split('-').map(Number);
  const lastDay = (todayYr === yr && todayMo === mo)
    ? todayDay
    : new Date(yr, mo, 0).getDate();
  let workingDays = 0;
  for (let d = 1; d <= lastDay; d++) {
    const dow = new Date(yr, mo - 1, d).getDay();
    if (dow !== 0) workingDays++; // Mon-Sat (exclude Sunday)
  }

  const rows = await query(
    `SELECT u.name AS rep_name, u.employee_id,
            SUM(CASE WHEN a.status = 'present' THEN 1 ELSE 0 END) AS present,
            SUM(CASE WHEN a.status = 'late' THEN 1 ELSE 0 END) AS late,
            COUNT(a.id) AS totalRecords
     FROM users u
     LEFT JOIN attendance a ON a.user_id = u.id AND DATE_FORMAT(a.attend_date,'%Y-%m') = ?
     WHERE u.is_active = 1 AND u.role = 'sales_rep' ${scope.clause}
     GROUP BY u.id ORDER BY u.name`,
    [month, ...scope.params]
  );

  // Calculate absent as working days minus days with attendance records
  const rowsWithAbsent = (rows as any[]).map((r: any) => ({
    ...r,
    absent: Math.max(0, workingDays - Number(r.totalRecords || 0)),
    workingDays,
  }));

  // If a specific userId or employeeId is requested, return per-day records
  const employeeId = req.query.employeeId as string | undefined;
  if (userId || employeeId) {
    const userFilter = userId
      ? 'a.user_id = ?'
      : 'a.user_id = (SELECT id FROM users WHERE employee_id = ? LIMIT 1)';
    const userParam = userId || employeeId!;
    const records = await query(
      `SELECT DATE_FORMAT(a.attend_date, '%Y-%m-%d') AS date,
              a.status,
              TIME_FORMAT(a.check_in_at, '%h:%i %p') AS check_in,
              TIME_FORMAT(a.check_out_at, '%h:%i %p') AS check_out
       FROM attendance a
       WHERE ${userFilter} AND DATE_FORMAT(a.attend_date, '%Y-%m') = ?
       ORDER BY a.attend_date ASC`,
      [userParam, month]
    ) as any[];
    res.json({ month, data: rowsWithAbsent, records, workingDays });
    return;
  }

  // "All" mode — return bulk daily records for the month across all promoters
  const dailyRecords = await query(
    `SELECT DATE_FORMAT(a.attend_date, '%Y-%m-%d') AS date,
            a.status,
            TIME_FORMAT(a.check_in_at, '%h:%i %p') AS check_in,
            TIME_FORMAT(a.check_out_at, '%h:%i %p') AS check_out,
            TIMESTAMPDIFF(MINUTE, a.check_in_at, a.check_out_at) AS duration_min,
            u.name AS user_name, u.employee_id
     FROM attendance a
     JOIN users u ON u.id = a.user_id
     WHERE DATE_FORMAT(a.attend_date, '%Y-%m') = ?
       AND u.is_active = 1 AND u.role = 'sales_rep' ${scope.clause}
     ORDER BY a.attend_date DESC
     LIMIT 500`,
    [month, ...scope.params]
  ) as any[];

  const mappedDaily = dailyRecords.map((r: any) => ({
    userName: r.user_name,
    employeeId: r.employee_id,
    date: r.date,
    status: r.status,
    checkIn: r.check_in ?? null,
    checkOut: r.check_out ?? null,
    hours: r.duration_min ? +(r.duration_min / 60).toFixed(2) : null,
  }));

  // Today's summary for stat tiles
  const totalActiveResult = await query(
    `SELECT COUNT(*) AS count FROM users u WHERE u.is_active = 1 AND u.role = 'sales_rep' ${scope.clause}`,
    scope.params
  ) as any[];
  const totalActivePromoters = Number(totalActiveResult[0]?.count ?? 0);

  const todayAttendance = await query(
    `SELECT
       SUM(CASE WHEN a.status = 'present' THEN 1 ELSE 0 END) AS present,
       SUM(CASE WHEN a.status = 'late' THEN 1 ELSE 0 END) AS late,
       ROUND(AVG(TIMESTAMPDIFF(MINUTE, a.check_in_at, COALESCE(a.check_out_at, NOW()))/60.0), 1) AS avg_hours
     FROM attendance a
     JOIN users u ON u.id = a.user_id
     WHERE a.attend_date = ? AND u.is_active = 1 AND u.role = 'sales_rep' ${scope.clause}`,
    [todayIST, ...scope.params]
  ) as any[];

  const todayPresent = Number(todayAttendance[0]?.present ?? 0);
  const todayLate = Number(todayAttendance[0]?.late ?? 0);
  const todayAbsent = Math.max(0, totalActivePromoters - todayPresent - todayLate);
  const todayAvgHours = todayAttendance[0]?.avg_hours ? Number(todayAttendance[0].avg_hours) : 0;

  res.json({
    month,
    data: rowsWithAbsent,
    dailyRecords: mappedDaily,
    workingDays,
    todaySummary: {
      date: todayIST,
      totalPromoters: totalActivePromoters,
      present: todayPresent,
      late: todayLate,
      absent: todayAbsent,
      avgHours: todayAvgHours,
    },
  });
});

// GET /admin/reports/gps-compliance?days=7
router.get('/gps-compliance', async (req: Request, res: Response) => {
  const days = Math.min(Number(req.query.days) || 7, 90);
  const scope = getScopeFilter(req.user);

  // scope.clause uses `u` alias; join users when scoped
  const scopeJoin = scope.clause ? 'JOIN users u ON u.id = v.user_id' : '';

  const gpsThreshold = await getConfigInt('gps_accuracy_threshold_m', 30);

  const gpsStartDate = new Date(getTodayIST() + 'T00:00:00+05:30');
  gpsStartDate.setDate(gpsStartDate.getDate() - days);
  const gpsStart = gpsStartDate.toISOString().split('T')[0];

  const [totals, summary] = await Promise.all([
    query(
      `SELECT
         COUNT(*) AS total_photos,
         SUM(CASE WHEN vp.geo_tagged = 1 THEN 1 ELSE 0 END) AS geo_tagged,
         SUM(CASE WHEN vp.gps_accuracy IS NOT NULL AND vp.gps_accuracy <= ? THEN 1 ELSE 0 END) AS accurate,
         ROUND(AVG(vp.gps_accuracy), 1) AS avg_accuracy,
         MIN(vp.gps_accuracy) AS min_accuracy,
         MAX(vp.gps_accuracy) AS max_accuracy
       FROM visit_photos vp
       JOIN visits v ON v.id = vp.visit_id ${scopeJoin}
       WHERE v.visit_date >= ? ${scope.clause}`,
      [gpsThreshold, gpsStart, ...scope.params]
    ),
    query(
      `SELECT
         COUNT(DISTINCT v.id) AS total_visits,
         SUM(CASE WHEN v.gps_coords IS NOT NULL THEN 1 ELSE 0 END) AS visits_with_gps,
         SUM(CASE WHEN v.fraud_score > 0 THEN 1 ELSE 0 END) AS flagged_visits
       FROM visits v ${scopeJoin}
       WHERE v.visit_date >= ? ${scope.clause}`,
      [gpsStart, ...scope.params]
    ),
  ]);

  const t = (totals as any[])[0] ?? {};
  const s = (summary as any[])[0] ?? {};

  const totalPhotos    = Number(t.total_photos ?? 0);
  const geoTagged      = Number(t.geo_tagged ?? 0);
  const accurate       = Number(t.accurate ?? 0);
  const totalVisits    = Number(s.total_visits ?? 0);
  const visitsWithGps  = Number(s.visits_with_gps ?? 0);
  const flaggedVisits  = Number(s.flagged_visits ?? 0);

  res.json({
    period: `Last ${days} days`,
    photos: {
      total: totalPhotos,
      geoTagged,
      geoTaggedPct: totalPhotos > 0 ? Math.round((geoTagged / totalPhotos) * 100) : 0,
      accurate,
      accuratePct: totalPhotos > 0 ? Math.round((accurate / totalPhotos) * 100) : 0,
      avgAccuracyM: t.avg_accuracy ? Number(t.avg_accuracy) : null,
      minAccuracyM: t.min_accuracy ? Number(t.min_accuracy) : null,
      maxAccuracyM: t.max_accuracy ? Number(t.max_accuracy) : null,
    },
    visits: {
      total: totalVisits,
      withGps: visitsWithGps,
      withGpsPct: totalVisits > 0 ? Math.round((visitsWithGps / totalVisits) * 100) : 0,
      flagged: flaggedVisits,
      flaggedPct: totalVisits > 0 ? Math.round((flaggedVisits / totalVisits) * 100) : 0,
    },
  });
});

export default router;
