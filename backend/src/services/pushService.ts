/**
 * Navratna — Push Notification Service
 * Sends push notifications to promoters via the Expo Push Notifications API.
 */
import axios from 'axios';
import { query, execute } from '../db';
import { v4 as uuidv4 } from 'uuid';
import { getTodayIST } from '../utils/dateUtils';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

interface PushPayload {
  to: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

/**
 * Send a single push notification.
 * Errors are logged but do not throw — push delivery is best-effort.
 */
async function sendPushNotification(payload: PushPayload): Promise<void> {
  try {
    await axios.post(EXPO_PUSH_URL, {
      to: payload.to,
      title: payload.title,
      body: payload.body,
      data: payload.data ?? {},
      sound: 'default',
    }, {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    console.error('[Push] Failed to send notification:', err.message);
  }
}

/**
 * Send daily assignment reminders to all active promoters who have
 * pending visits today and have a registered push token.
 */
export async function sendDailyReminders(): Promise<void> {
  const today = getTodayIST();

  const promoters = await query<{ id: string; name: string; push_token: string; pending: number }>(
    `SELECT u.id, u.name, u.push_token,
            COUNT(va.id) AS pending
     FROM users u
     JOIN visit_assignments va ON va.user_id = u.id AND va.assigned_date = ?
     LEFT JOIN visits v ON v.id = va.visit_id AND v.status IN ('completed','synced')
     WHERE u.is_active = 1
       AND u.role = 'sales_rep'
       AND u.push_token IS NOT NULL
       AND v.id IS NULL
     GROUP BY u.id, u.name, u.push_token
     HAVING pending > 0`,
    [today]
  );

  for (const promoter of promoters) {
    const body = `You have ${promoter.pending} salon${promoter.pending === 1 ? '' : 's'} to visit today.`;

    await sendPushNotification({
      to: promoter.push_token,
      title: 'Daily Visit Reminder',
      body,
      data: { type: 'reminder' },
    });

    // Store in notifications table for in-app display
    await execute(
      'INSERT INTO notifications (id, user_id, type, title, body) VALUES (?, ?, ?, ?, ?)',
      [uuidv4(), promoter.id, 'reminder', 'Daily Visit Reminder', body]
    ).catch(() => {});
  }

  console.log(`[Push] Daily reminders sent to ${promoters.length} promoter(s).`);
}

/**
 * Mark in_progress visits as incomplete when they exceed the timeout threshold.
 * Called every hour. Reads `incomplete_visit_timeout_hours` from app_config (default: 4).
 */
export async function markIncompleteVisits(): Promise<void> {
  try {
    const configRow = await query<{ config_value: string }>(
      "SELECT config_value FROM app_config WHERE config_key = 'incomplete_visit_timeout_hours'"
    );
    const timeoutHours = configRow.length ? parseInt(configRow[0].config_value, 10) : 4;

    const result = await execute(
      `UPDATE visits
       SET status = 'incomplete', updated_at = NOW()
       WHERE status = 'in_progress'
         AND start_time < DATE_SUB(NOW(), INTERVAL ${Number(timeoutHours)} HOUR)
         AND synced_at IS NULL`,
      []
    ) as any;

    const affected = result?.affectedRows ?? 0;
    if (affected > 0) {
      console.log(`[Cron] Marked ${affected} visit(s) as incomplete (timeout: ${timeoutHours}h)`);
    }
  } catch (err: any) {
    console.error('[Cron] Incomplete visit detection failed:', err.message);
  }
}

/**
 * Notify a promoter that their visit failed to sync.
 */
export async function sendSyncFailureNotification(userId: string): Promise<void> {
  const user = await query<{ push_token: string }>(
    'SELECT push_token FROM users WHERE id = ? AND push_token IS NOT NULL',
    [userId]
  );

  if (!user.length) return;

  const title = 'Sync Failed';
  const body = 'Could not sync your last visit. It will retry when you are back online.';

  await sendPushNotification({
    to: user[0].push_token,
    title,
    body,
    data: { type: 'sync' },
  });

  await execute(
    'INSERT INTO notifications (id, user_id, type, title, body) VALUES (?, ?, ?, ?, ?)',
    [uuidv4(), userId, 'sync', title, body]
  ).catch(() => {});
}
