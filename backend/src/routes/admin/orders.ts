import { Router, Request, Response } from 'express';
import { query, queryOne, execute } from '../../db';
import { getScopeFilter } from '../../middleware/scopeFilter';

const router = Router();

// GET /admin/orders?limit=&offset=&status=
router.get('/', async (req: Request, res: Response) => {
  const limit = Math.min(Number(req.query.limit) || 20, 100);
  const offset = Number(req.query.offset) || 0;
  const status = req.query.status as string | undefined;
  const scope  = getScopeFilter(req.user);

  // scope.clause uses `u` alias; users already joined below
  const conditions: string[] = [];
  const params: any[] = [];

  if (status) { conditions.push('o.status = ?'); params.push(status); }
  if (scope.clause) { conditions.push(scope.clause.replace(/^AND /, '')); params.push(...scope.params); }

  const whereClause = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';

  const rows = await query(
    `SELECT o.*, s.name AS salon_name, s.address, u.name AS promoter_name, u.employee_id
     FROM orders o
     JOIN salons s ON s.id = o.salon_id
     JOIN users u ON u.id = o.user_id
     ${whereClause}
     ORDER BY o.created_at DESC
     LIMIT ${Number(limit)} OFFSET ${Number(offset)}`,
    [...params]
  );

  const orders = await Promise.all(rows.map(async (o: any) => {
    const items = await query(
      'SELECT * FROM order_items WHERE order_id = ?',
      [o.id]
    );
    return {
      id: o.id,
      salonId: o.salon_id,
      salonName: o.salon_name,
      address: o.address,
      promoterName: o.promoter_name,
      employeeId: o.employee_id,
      status: o.status ?? 'placed',
      total: Number(o.total),
      createdAt: new Date(o.created_at).toISOString(),
      items: (items as any[]).map((i) => ({
        productId: i.product_id,
        productName: i.product_name,
        sku: i.sku,
        price: Number(i.price),
        quantity: i.quantity,
      })),
    };
  }));

  res.json(orders);
});

// PATCH /admin/orders/:id/status
router.patch('/:id/status', async (req: Request, res: Response) => {
  const { status } = req.body;
  const valid = ['placed', 'confirmed', 'fulfilled', 'cancelled'];
  if (!status || !valid.includes(status)) {
    res.status(400).json({ error: `status must be one of: ${valid.join(', ')}` });
    return;
  }

  const order = await queryOne('SELECT id, status AS current_status FROM orders WHERE id = ?', [req.params.id]) as { id: string; current_status: string } | null;
  if (!order) { res.status(404).json({ error: 'Order not found' }); return; }

  // Restore stock when cancelling an order (only if not already cancelled)
  if (status === 'cancelled' && order.current_status !== 'cancelled') {
    const orderItems = await query(
      'SELECT product_id, quantity FROM order_items WHERE order_id = ?',
      [req.params.id]
    ) as { product_id: string; quantity: number }[];
    for (const oi of orderItems) {
      await execute(
        'UPDATE products SET stock = stock + ? WHERE id = ?',
        [oi.quantity, oi.product_id]
      );
    }
  }

  await execute('UPDATE orders SET status = ?, updated_at = NOW() WHERE id = ?', [status, req.params.id]);
  res.json({ id: req.params.id, status });
});

export default router;
