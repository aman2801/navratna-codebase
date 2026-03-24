import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import axios from 'axios';
import { queryOne, execute } from '../db';
import { getConfig } from '../services/fraudDetection';
import { getTodayIST } from '../utils/dateUtils';

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET environment variable is required');
  return secret;
}

const router = Router();

interface UserRow {
  id: string; employee_id: string; name: string;
  initials: string; role: string; password_hash: string;
}

function signAccess(user: UserRow) {
  return jwt.sign(
    { userId: user.id, employeeId: user.employee_id, role: user.role },
    getJwtSecret(),
    { expiresIn: '2h' }
  );
}

function signRefresh(userId: string) {
  return jwt.sign(
    { userId },
    getJwtSecret(),
    { expiresIn: 2592000 } // 30 days in seconds
  );
}

// ─── Per-mobile OTP verify rate limiter (in-memory) ─────────────────────────

const otpVerifyAttempts = new Map<string, { count: number; resetAt: number }>();
const OTP_VERIFY_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const OTP_VERIFY_MAX_ATTEMPTS = 10;

function checkMobileRateLimit(mobile: string): boolean {
  const now = Date.now();
  const record = otpVerifyAttempts.get(mobile);

  if (!record || now > record.resetAt) {
    otpVerifyAttempts.set(mobile, { count: 1, resetAt: now + OTP_VERIFY_WINDOW_MS });
    return true;
  }

  if (record.count >= OTP_VERIFY_MAX_ATTEMPTS) {
    return false;
  }

  record.count++;
  return true;
}

// Periodic cleanup to prevent memory leaks
setInterval(() => {
  const now = Date.now();
  for (const [mobile, record] of otpVerifyAttempts) {
    if (now > record.resetAt) otpVerifyAttempts.delete(mobile);
  }
}, 30 * 60 * 1000);

// ─── OTP Helpers ────────────────────────────────────────────────────────────

const isDevSms = process.env.DEV_SMS_MODE === 'true' && process.env.NODE_ENV !== 'production';

function generateOtp(): string {
  return String(Math.floor(100000 + Math.random() * 900000)); // always random 6-digit
}

async function sendSms(mobile: string, otp: string): Promise<void> {
  if (isDevSms) {
    console.log(`[DEV OTP] Mobile: ${mobile} | OTP: ${otp}`);
    return;
  }

  const msg = `Your OTP for Emami Navratna App login is ${otp}. Please do not share it with anyone.`;
  const baseUrl = process.env.SMS_API_URL || 'http://164.52.195.161/API/SendMsg.aspx';
  try {
    const url = `${baseUrl}?uname=${encodeURIComponent(process.env.SMS_API_USERNAME || '')}&pass=${encodeURIComponent(process.env.SMS_API_PASSWORD || '')}&send=${encodeURIComponent(process.env.SMS_SENDER_ID || 'EMAMIL')}&dest=${encodeURIComponent(mobile)}&msg=${encodeURIComponent(msg)}&priority=1`;
    const response = await axios.get(url, { timeout: 10000 });
    console.log('[SMS API] Message sent to %s****%s', mobile.slice(0, 3), mobile.slice(-2));
  } catch (err: any) {
    const safeMessage = (err.message || '').replace(/uname=[^&]+/, 'uname=***').replace(/pass=[^&]+/, 'pass=***');
    console.error('[SMS API Error]', safeMessage);
    if (err.response) {
      console.error('[SMS API Response]', err.response.status, err.response.data);
    }
  }
}

// POST /auth/otp/request
router.post('/otp/request', async (req: Request, res: Response) => {
  const { mobile } = req.body;
  if (!mobile || !/^\d{10}$/.test(mobile)) {
    res.status(400).json({ error: 'Valid 10-digit mobile number required' });
    return;
  }

  const user = await queryOne<{ id: string }>(
    'SELECT id FROM users WHERE mobile_number = ? AND is_active = 1',
    [mobile]
  );
  if (!user) {
    res.status(404).json({ error: 'No account found for this mobile number' });
    return;
  }

  // Rate limit: max 3 requests per mobile in 10 minutes
  const recentCount = await queryOne<{ cnt: number }>(
    'SELECT COUNT(*) as cnt FROM otp_tokens WHERE mobile = ? AND created_at > DATE_SUB(NOW(), INTERVAL 10 MINUTE)',
    [mobile]
  );
  if ((recentCount?.cnt ?? 0) >= 3) {
    res.status(429).json({ error: 'Too many OTP requests. Try again in 10 minutes.' });
    return;
  }

  const otp = generateOtp();
  const otpHash = await bcrypt.hash(otp, 10);
  const otpExpiryMinutes = await getConfig('otp_expiry_minutes', 5);

  await execute(
    `INSERT INTO otp_tokens (id, mobile, otp_hash, expires_at) VALUES (UUID(), ?, ?, NOW() + INTERVAL ${Number(otpExpiryMinutes)} MINUTE)`,
    [mobile, otpHash]
  );

  await sendSms(mobile, otp);

  res.json({ success: true, message: 'OTP sent successfully' });
});

