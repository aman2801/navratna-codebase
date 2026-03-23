import { Router, Request, Response } from 'express';
import { auth } from '../middleware/auth';
import { uploadVisitPhoto } from '../middleware/upload';
import { query, queryOne, execute } from '../db';
import { v4 as uuidv4 } from 'uuid';
import fs from 'fs';
import path from 'path';
import imghash from 'imghash';
import sharp from 'sharp';
import { checkRequiredPhotos, runFraudDetection } from '../services/fraudDetection';
import { getTodayIST, formatTimeIST } from '../utils/dateUtils';

// Compute Hamming distance between two hex-encoded perceptual hashes
function hammingDistance(a: string, b: string): number {
  if (a.length !== b.length) return Infinity;
  let dist = 0;
  for (let i = 0; i < a.length; i++) {
    const xor = parseInt(a[i], 16) ^ parseInt(b[i], 16);
    dist += (xor >>> 0).toString(2).split('').filter(c => c === '1').length;
  }
  return dist;
}

// Backward-compat mapping: old photo type names → new SOW names
const PHOTO_TYPE_MAP: Record<string, string> = {
  exterior:  'storefront',
  interior:  'inside_salon',
  inventory: 'activity',
};
const ALLOWED_PHOTO_TYPES = ['storefront', 'inside_salon', 'activity', 'additional'];

const router = Router();
router.use(auth);

function mapVisit(v: any, photos: any[] = []) {
  const BASE = process.env.BASE_URL || '';
  return {
    id:          v.id,
    salonId:     v.salon_id,
    salonName:   v.salon_name,
    address:     v.address,
    status:      v.status,
    date:        v.visit_date instanceof Date ? v.visit_date.toISOString().split('T')[0] : v.visit_date,
    startTime:   v.start_time ? formatTimeIST(v.start_time) : undefined,
    endTime:     v.end_time   ? formatTimeIST(v.end_time)  : undefined,
    duration:    v.duration_min ? `${v.duration_min} min` : undefined,
    gpsCoords:   v.gps_coords,
    gpsAccuracy: v.gps_accuracy ? Number(v.gps_accuracy) : undefined,
    notes:       v.notes,
    orderId:     v.order_id,
    syncedAt:    v.synced_at ? new Date(v.synced_at).toISOString() : undefined,
    photos:      photos.map((p: any) => ({
      id:        p.id,
      uri:       `${BASE}/${p.file_path}`,
      type:      p.photo_type,
      gpsCoords: p.gps_coords,
      timestamp: new Date(p.taken_at).toISOString(),
      geoTagged: Boolean(p.geo_tagged),
      gpsAccuracy: p.gps_accuracy ? Number(p.gps_accuracy) : null,
      isDuplicate: Boolean(p.is_duplicate),
      duplicateOf: p.duplicate_of ?? null,
      validationFlags: p.validation_flags ? (typeof p.validation_flags === 'string' ? JSON.parse(p.validation_flags) : p.validation_flags) : null,
      cameraMake: p.camera_make ?? null,
      cameraModel: p.camera_model ?? null,
      exifDatetime: p.exif_datetime ?? null,
    })),
  };
}

// GET /visits (today's visits)
router.get('/', async (req: Request, res: Response) => {
  const uid   = req.user.userId;
  const today = getTodayIST();
  const rows  = await query(
    `SELECT v.*, s.name AS salon_name, s.address
     FROM visits v JOIN salons s ON s.id = v.salon_id
     WHERE v.user_id = ? AND v.visit_date = ?
     ORDER BY v.created_at ASC`,
    [uid, today]
  );
  res.json(rows.map((r: any) => mapVisit(r)));
});

// GET /visits/history
router.get('/history', async (req: Request, res: Response) => {
  const uid    = req.user.userId;
  const limit  = Math.min(Number(req.query.limit) || 20, 100);
  const offset = Number(req.query.offset) || 0;
  const date   = req.query.date as string | undefined;

  const rows = await query(
    `SELECT v.*, s.name AS salon_name, s.address
     FROM visits v JOIN salons s ON s.id = v.salon_id
     WHERE v.user_id = ? ${date ? 'AND v.visit_date = ?' : ''}
     ORDER BY v.visit_date DESC, v.created_at DESC
     LIMIT ${Number(limit)} OFFSET ${Number(offset)}`,
    date ? [uid, date] : [uid]
  );
  res.json(rows.map((r: any) => mapVisit(r)));
});

