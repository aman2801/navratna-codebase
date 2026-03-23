import { Request, Response, NextFunction } from 'express';

// Allows both 'admin' and 'manager' roles despite the filename
export function adminOnly(req: Request, res: Response, next: NextFunction): void {
  if (req.user?.role !== 'admin' && req.user?.role !== 'manager') {
    res.status(403).json({ error: 'Admin access required' });
    return;
  }
  next();
}
