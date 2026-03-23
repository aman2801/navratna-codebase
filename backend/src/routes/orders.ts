import { Router, Request, Response } from 'express';
import { auth } from '../middleware/auth';
import { query, queryOne, execute, pool } from '../db';
import { v4 as uuidv4 } from 'uuid';

const router = Router();
router.use(auth);

async function getOrderWithItems(orderId: string, userId: string) {
  const order = await queryOne(
    `SELECT o.*, s.name AS salon_name FROM orders o
     JOIN salons s ON s.id = o.salon_id
     WHERE o.id = ? AND o.user_id = ?`,
    [orderId, userId]
  );
  if (!order) return null;

  const items = await query('SELECT * FROM order_items WHERE order_id = ?', [orderId]);
  return {
    id: order.id, salonId: order.salon_id, salonName: order.salon_name,
    total: Number(order.total),
    createdAt: new Date(order.created_at).toISOString(),
    syncedAt: order.synced_at ? new Date(order.synced_at).toISOString() : undefined,
    items: items.map((i: any) => ({
      productId: i.product_id, productName: i.product_name,
      sku: i.sku, price: Number(i.price), quantity: i.quantity,
    })),
  };
}

// GET /orders
router.get('/', async (req: Request, res: Response) => {
  const uid    = req.user.userId;
  const limit  = Math.min(Number(req.query.limit) || 20, 100);
  const offset = Number(req.query.offset) || 0;

  const rows = await query(
    `SELECT o.id FROM orders o WHERE o.user_id = ? ORDER BY o.created_at DESC LIMIT ${Number(limit)} OFFSET ${Number(offset)}`,
    [uid]
  );
  const orders = await Promise.all(rows.map((r: any) => getOrderWithItems(r.id, uid)));
  res.json(orders.filter(Boolean));
});

// POST /orders
router.post('/', async (req: Request, res: Response) => {
  const { id, salonId, items, visitId } = req.body;
  if (!salonId || !items?.length) {
    res.status(400).json({ error: 'salonId and items required' }); return;
  }

  const orderId = id || uuidv4();

  // Server-side price lookup: fetch real prices from products table
  const productIds = items.map((i: any) => i.productId);
  const placeholders = productIds.map(() => '?').join(',');
  const products = await query(
    `SELECT id, name, sku, price FROM products WHERE id IN (${placeholders})`,
    productIds
  ) as { id: string; name: string; sku: string; price: number }[];
  const productMap = new Map(products.map(p => [p.id, p]));

  const invalidIds = productIds.filter((pid: string) => !productMap.has(pid));
  if (invalidIds.length > 0) {
    res.status(400).json({ error: `Invalid product IDs: ${invalidIds.join(', ')}` });
    return;
  }

  const total = items.reduce((sum: number, i: any) => {
    const product = productMap.get(i.productId)!;
    return sum + (Number(product.price) * i.quantity);
  }, 0);

  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    // ── Stock validation (FOR UPDATE locks rows to prevent race conditions) ──
    for (const item of items) {
      const [stockRows]: any = await conn.execute(
        'SELECT stock, name FROM products WHERE id = ? FOR UPDATE',
        [item.productId]
      );
      if (stockRows.length === 0) {
        await conn.rollback();
        res.status(400).json({ error: 'PRODUCT_NOT_FOUND', message: `Product ${item.productId} not found` });
        return;
      }
      if (stockRows[0].stock < item.quantity) {
        await conn.rollback();
        res.status(400).json({
          error: 'INSUFFICIENT_STOCK',
          message: `Insufficient stock for ${stockRows[0].name}: requested ${item.quantity}, available ${stockRows[0].stock}`,
        });
        return;
      }
    }

    await conn.execute(
      `INSERT INTO orders (id, salon_id, user_id, total, synced_at)
       VALUES (?, ?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE total = VALUES(total), updated_at = NOW()`,
      [orderId, salonId, req.user.userId, total]
    );
    await conn.execute('DELETE FROM order_items WHERE order_id = ?', [orderId]);
    for (const item of items) {
      const product = productMap.get(item.productId)!;
      await conn.execute(
        'INSERT INTO order_items (id, order_id, product_id, product_name, sku, price, quantity) VALUES (?,?,?,?,?,?,?)',
        [uuidv4(), orderId, item.productId, product.name, product.sku, Number(product.price), item.quantity]
      );
    }

    // ── Decrement stock ─────────────────────────────────────────────────────
    for (const item of items) {
      await conn.execute(
        'UPDATE products SET stock = stock - ? WHERE id = ?',
        [item.quantity, item.productId]
      );
    }

    if (visitId) {
      await conn.execute('UPDATE visits SET order_id = ? WHERE id = ? AND user_id = ?',
        [orderId, visitId, req.user.userId]);
    }
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }

  const saved = await getOrderWithItems(orderId, req.user.userId);
  res.status(201).json(saved);
});

export default router;
