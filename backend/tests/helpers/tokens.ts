import jwt from 'jsonwebtoken';

const SECRET = 'test-secret-key-navratna-2024-min32chars';

interface TokenOpts {
  userId?:     string;
  employeeId?: string;
  role?:       string;
  expiresIn?:  string | number;
}

export function makeAccessToken(opts: TokenOpts = {}): string {
  return jwt.sign(
    {
      userId:     opts.userId     ?? 'user-uuid-001',
      employeeId: opts.employeeId ?? 'EMP001',
      role:       opts.role       ?? 'sales_rep',
    },
    SECRET,
    { expiresIn: (opts.expiresIn ?? 900) as any },
  );
}

export function makeAdminToken(opts: TokenOpts = {}): string {
  return makeAccessToken({
    userId:     'admin-uuid-001',
    employeeId: 'ADM001',
    role:       'admin',
    ...opts,
  });
}

export function makeManagerToken(opts: TokenOpts = {}): string {
  return makeAccessToken({
    userId:     'mgr-uuid-001',
    employeeId: 'MGR001',
    role:       'manager',
    ...opts,
  });
}

export function makeExpiredToken(): string {
  return makeAccessToken({ expiresIn: -1 });
}

export function makeRefreshToken(userId = 'user-uuid-001'): string {
  return jwt.sign({ userId }, SECRET, { expiresIn: 2592000 });
}

export function makeExpiredRefreshToken(userId = 'user-uuid-001'): string {
  return jwt.sign({ userId }, SECRET, { expiresIn: -1 });
}

export const MALFORMED_TOKEN = 'not.a.valid.jwt';
