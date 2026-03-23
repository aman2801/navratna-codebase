import { pool } from '../db';

/**
 * Purge expired and used OTP tokens + expired refresh tokens.
 * Designed to run as a daily cron job.
 */
export async function cleanupExpiredTokens(): Promise<void> {
  try {
    // Delete expired OTP tokens (older than 1 hour — well past the 5-min expiry)
    const [otpResult]: any = await pool.execute(
      'DELETE FROM otp_tokens WHERE expires_at < NOW() - INTERVAL 1 HOUR'
    );

    // Delete used OTP tokens older than 1 day
    const [usedOtpResult]: any = await pool.execute(
      'DELETE FROM otp_tokens WHERE used = 1 AND created_at < NOW() - INTERVAL 1 DAY'
    );

    // Delete expired refresh tokens
    const [refreshResult]: any = await pool.execute(
      'DELETE FROM refresh_tokens WHERE expires_at < NOW()'
    );

    const totalDeleted =
      (otpResult.affectedRows || 0) +
      (usedOtpResult.affectedRows || 0) +
      (refreshResult.affectedRows || 0);

    if (totalDeleted > 0) {
      console.log(`[Token Cleanup] Purged ${totalDeleted} expired tokens`);
    }
  } catch (err) {
    console.error('[Token Cleanup] Error:', err);
  }
}
