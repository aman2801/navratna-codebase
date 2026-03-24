/**
 * Navratna — Date/Time Utilities (IST-aware)
 * All date operations use Asia/Kolkata timezone to avoid UTC midnight issues.
 */

/**
 * Returns today's date in YYYY-MM-DD format in IST (Asia/Kolkata).
 * 'en-CA' locale outputs YYYY-MM-DD format natively.
 */
export function getTodayIST(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

/**
 * Returns current Date object adjusted to IST for time comparisons.
 */
export function getNowIST(): Date {
  return new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
}

/**
 * Formats a date/time string for display in IST (e.g. "09:30 AM").
 */
export function formatTimeIST(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return d.toLocaleTimeString('en-US', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

/**
 * Returns current month in YYYY-MM format in IST.
 */
export function getCurrentMonthIST(): string {
  const today = getTodayIST();
  return today.slice(0, 7);
}

/**
 * Convert a UTC date to IST date string YYYY-MM-DD.
 */
export function toISTDateString(utcDate: Date | string): string {
  const date = typeof utcDate === 'string' ? new Date(utcDate) : utcDate;
  return date.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

/**
 * Get day of week in IST (0=Sunday, 1=Monday, etc.)
 */
export function getDayOfWeekIST(utcDate: Date | string): number {
  const date = typeof utcDate === 'string' ? new Date(utcDate) : utcDate;
  const istStr = date.toLocaleDateString('en-US', { timeZone: 'Asia/Kolkata', weekday: 'short' });
  const map: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return map[istStr] ?? 0;
}

/**
 * Get start of current week (Monday) in IST as YYYY-MM-DD.
 */
export function getWeekStartIST(): string {
  const now = getNowIST();
  const day = now.getDay(); // 0=Sun, 1=Mon, ...
  const diff = day === 0 ? 6 : day - 1; // Days since Monday
  const monday = new Date(now);
  monday.setDate(now.getDate() - diff);
  return monday.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

/**
 * Get IST day-of-month (1-31).
 */
export function getDayOfMonthIST(): number {
  return getNowIST().getDate();
}

/**
 * Get IST month start YYYY-MM-01.
 */
export function getMonthStartIST(): string {
  return getCurrentMonthIST() + '-01';
}