// POST /auth/otp/verify
router.post('/otp/verify', async (req: Request, res: Response) => {
  const { mobile, otp, deviceId } = req.body;
  if (!mobile || !otp) {
    res.status(400).json({ error: 'mobile and otp are required' });
    return;
  }
  if (!/^\d{6}$/.test(otp)) {
    res.status(400).json({ error: 'OTP must be 6 digits' });
    return;
  }

  // Per-mobile rate limit (defense-in-depth alongside IP-based limiter)
  if (!checkMobileRateLimit(mobile)) {
    res.status(429).json({
      error: 'RATE_LIMITED',
      message: 'Too many verification attempts. Please try again in 10 minutes.',
    });
    return;
  }

  const record = await queryOne<{ id: string; otp_hash: string; attempts: number; expires_at: Date }>(
    `SELECT id, otp_hash, attempts, expires_at FROM otp_tokens
     WHERE mobile = ? AND used = 0 AND expires_at > NOW()
     ORDER BY created_at DESC LIMIT 1`,
    [mobile]
  );

  if (!record) {
    // Debug: check if there's an unused OTP that may have expired due to timezone
    const debug = await queryOne<{ id: string; expires_at: Date; used: number; now: Date }>(
      `SELECT id, expires_at, used, NOW() as now FROM otp_tokens
       WHERE mobile = ? ORDER BY created_at DESC LIMIT 1`,
      [mobile]
    );
    console.log('[OTP Debug] No valid OTP found.', debug
      ? `Latest: id=${debug.id}, used=${debug.used}, expires_at=${debug.expires_at}, now=${debug.now}`
      : 'No OTP records at all for this mobile');
    res.status(401).json({ error: 'OTP expired or not found. Request a new OTP.' });
    return;
  }

  // Check attempt count BEFORE incrementing
  const maxAttempts = await getConfig('otp_max_attempts', 3);
  if (record.attempts >= maxAttempts) {
    await execute('UPDATE otp_tokens SET used = 1 WHERE id = ?', [record.id]);
    res.status(429).json({ error: 'OTP_MAX_ATTEMPTS', message: 'Too many failed attempts. Please request a new OTP.' });
    return;
  }

  // Increment attempts
  await execute('UPDATE otp_tokens SET attempts = attempts + 1 WHERE id = ?', [record.id]);

  const valid = await bcrypt.compare(otp, record.otp_hash);
  if (!valid) {
    res.status(401).json({ error: 'INVALID_OTP', message: 'Invalid OTP' });
    return;
  }

  await execute('UPDATE otp_tokens SET used = 1 WHERE id = ?', [record.id]);

  const user = await queryOne<UserRow & { current_device_id: string | null }>(
    'SELECT id, employee_id, name, initials, role, password_hash, current_device_id FROM users WHERE mobile_number = ? AND is_active = 1',
    [mobile]
  );
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  // Device binding: if a device is already registered, reject login from a different device
  if (deviceId && user.current_device_id && user.current_device_id !== deviceId) {
    res.status(403).json({
      error: 'This account is bound to a different device. Contact your admin to reset device binding.',
      code: 'DEVICE_MISMATCH',
    });
    return;
  }

  // Register the device if not already bound
  if (deviceId && !user.current_device_id) {
    await execute(
      'UPDATE users SET current_device_id = ?, device_registered_at = NOW() WHERE id = ?',
      [deviceId, user.id]
    );
  }

  const accessToken = signAccess(user);
  const refreshToken = signRefresh(user.id);
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

  await execute(
    'INSERT INTO refresh_tokens (id, user_id, token, expires_at) VALUES (?, ?, ?, ?)',
    [uuidv4(), user.id, refreshToken, expiresAt]
  );

  res.json({
    accessToken,
    refreshToken,
    user: { id: user.id, employeeId: user.employee_id, name: user.name, initials: user.initials, role: user.role },
  });
});

