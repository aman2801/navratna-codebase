import { Router, Request, Response } from 'express';
import { query } from '../db';

const router = Router();

/**
 * GET /config/mobile
 * Returns all app_config entries as a flat JSON object with smart type casting:
 *   - Values starting with '[' → parsed as JSON array
 *   - Values that are valid numbers → parsed as number
 *   - Everything else → returned as string
 *
 * Auth: requires valid JWT (applied at app.ts level), NOT admin-only
 */
router.get('/mobile', async (_req: Request, res: Response) => {
  const rows = await query<{ config_key: string; config_value: string }>(
    'SELECT config_key, config_value FROM app_config ORDER BY config_key'
  );

  const result: Record<string, any> = {};
  for (const row of rows) {
    const { config_key, config_value } = row;
    if (config_value.startsWith('[')) {
      try {
        result[config_key] = JSON.parse(config_value);
      } catch {
        result[config_key] = config_value;
      }
    } else if (config_value !== '' && !isNaN(Number(config_value))) {
      result[config_key] = Number(config_value);
    } else {
      result[config_key] = config_value;
    }
  }

  res.json(result);
});

export default router;
