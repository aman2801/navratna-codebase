import 'express-async-errors';
import express from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import morgan from 'morgan';
import path from 'path';
import fs from 'fs';
import dotenv from 'dotenv';
dotenv.config();

import { auth }      from './middleware/auth';
import { adminOnly } from './middleware/adminOnly';
import { AppError }  from './AppError';

import authRouter          from './routes/auth';
import meRouter            from './routes/me';
import attendanceRouter    from './routes/attendance';
import visitsRouter        from './routes/visits';
import salonsRouter        from './routes/salons';
import productsRouter      from './routes/products';
import ordersRouter        from './routes/orders';
// notifications consolidated into /me/notifications (me.ts)
import syncRouter          from './routes/sync';
import adminEmployees      from './routes/admin/employees';
import adminAssignments    from './routes/admin/assignments';
import adminReports        from './routes/admin/reports';
import adminDashboard      from './routes/admin/dashboard';
import adminOrders         from './routes/admin/orders';
import configRouter        from './routes/config';
import adminConfig         from './routes/admin/config';
import adminExport         from './routes/admin/export';

const app = express();

// Trust reverse proxy (IIS) — required for express-rate-limit and correct client IP
app.set('trust proxy', 1);

// Disable ETag caching — API responses should always be fresh
app.set('etag', false);

// CORS — restrict to known origins (admin dashboard + mobile deep-link)
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(cors({
  origin: ALLOWED_ORIGINS.length
    ? (origin, callback) => {
        // Allow requests with no origin (e.g. mobile apps, Postman, curl)
        if (!origin || ALLOWED_ORIGINS.includes(origin)) {
          callback(null, true);
        } else {
          callback(new Error(`CORS: origin '${origin}' not allowed`));
        }
      }
    : true, // Open in dev when ALLOWED_ORIGINS is not set
  credentials: true,
  exposedHeaders: ['X-Export-Truncated', 'X-Export-Max'],
}));

// Auth rate limiter: 10 requests per 15 minutes per IP
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please try again later.' },
  // IIS may forward IP with port or IPv6 — normalize to plain IPv4/IPv6
  keyGenerator: (req) => {
    const raw = req.ip || req.socket.remoteAddress || '127.0.0.1';
    // Strip IPv6 prefix (::ffff:1.2.3.4 → 1.2.3.4) and trailing port (1.2.3.4:9999 → 1.2.3.4)
    return raw.replace(/^::ffff:/, '').replace(/:\d+$/, '');
  },
  validate: false,
});

// Request logging (skip health checks to avoid noise)
app.use(morgan('combined', {
  skip: (req) => req.url === '/health',
}));

app.use(express.json({ limit: '1mb' }));

// Authenticated file serving for uploaded photos (replaces public express.static)
const UPLOAD_DIR = process.env.UPLOAD_DIR || 'uploads';
const ALLOWED_FILE_TYPES = ['visits', 'avatars'];
const MIME_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp',
};

app.get(`/${UPLOAD_DIR}/:type/:filename`, (req, res) => {
  const { type, filename } = req.params;

  // Validate subdirectory
  if (!ALLOWED_FILE_TYPES.includes(type)) {
    res.status(400).json({ error: 'Invalid file type' }); return;
  }

  // Path traversal prevention
  if (filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
    res.status(400).json({ error: 'Invalid filename' }); return;
  }

  const filePath = path.resolve(UPLOAD_DIR, type, filename);

  // Ensure resolved path is still within UPLOAD_DIR (belt-and-suspenders)
  const resolvedUploadDir = path.resolve(UPLOAD_DIR);
  if (!filePath.startsWith(resolvedUploadDir)) {
    res.status(400).json({ error: 'Invalid path' }); return;
  }

  if (!fs.existsSync(filePath)) {
    res.status(404).json({ error: 'File not found' }); return;
  }

  const ext = path.extname(filename).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  res.setHeader('Content-Type', contentType);
  res.setHeader('Cache-Control', 'private, max-age=86400');
  fs.createReadStream(filePath).pipe(res);
});

// Public routes (auth endpoints are rate-limited)
app.use('/auth', authLimiter, authRouter);

// Protected routes
app.use('/config',        auth, configRouter);
app.use('/me',            meRouter);
app.use('/attendance',    attendanceRouter);
app.use('/visits',        visitsRouter);
app.use('/salons',        salonsRouter);
app.use('/products',      productsRouter);
app.use('/orders',        ordersRouter);
// /notifications removed — use /me/notifications instead
app.use('/sync',          syncRouter);

// Admin routes
app.use('/admin/employees',   auth, adminOnly, adminEmployees);
app.use('/admin/assignments', auth, adminOnly, adminAssignments);
app.use('/admin/reports',     auth, adminOnly, adminReports);
app.use('/admin/dashboard',   auth, adminOnly, adminDashboard);
app.use('/admin/orders',      auth, adminOnly, adminOrders);
app.use('/admin/config',      auth, adminOnly, adminConfig);
app.use('/admin/export',      auth, adminOnly, adminExport);

// Health check
app.get('/health', (_req, res) => res.json({ status: 'ok', ts: new Date().toISOString() }));

// Global error handler — handles AppError (structured) and generic errors
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: err.message,
      ...(err.code ? { code: err.code } : {}),
    });
    return;
  }
  console.error('[ERROR]', err.message || '(no message)', err.code || '', err.stack);
  res.status(500).json({ error: 'Internal server error' });
});

export default app;
