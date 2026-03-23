import { Router, Request, Response } from 'express';
import { auth } from '../middleware/auth';
import { query } from '../db';

const router = Router();
router.use(auth);

// GET /products
router.get('/', async (req: Request, res: Response) => {
  const cat = req.query.category as string | undefined;
  const rows = cat
    ? await query('SELECT * FROM products WHERE is_active = 1 AND category = ? ORDER BY name', [cat])
    : await query('SELECT * FROM products WHERE is_active = 1 ORDER BY category, name');

  res.json(rows.map((p: any) => ({
    id: p.id, name: p.name, sku: p.sku, brand: p.brand, unit: p.unit,
    category: p.category, price: Number(p.price), stock: p.stock,
    isFree: Boolean(p.is_free), icon: p.icon,
  })));
});

export default router;
