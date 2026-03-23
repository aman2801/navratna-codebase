import { Router, Request, Response } from 'express';
import { query } from '../../db';
import { format as csvFormat } from 'fast-csv';
import ExcelJS from 'exceljs';
import { getScopeFilter } from '../../middleware/scopeFilter';

const router = Router();

const MAX_EXPORT = 10_000;

interface VisitRow {
  id: string;
  visit_date: Date | string;
  status: string;
  salon_name: string;
  address: string;
  promoter_name: string;
  employee_id: string;
  start_time: Date | null;
  end_time: Date | null;
  duration_min: number | null;
  gps_coords: string | null;
  gps_accuracy: string | null;
  fraud_score: number;
  photo_count: number;
  notes: string | null;
}

async function fetchVisitRows(req: Request): Promise<VisitRow[]> {
  const { from, to, status, promoterId } = req.query as Record<string, string>;
  const scope = getScopeFilter(req.user);

  const conditions: string[] = [];
  const params: unknown[] = [];

  if (from)       { conditions.push('v.visit_date >= ?'); params.push(from); }
  if (to)         { conditions.push('v.visit_date <= ?'); params.push(to); }
  if (status)     { conditions.push('v.status = ?');      params.push(status); }
  if (promoterId) { conditions.push('v.user_id = ?');     params.push(promoterId); }

  // scope.clause uses `u` alias; users already joined below
  if (scope.clause) {
    conditions.push(scope.clause.replace(/^AND /, ''));
    params.push(...scope.params);
  }

  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';
  const limit = Math.min(
    parseInt(req.query.limit as string) || MAX_EXPORT,
    MAX_EXPORT,
  );

  return query(
    `SELECT v.id, v.visit_date, v.status, v.start_time, v.end_time, v.duration_min,
            v.gps_coords, v.gps_accuracy, v.notes, v.fraud_score,
            s.name AS salon_name, s.address,
            u.name AS promoter_name, u.employee_id,
            COUNT(vp.id) AS photo_count
     FROM visits v
     JOIN salons s ON s.id = v.salon_id
     JOIN users u ON u.id = v.user_id
     LEFT JOIN visit_photos vp ON vp.visit_id = v.id
     ${where}
     GROUP BY v.id
     ORDER BY v.visit_date DESC, v.created_at DESC
     LIMIT ${Number(limit)}`,
    [...params]
  ) as Promise<VisitRow[]>;
}

function formatDate(d: Date | string | null): string {
  if (!d) return '';
  return d instanceof Date ? d.toISOString().split('T')[0] : String(d);
}

function formatTime(d: Date | null): string {
  if (!d) return '';
  return new Date(d).toLocaleTimeString('en-US', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

const HEADERS = [
  'Visit ID', 'Date', 'Status', 'Salon', 'Address', 'Promoter',
  'Employee ID', 'Start', 'End', 'Duration (min)',
  'GPS Coords', 'GPS Accuracy (m)', 'Fraud Score', 'Photos', 'Notes',
];

function rowToArray(v: VisitRow): (string | number)[] {
  return [
    v.id,
    formatDate(v.visit_date),
    v.status,
    v.salon_name,
    v.address,
    v.promoter_name,
    v.employee_id,
    formatTime(v.start_time as Date | null),
    formatTime(v.end_time as Date | null),
    v.duration_min ?? '',
    v.gps_coords ?? '',
    v.gps_accuracy ?? '',
    v.fraud_score ?? 0,
    Number(v.photo_count),
    v.notes ?? '',
  ];
}

// GET /admin/export/visits.csv
router.get('/visits.csv', async (req: Request, res: Response) => {
  const rows = await fetchVisitRows(req);

  if (rows.length >= MAX_EXPORT) {
    res.setHeader('X-Export-Truncated', 'true');
    res.setHeader('X-Export-Max', String(MAX_EXPORT));
  }

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="navratna-visits.csv"');

  const csvStream = csvFormat({ headers: HEADERS });
  csvStream.pipe(res);
  for (const v of rows) {
    csvStream.write(rowToArray(v));
  }
  csvStream.end();
});

// GET /admin/export/visits.xlsx
router.get('/visits.xlsx', async (req: Request, res: Response) => {
  const rows = await fetchVisitRows(req);

  if (rows.length >= MAX_EXPORT) {
    res.setHeader('X-Export-Truncated', 'true');
    res.setHeader('X-Export-Max', String(MAX_EXPORT));
  }

  const wb = new ExcelJS.Workbook();
  wb.creator = 'Navratna Admin';
  const ws = wb.addWorksheet('Visits');

  // Header row with styling
  ws.addRow(HEADERS);
  ws.getRow(1).font = { bold: true };
  ws.getRow(1).fill = {
    type: 'pattern', pattern: 'solid',
    fgColor: { argb: 'FFE91E63' },
  };
  ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };

  for (const v of rows) {
    ws.addRow(rowToArray(v));
  }

  // Auto-width columns
  ws.columns.forEach((col) => {
    let maxLen = 10;
    col.eachCell?.({ includeEmpty: false }, (cell) => {
      const len = String(cell.value ?? '').length;
      if (len > maxLen) maxLen = len;
    });
    col.width = Math.min(maxLen + 2, 50);
  });

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="navratna-visits.xlsx"');
  await wb.xlsx.write(res);
  res.end();
});

export default router;
