import { Router, Request, Response } from 'express';
import { query, queryOne, execute } from '../../db';

const router = Router();

// GET /admin/config — return all app_config entries
router.get('/', async (_req: Request, res: Response) => {
  const rows = await query(
    'SELECT config_key, config_value, description, updated_at FROM app_config ORDER BY config_key'
  ) as { config_key: string; config_value: string; description: string | null; updated_at: Date }[];

  const result: Record<string, { value: string; description: string | null; updatedAt: string }> = {};
  for (const r of rows) {
    result[r.config_key] = {
      value: r.config_value,
      description: r.description,
      updatedAt: new Date(r.updated_at).toISOString(),
    };
  }
  res.json(result);
});

// PATCH /admin/config/:key — update a single config value
router.patch('/:key', async (req: Request, res: Response) => {
  const { key } = req.params;
  const { value } = req.body as { value?: string };

  if (value === undefined || value === null || value === '') {
    res.status(400).json({ error: 'value is required' });
    return;
  }

  // ── Per-key validation ──────────────────────────────────────────────────────
  const VALID_PHOTO_TYPES = ['storefront', 'inside_salon', 'activity', 'additional'];

  // Numeric bounds
  const numericBounds: Record<string, [number, number]> = {
    gps_accuracy_threshold_m: [1, 500],
    gps_mismatch_threshold_m: [1, 50000],
    max_travel_speed_kmh: [1, 500],
    required_photo_count: [1, 20],
    duplicate_hash_threshold: [1, 64],
    incomplete_visit_timeout_hours: [1, 48],
    max_offline_queue_size: [5, 500],
    otp_expiry_minutes: [1, 30],
    otp_max_attempts: [1, 10],
  };
  if (numericBounds[key]) {
    const num = Number(value);
    const [min, max] = numericBounds[key];
    if (isNaN(num) || num < min || num > max) {
      res.status(400).json({ error: 'INVALID_VALUE', message: `${key} must be a number between ${min} and ${max}` });
      return;
    }
  }

  // JSON array validation
  const jsonKeys = ['required_photo_types', 'optional_photo_types', 'salon_types', 'product_categories'];
  if (jsonKeys.includes(key)) {
    let arr: any;
    try {
      arr = JSON.parse(value);
    } catch {
      res.status(400).json({ error: 'INVALID_JSON', message: `Value for '${key}' must be valid JSON` });
      return;
    }
    if (!Array.isArray(arr) || arr.length === 0) {
      res.status(400).json({ error: 'INVALID_VALUE', message: `${key} must be a non-empty array` });
      return;
    }
    if (arr.some((v: any) => typeof v !== 'string' || v.trim() === '')) {
      res.status(400).json({ error: 'INVALID_VALUE', message: `${key} must contain only non-empty strings` });
      return;
    }
    // Photo type validation
    if (key === 'required_photo_types' || key === 'optional_photo_types') {
      const invalid = arr.filter((v: string) => !VALID_PHOTO_TYPES.includes(v));
      if (invalid.length) {
        res.status(400).json({ error: 'INVALID_VALUE', message: `Invalid photo types: ${invalid.join(', ')}. Allowed: ${VALID_PHOTO_TYPES.join(', ')}` });
        return;
      }
    }
  }

  // Time format validation
  if (key === 'late_threshold_time') {
    if (!/^\d{2}:\d{2}$/.test(value)) {
      res.status(400).json({ error: 'INVALID_VALUE', message: 'late_threshold_time must be in HH:MM format' });
      return;
    }
  }

  // Boolean-like validation
  if (key === 'allow_gallery_uploads') {
    if (value !== 'true' && value !== 'false') {
      res.status(400).json({ error: 'INVALID_VALUE', message: "allow_gallery_uploads must be 'true' or 'false'" });
      return;
    }
  }

  const existing = await queryOne(
    'SELECT config_key FROM app_config WHERE config_key = ?', [key]
  );
  if (!existing) {
    res.status(404).json({ error: `Config key '${key}' not found` });
    return;
  }

  await execute(
    'UPDATE app_config SET config_value = ? WHERE config_key = ?',
    [String(value), key]
  );

  const updated = await queryOne(
    'SELECT config_key, config_value, description, updated_at FROM app_config WHERE config_key = ?',
    [key]
  ) as { config_key: string; config_value: string; description: string | null; updated_at: Date };

  res.json({
    key: updated.config_key,
    value: updated.config_value,
    description: updated.description,
    updatedAt: new Date(updated.updated_at).toISOString(),
  });
});

export default router;
