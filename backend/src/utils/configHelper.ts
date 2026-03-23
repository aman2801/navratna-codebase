import { query } from '../db';

// Simple in-memory cache with 60-second TTL
let configCache: Record<string, string> = {};
let cacheTime = 0;
const CACHE_TTL = 60_000; // 1 minute

async function loadCache(): Promise<void> {
  const now = Date.now();
  if (now - cacheTime > CACHE_TTL) {
    const rows = await query('SELECT config_key, config_value FROM app_config') as { config_key: string; config_value: string }[];
    configCache = {};
    for (const row of rows) {
      configCache[row.config_key] = row.config_value;
    }
    cacheTime = now;
  }
}

/** Get a string config value with fallback */
export async function getConfigStr(key: string, defaultValue: string): Promise<string> {
  await loadCache();
  return configCache[key] ?? defaultValue;
}

/** Get a numeric config value with fallback */
export async function getConfigInt(key: string, defaultValue: number): Promise<number> {
  const val = await getConfigStr(key, String(defaultValue));
  const parsed = parseInt(val, 10);
  return isNaN(parsed) ? defaultValue : parsed;
}

/** Get a JSON array config value with fallback */
export async function getConfigArray(key: string, defaultValue: string[]): Promise<string[]> {
  const val = await getConfigStr(key, '');
  if (!val) return defaultValue;
  try { return JSON.parse(val); } catch { return defaultValue; }
}

/** Force-clear the cache (e.g. after admin updates a config value) */
export function invalidateConfigCache(): void {
  cacheTime = 0;
}
