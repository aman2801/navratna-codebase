/**
 * Validates required environment variables at startup.
 * Throws an error if any are missing so the server fails fast.
 */
const REQUIRED = [
  'JWT_SECRET',
  'DB_HOST',
  'DB_USER',
  'DB_NAME',
];

export function validateEnv(): void {
  // Accept either DB_PASSWORD or DB_PASS, normalize to DB_PASSWORD
  if (process.env.DB_PASSWORD === undefined && process.env.DB_PASS !== undefined) {
    process.env.DB_PASSWORD = process.env.DB_PASS;
  }

  const missing = REQUIRED.filter((k) => process.env[k] === undefined);
  if (process.env.DB_PASSWORD === undefined && process.env.DB_PASS === undefined) {
    missing.push('DB_PASSWORD (or DB_PASS)');
  }
  if (missing.length) {
    throw new Error(
      `Missing required environment variables: ${missing.join(', ')}\n` +
      'Please check your .env file.'
    );
  }
}