// POST /auth/login
router.post('/login', async (req: Request, res: Response) => {
  const { employeeId, password, deviceId } = req.body;
  if (!employeeId || !password) {
    res.status(400).json({ error: 'employeeId and password are required' });
    return;
  }

  const user = await queryOne<UserRow & { current_device_id: string | null }>(
    'SELECT id, employee_id, name, initials, role, password_hash, current_device_id FROM users WHERE employee_id = ? AND is_active = 1',
    [employeeId]
  );

  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    res.status(401).json({ error: 'Invalid credentials' });
    return;
  }

  // Device binding: if deviceId is provided and a different device is already bound, reject
  if (deviceId && user.current_device_id && user.current_device_id !== deviceId) {
    res.status(403).json({
      error: 'This account is bound to a different device. Contact your admin to reset device binding.',
      code: 'DEVICE_MISMATCH',
    });
    return;
  }

  // Register the device if not already bound
  if (deviceId && !user.current_device_id) {
    await execute(
      'UPDATE users SET current_device_id = ?, device_registered_at = NOW() WHERE id = ?',
      [deviceId, user.id]
    );
  }

  const accessToken  = signAccess(user);
  const refreshToken = signRefresh(user.id);
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

  await execute(
    'INSERT INTO refresh_tokens (id, user_id, token, expires_at) VALUES (?, ?, ?, ?)',
    [uuidv4(), user.id, refreshToken, expiresAt]
  );

  res.json({
    accessToken,
    refreshToken,
    user: {
      id: user.id,
      employeeId: user.employee_id,
      name: user.name,
      initials: user.initials,
      role: user.role,
    },
  });
});

// POST /auth/refresh
router.post('/refresh', async (req: Request, res: Response) => {
  const { refreshToken } = req.body;
  if (!refreshToken) { res.status(400).json({ error: 'refreshToken required' }); return; }

  let payload: any;
  try {
    payload = jwt.verify(refreshToken, getJwtSecret());
  } catch {
    res.status(401).json({ error: 'Invalid refresh token' }); return;
  }

  const stored = await queryOne<any>(
    'SELECT id, user_id FROM refresh_tokens WHERE token = ? AND expires_at > NOW()',
    [refreshToken]
  );
  if (!stored) { res.status(401).json({ error: 'Refresh token revoked or expired' }); return; }

  const user = await queryOne<UserRow>(
    'SELECT id, employee_id, name, initials, role, password_hash FROM users WHERE id = ? AND is_active = 1',
    [payload.userId]
  );
  if (!user) { res.status(401).json({ error: 'User not found' }); return; }

  // Rotate: delete old, issue new
  await execute('DELETE FROM refresh_tokens WHERE id = ?', [stored.id]);
  const newRefresh = signRefresh(user.id);
  const expiresAt  = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  await execute(
    'INSERT INTO refresh_tokens (id, user_id, token, expires_at) VALUES (?, ?, ?, ?)',
    [uuidv4(), user.id, newRefresh, expiresAt]
  );

  res.json({ accessToken: signAccess(user), refreshToken: newRefresh });
});

// POST /auth/logout
router.post('/logout', async (req: Request, res: Response) => {
  const { refreshToken } = req.body;
  let userId: string | null = null;

  if (refreshToken) {
    // Try to get userId from the token before deleting
    try {
      const payload = jwt.verify(refreshToken, getJwtSecret()) as any;
      userId = payload.userId;
    } catch {
      // Token may be expired, try to find it in DB
      const stored = await queryOne<{ user_id: string }>(
        'SELECT user_id FROM refresh_tokens WHERE token = ?', [refreshToken]
      );
      userId = stored?.user_id ?? null;
    }

    await execute('DELETE FROM refresh_tokens WHERE token = ?', [refreshToken]);
  }

  // Auto check-out: if user is checked in today but hasn't checked out, set check_out_at
  if (userId) {
    const today = getTodayIST();
    await execute(
      `UPDATE attendance SET check_out_at = NOW()
       WHERE user_id = ? AND attend_date = ? AND check_in_at IS NOT NULL AND check_out_at IS NULL`,
      [userId, today]
    );
  }

  res.json({ success: true });
});

export default router;
