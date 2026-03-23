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
