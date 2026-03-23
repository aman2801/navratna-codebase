import dotenv from 'dotenv';
dotenv.config();
import { validateEnv } from './validateEnv';
validateEnv();

import app from './app';
import cron from 'node-cron';
import { sendDailyReminders, markIncompleteVisits } from './services/pushService';
import { cleanupExpiredTokens } from './services/tokenCleanup';

const PORT = Number(process.env.PORT) || 3000;

app.listen(PORT, '0.0.0.0', async () => {
  console.log(`Navratna API running on port ${PORT}`);
  console.log(`Photos served from: ${process.env.BASE_URL || `http://localhost:${PORT}`}/uploads/`);

  // Test DB connection on startup
  try {
    const { pool } = await import('./db');
    const [rows] = await pool.query('SELECT 1 AS ok');
    console.log('[DB] Connection OK');
  } catch (err: any) {
    console.error('[DB] Connection FAILED:', err.code, err.message);
  }
});

// Daily visit reminder — 9:00 AM IST
cron.schedule('0 9 * * *', () => {
  sendDailyReminders().catch((err) => console.error('[Cron] Daily reminder failed:', err));
}, { timezone: 'Asia/Kolkata' });

// Incomplete visit detection — every hour on the hour
cron.schedule('0 * * * *', () => {
  markIncompleteVisits().catch((err) => console.error('[Cron] Incomplete visit detection failed:', err));
});

// Token cleanup — daily at 2:00 AM IST
cron.schedule('0 2 * * *', () => {
  cleanupExpiredTokens().catch((err) => console.error('[Cron] Token cleanup failed:', err));
}, { timezone: 'Asia/Kolkata' });
