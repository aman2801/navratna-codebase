import { Router, Request, Response } from 'express';
import { auth } from '../middleware/auth';
import { query, execute } from '../db';

const router = Router();
router.use(auth);

// GET /notifications
router.get('/', async (req: Request, res: Response) => {
  const rows = await query(
    'SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50',
    [req.user.userId]
  );
  res.json(rows.map((n: any) => ({
    id: n.id, type: n.type, title: n.title, body: n.body,
    read: Boolean(n.is_read),
    createdAt: new Date(n.created_at).toISOString(),
  })));
});

// PATCH /notifications/:id/read
router.patch('/:id/read', async (req: Request, res: Response) => {
  await execute(
    'UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?',
    [req.params.id, req.user.userId]
  );
  res.json({ success: true });
});

// POST /notifications/mark-all-read
router.post('/mark-all-read', async (req: Request, res: Response) => {
  await execute('UPDATE notifications SET is_read = 1 WHERE user_id = ?', [req.user.userId]);
  res.json({ success: true });
});

export default router;
