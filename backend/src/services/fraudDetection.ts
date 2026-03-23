import { query, queryOne } from '../db';
import { getConfigInt, getConfigArray } from '../utils/configHelper';

// ── Helper functions ─────────────────────────────────────────────────────────

/** Parse "lat,lng" GPS string into { lat, lng } or null */
export function parseGps(coords: string | null | undefined): { lat: number; lng: number } | null {
  if (!coords) return null;
  const parts = coords.split(',');
  if (parts.length !== 2) return null;
  const lat = parseFloat(parts[0]);
  const lng = parseFloat(parts[1]);
  if (isNaN(lat) || isNaN(lng)) return null;
  return { lat, lng };
}

/** Haversine distance in metres */
export function haversineMetres(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6_371_000;
  const dLat = (b.lat - a.lat) * Math.PI / 180;
  const dLng = (b.lng - a.lng) * Math.PI / 180;
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const aVal = sinDLat * sinDLat +
    Math.cos(a.lat * Math.PI / 180) * Math.cos(b.lat * Math.PI / 180) * sinDLng * sinDLng;
  return R * 2 * Math.atan2(Math.sqrt(aVal), Math.sqrt(1 - aVal));
}

// Re-export config helpers for backward compatibility with existing imports
export { getConfigInt as getConfig, getConfigArray };

// ── Fraud detection result ───────────────────────────────────────────────────

export interface FraudResult {
  flags: string[];
  score: number;
}

// ── Shared fraud detection pipeline ──────────────────────────────────────────

/** Backward-compat mapping: old photo type names → new SOW names */
const PHOTO_TYPE_MAP: Record<string, string> = {
  exterior:  'storefront',
  interior:  'inside_salon',
  inventory: 'activity',
};

/**
 * Check that a visit has all required photo types uploaded.
 * Returns an array of missing type names (empty = all present).
 */
export async function checkRequiredPhotos(visitId: string): Promise<string[]> {
  const requiredTypes = await getConfigArray('required_photo_types', ['storefront', 'inside_salon', 'activity']);
  const uploadedPhotos = await query(
    'SELECT DISTINCT photo_type FROM visit_photos WHERE visit_id = ?',
    [visitId]
  ) as { photo_type: string }[];

  const uploadedTypes = new Set(
    uploadedPhotos.map(p => PHOTO_TYPE_MAP[p.photo_type] ?? p.photo_type)
  );

  return requiredTypes.filter(t => !uploadedTypes.has(t));
}

/**
 * Run the full fraud detection pipeline for a completed visit.
 * Returns validation flags and a cumulative fraud score.
 */
export async function runFraudDetection(params: {
  visitId: string;
  userId: string;
  gpsCoords?: string | null;
  gpsAccuracy?: string | number | null;
  startTime?: string | null;
}): Promise<FraudResult> {
  const { visitId, userId, gpsCoords, gpsAccuracy, startTime } = params;
  const flags: string[] = [];
  let score = 0;

  const [gpsMismatchThreshold, maxSpeedKmh, gpsAccuracyThreshold] = await Promise.all([
    getConfigInt('gps_mismatch_threshold_m', 100),
    getConfigInt('max_travel_speed_kmh', 40),
    getConfigInt('gps_accuracy_threshold_m', 30),
  ]);

  const visitGps = parseGps(gpsCoords as string | null);
  const photos = await query(
    'SELECT gps_coords, taken_at, is_duplicate FROM visit_photos WHERE visit_id = ? ORDER BY taken_at ASC',
    [visitId]
  ) as { gps_coords: string | null; taken_at: Date; is_duplicate: number }[];

  // 1. GPS accuracy check
  const accuracy = gpsAccuracy != null ? parseFloat(String(gpsAccuracy)) : NaN;
  if (!isNaN(accuracy) && accuracy > gpsAccuracyThreshold) {
    flags.push('LOW_GPS_ACCURACY');
    score += 10;
  }

  // 2. GPS mismatch: visit GPS vs photo GPS
  if (visitGps) {
    for (const ph of photos) {
      const photoGps = parseGps(ph.gps_coords);
      if (photoGps) {
        const dist = haversineMetres(visitGps, photoGps);
        if (dist > gpsMismatchThreshold) {
          flags.push('GPS_MISMATCH');
          score += 25;
          break;
        }
      }
    }
  }

  // 3. Timestamp anomaly: photo taken before visit start or in the future
  if (startTime) {
    const visitStart = new Date(startTime).getTime();
    const now = Date.now();
    for (const ph of photos) {
      const t = new Date(ph.taken_at).getTime();
      if (t < visitStart - 60_000) {
        flags.push('TIMESTAMP_ANOMALY');
        score += 20;
        break;
      }
      if (t > now + 300_000) {
        flags.push('FUTURE_TIMESTAMP');
        score += 30;
        break;
      }
    }
  }

  // 4. Duplicate photos
  const hasDupe = photos.some(p => Number(p.is_duplicate) === 1);
  if (hasDupe) {
    flags.push('DUPLICATE_PHOTO');
    score += 30;
  }

  // 5. Missing required photo type flags (informational)
  const requiredTypes = await getConfigArray('required_photo_types', ['storefront', 'inside_salon', 'activity']);
  const allPhotos = await query(
    'SELECT DISTINCT photo_type FROM visit_photos WHERE visit_id = ?', [visitId]
  ) as { photo_type: string }[];
  const uploadedTypesSet = new Set(allPhotos.map(p => PHOTO_TYPE_MAP[p.photo_type] ?? p.photo_type));
  for (const t of requiredTypes) {
    if (!uploadedTypesSet.has(t)) flags.push(`missing_photo_${t}`);
  }

  // 6. Travel pattern: unrealistically fast travel from previous completed visit
  const prevVisit = await queryOne(
    `SELECT end_time, gps_coords FROM visits
     WHERE user_id = ? AND id != ? AND status IN ('completed','synced')
       AND end_time IS NOT NULL
     ORDER BY end_time DESC LIMIT 1`,
    [userId, visitId]
  ) as { end_time: Date; gps_coords: string | null } | null;

  if (prevVisit && visitGps && startTime) {
    const prevGps = parseGps(prevVisit.gps_coords);
    if (prevGps) {
      const distM = haversineMetres(prevGps, visitGps);
      const timeDiffHrs = (new Date(startTime).getTime() - new Date(prevVisit.end_time).getTime()) / 3_600_000;
      if (timeDiffHrs > 0) {
        const speedKmh = (distM / 1000) / timeDiffHrs;
        if (speedKmh > maxSpeedKmh) {
          flags.push('UNREALISTIC_TRAVEL');
          score += 35;
        }
      }
    }
  }

  return { flags, score };
}
