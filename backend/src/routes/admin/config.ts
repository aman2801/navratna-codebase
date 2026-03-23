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

  // Validate JSON for keys that store arrays/objects
  const jsonKeys = ['required_photo_types', 'optional_photo_types', 'salon_types', 'product_categories'];
  if (jsonKeys.includes(key)) {
    try {
      JSON.parse(value);
    } catch {
      res.status(400).json({ error: 'INVALID_JSON', message: `Value for '${key}' must be valid JSON` });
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