// GET /visits/:id
router.get('/:id', async (req: Request, res: Response) => {
  const row = await queryOne(
    `SELECT v.*, s.name AS salon_name, s.address
     FROM visits v JOIN salons s ON s.id = v.salon_id
     WHERE v.id = ? AND v.user_id = ?`,
    [req.params.id, req.user.userId]
  );
  if (!row) { res.status(404).json({ error: 'Visit not found' }); return; }

  const photos = await query('SELECT * FROM visit_photos WHERE visit_id = ?', [row.id]);
  res.json(mapVisit(row, photos));
});

// POST /visits (create/upsert)
router.post('/', async (req: Request, res: Response) => {
  const { id, salonId, status, gpsCoords, gpsAccuracy, notes, startTime, endTime } = req.body;
  const uid = req.user.userId;
  if (!salonId) { res.status(400).json({ error: 'salonId required' }); return; }

  // ── Salon validation: exists + active ──────────────────────────────────────
  const salon = await queryOne(
    'SELECT id, name, is_active, created_by, DATE(created_at) AS created_date FROM salons WHERE id = ?',
    [salonId]
  ) as { id: string; name: string; is_active: number; created_by: string; created_date: string } | null;

  if (!salon) {
    res.status(400).json({ error: 'SALON_NOT_FOUND', message: 'Salon does not exist' });
    return;
  }
  if (!salon.is_active) {
    res.status(400).json({ error: 'SALON_INACTIVE', message: 'This salon is deactivated' });
    return;
  }

  const visitDate = req.body.date || getTodayIST();

  // ── Assignment validation: salon must be assigned to this user for the visit date ──
  if (req.user.role === 'sales_rep') {
    const assignment = await queryOne(
      'SELECT id FROM visit_assignments WHERE user_id = ? AND salon_id = ? AND assigned_date = ?',
      [uid, salonId, visitDate]
    );
    if (!assignment) {
      // Allow promoters to visit salons they created today (discovered in the field)
      const isCreator = salon.created_by === uid && salon.created_date === visitDate;
      if (!isCreator) {
        res.status(403).json({
          error: 'SALON_NOT_ASSIGNED',
          message: 'This salon is not assigned to you for today. Contact your manager.',
        });
        return;
      }
    }
  }

  // Immutability guard: synced visits cannot be modified
  if (id) {
    const existing = await queryOne(
      'SELECT synced_at FROM visits WHERE id = ? AND user_id = ?',
      [id, uid]
    ) as { synced_at: Date | null } | null;
    if (existing && existing.synced_at !== null) {
      res.status(400).json({ error: 'VISIT_LOCKED', message: 'Synced visits cannot be modified' });
      return;
    }
  }

  const visitId   = id || uuidv4();

  // Photo validation: check required photo types
  if (status === 'completed' && id) {
    const missingTypes = await checkRequiredPhotos(id);
    if (missingTypes.length > 0) {
      res.status(400).json({
        error: `Visit is missing required photo types: ${missingTypes.join(', ')}`,
        missingPhotoTypes: missingTypes,
      });
      return;
    }
  }

  // Convert ISO datetime to MySQL DATETIME format (YYYY-MM-DD HH:MM:SS)
  const toMySQLDateTime = (iso: string | null | undefined): string | null => {
    if (!iso) return null;
    const d = new Date(iso);
    if (isNaN(d.getTime())) return null;
    return d.toISOString().slice(0, 19).replace('T', ' ');
  };
  const mysqlStartTime = toMySQLDateTime(startTime);
  const mysqlEndTime = toMySQLDateTime(endTime);

  let durationMin: number | null = null;
  if (startTime && endTime) {
    durationMin = Math.round((new Date(endTime).getTime() - new Date(startTime).getTime()) / 60000);
  }

  const syncedAt = ['completed','synced'].includes(status) ? new Date() : null;

  // ── Fraud validation on completion ─────────────────────────────────────────
  let visitFlags: string[] = [];
  let fraudScore = 0;

  if (status === 'completed' && id) {
    const result = await runFraudDetection({
      visitId: id,
      userId: uid,
      gpsCoords,
      gpsAccuracy,
      startTime,
    });
    visitFlags = result.flags;
    fraudScore = result.score;
  }

  await execute(
    `INSERT INTO visits (id, salon_id, user_id, status, visit_date, start_time, end_time, duration_min,
                         gps_coords, gps_accuracy, notes, synced_at, validation_flags, fraud_score)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       status = VALUES(status), end_time = VALUES(end_time), duration_min = VALUES(duration_min),
       gps_coords = VALUES(gps_coords), gps_accuracy = VALUES(gps_accuracy),
       notes = VALUES(notes), synced_at = VALUES(synced_at), updated_at = NOW(),
       validation_flags = IF(VALUES(validation_flags) IS NOT NULL, VALUES(validation_flags), validation_flags),
       fraud_score = GREATEST(fraud_score, VALUES(fraud_score))`,
    [visitId, salonId, uid, status || 'in_progress', visitDate,
     mysqlStartTime, mysqlEndTime, durationMin,
     gpsCoords || null, gpsAccuracy || null, notes || null, syncedAt,
     visitFlags.length ? JSON.stringify(visitFlags) : null, fraudScore]
  );

  await execute(
    'UPDATE visit_assignments SET visit_id = ? WHERE user_id = ? AND salon_id = ? AND assigned_date = ?',
    [visitId, uid, salonId, visitDate]
  );

  const saved = await queryOne(
    `SELECT v.*, s.name AS salon_name, s.address FROM visits v JOIN salons s ON s.id = v.salon_id WHERE v.id = ?`,
    [visitId]
  );
  if (!saved) { res.status(500).json({ error: 'Failed to retrieve saved visit' }); return; }
  const savedPhotos = await query('SELECT * FROM visit_photos WHERE visit_id = ?', [visitId]);
  const responseBody: Record<string, unknown> = mapVisit(saved, savedPhotos);
  if (visitFlags.length) responseBody.validationFlags = visitFlags;
  if (fraudScore > 0) responseBody.fraudScore = fraudScore;
  res.status(201).json(responseBody);
});

// POST /visits/photos/upload (multipart)
router.post('/photos/upload', (req: Request, res: Response) => {
  uploadVisitPhoto(req, res, async (err) => {
    if (err) { res.status(400).json({ error: err.message }); return; }
    if (!req.file) { res.status(400).json({ error: 'No file' }); return; }

    const { visitId, gpsCoords, geoTagged, timestamp, deviceId, gpsAccuracy, userId: bodyUserId } = req.body;
    const userId = bodyUserId || req.user.userId;
    let { type } = req.body;
    if (!visitId || !type) { res.status(400).json({ error: 'visitId and type required' }); return; }

    // Backward compat: map old type names to new SOW names
    type = PHOTO_TYPE_MAP[type] || type;
    if (!ALLOWED_PHOTO_TYPES.includes(type)) {
      res.status(400).json({ error: `Invalid photo type '${type}'. Allowed: ${ALLOWED_PHOTO_TYPES.join(', ')}` });
      return;
    }

    // Verify visit belongs to authenticated user and check immutability
    const visit = await queryOne(
      'SELECT id, synced_at FROM visits WHERE id = ? AND user_id = ?',
      [visitId, req.user.userId]
    ) as { id: string; synced_at: Date | null } | null;
    if (!visit) { res.status(403).json({ error: 'Visit not found or access denied' }); return; }
    if (visit.synced_at !== null) {
      res.status(423).json({ error: 'VISIT_LOCKED', message: 'Photos cannot be added to a synced visit' });
      return;
    }

    const BASE         = process.env.BASE_URL || '';
    const relativePath = path.join('uploads', 'visits', req.file.filename).replace(/\\/g, '/');
    const photoId      = path.parse(req.file.filename).name;
    const parsedAccuracy = gpsAccuracy ? parseFloat(gpsAccuracy) : null;
    const absPath      = path.join(process.cwd(), relativePath);

    // ── Gallery upload prevention: EXIF & resolution checks ────────────────────
    let phash: string | null = null;
    let isDuplicate = false;
    let duplicateOf: string | null = null;
    const validationFlags: string[] = [];
    let cameraMake: string | null = null;
    let cameraModel: string | null = null;
    let exifDatetime: string | null = null;

    try {
      const metadata = await sharp(absPath).metadata();

      // 1. Check for camera EXIF and extract Make/Model/DateTimeOriginal
      const exif = metadata.exif;
      let hasCameraExif = false;
      if (exif) {
        const exifStr = exif.toString('binary');
        hasCameraExif = exifStr.includes('DateTimeOriginal') || exifStr.includes('Make\x00') || exifStr.includes('Model\x00');

        // Extract EXIF fields from the binary buffer
        // EXIF strings are null-terminated after the tag name
        const extractExifString = (buf: Buffer, tag: string): string | null => {
          const binStr = buf.toString('binary');
          const idx = binStr.indexOf(tag);
          if (idx === -1) return null;
          // Skip past the tag + IFD overhead; look for the ASCII value nearby
          // Simple approach: scan forward from tag position for printable ASCII run
          const searchStart = idx + tag.length;
          const searchEnd = Math.min(searchStart + 200, buf.length);
          const slice = buf.slice(searchStart, searchEnd);
          // Find first printable ASCII string of length >= 2
          const match = slice.toString('binary').match(/[\x20-\x7e]{2,}/);
          return match ? match[0].replace(/\x00/g, '').trim() || null : null;
        };

        cameraMake = extractExifString(exif, 'Make');
        cameraModel = extractExifString(exif, 'Model');
        // DateTimeOriginal format in EXIF: "YYYY:MM:DD HH:MM:SS"
        const rawDt = extractExifString(exif, 'DateTimeOriginal');
        if (rawDt && /^\d{4}:\d{2}:\d{2} \d{2}:\d{2}:\d{2}$/.test(rawDt)) {
          exifDatetime = rawDt.replace(/^(\d{4}):(\d{2}):(\d{2})/, '$1-$2-$3');
        }
      }
      if (!hasCameraExif) {
        validationFlags.push('no_camera_exif');

        // Gallery upload prevention: reject if config disallows gallery uploads
        const galleryConfig = await queryOne(
          'SELECT config_value FROM app_config WHERE config_key = ?',
          ['allow_gallery_uploads']
        ) as { config_value: string } | null;
        if (galleryConfig?.config_value !== 'true') {
          // Clean up the uploaded file before rejecting
          try { fs.unlinkSync(absPath); } catch {}
          res.status(422).json({
            error: 'GALLERY_UPLOAD_REJECTED',
            message: 'Photos must be taken with the device camera. Gallery uploads are not allowed.',
          });
          return;
        }
      }

      // 2. Resolution check: gallery screenshots are often non-standard; require minimum 400×400
      const MIN_DIMENSION = 400;
      const { width = 0, height = 0 } = metadata;
      if (width < MIN_DIMENSION || height < MIN_DIMENSION) {
        validationFlags.push('low_resolution');
      }
    } catch {
      // sharp failure is non-fatal; skip gallery checks
    }

    try {
      phash = await imghash.hash(absPath, 16);

      // Load duplicate threshold from app_config (default 10)
      const configRow = await queryOne(
        'SELECT config_value FROM app_config WHERE config_key = ?',
        ['duplicate_hash_threshold']
      ) as { config_value: string } | null;
      const threshold = configRow ? parseInt(configRow.config_value, 10) : 10;

      // Compare against all existing photos for this user (across all visits, last 30 days)
      const existingPhotos = await query(
        `SELECT vp.id, vp.phash FROM visit_photos vp
         JOIN visits v ON v.id = vp.visit_id
         WHERE v.user_id = ? AND vp.phash IS NOT NULL AND vp.id != ?
           AND vp.created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)`,
        [req.user.userId, photoId]
      ) as { id: string; phash: string }[];

      for (const existing of existingPhotos) {
        if (hammingDistance(phash, existing.phash) <= threshold) {
          isDuplicate = true;
          duplicateOf = existing.id;
          validationFlags.push('DUPLICATE_PHOTO');
          break;
        }
      }
    } catch {
      // Hash computation failure is non-fatal; skip duplicate check
    }

    await execute(
      `INSERT INTO visit_photos (id, visit_id, user_id, file_path, uri, photo_type, gps_coords, geo_tagged, taken_at, device_id, gps_accuracy, phash, is_duplicate, duplicate_of, validation_flags, camera_make, camera_model, exif_datetime)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [photoId, visitId, userId, relativePath, `${BASE}/${relativePath}`,
       type, gpsCoords || null, geoTagged === 'true' ? 1 : 0,
       timestamp ? new Date(timestamp).toISOString().slice(0, 19).replace('T', ' ') : new Date().toISOString().slice(0, 19).replace('T', ' '),
       deviceId || null, parsedAccuracy,
       phash, isDuplicate ? 1 : 0, duplicateOf,
       validationFlags.length ? JSON.stringify(validationFlags) : null,
       cameraMake, cameraModel, exifDatetime]
    );

    res.status(201).json({
      id: photoId, uri: `${BASE}/${relativePath}`, type,
      gpsCoords: gpsCoords || null,
      timestamp: timestamp || new Date().toISOString(),
      geoTagged: geoTagged === 'true',
      isDuplicate,
      ...(duplicateOf ? { duplicateOf } : {}),
      ...(cameraMake ? { cameraMake } : {}),
      ...(cameraModel ? { cameraModel } : {}),
      ...(exifDatetime ? { exifDatetime } : {}),
    });
  });
});

export default router;
