import { Router, Request, Response } from 'express';
import { auth } from '../middleware/auth';
import { execute, query, queryOne, pool } from '../db';
import { v4 as uuidv4 } from 'uuid';
import { checkRequiredPhotos, runFraudDetection } from '../services/fraudDetection';
import { getTodayIST } from '../utils/dateUtils';

const router = Router();
router.use(auth);

// POST /sync — bulk offline sync endpoint
router.post('/', async (req: Request, res: Response) => {
  const { items } = req.body;
  if (!Array.isArray(items) || items.length === 0) {
    res.status(400).json({ error: 'items array required' }); return;
  }

  const results: Array<{ id: string; success: boolean; error?: string; serverId?: string }> = [];

  for (const item of items) {
    try {
      const { id: clientId, type, data } = item;
      const serverId: string = data.id || uuidv4();

      switch (type) {
        case 'salon': {
          const exists = await queryOne('SELECT id FROM salons WHERE id = ?', [data.id]);
          if (!exists) {
            await execute(
              `INSERT INTO salons (id, name, owner_name, phone, address, pin_code, salon_type, gps_coords, created_by)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [serverId, data.name, data.ownerName || null, data.phone || null,
               data.address, data.pinCode || null, data.salonType || null,
               data.gpsCoords || null, req.user.userId]
            );
          }
          results.push({ id: clientId, success: true, serverId });
          break;
        }
        case 'visit': {
          // ── Immutability guard: reject updates to already-synced/completed visits ──
          const existingVisit = await queryOne(
            'SELECT status, synced_at FROM visits WHERE id = ?', [serverId]
          ) as { status: string; synced_at: Date | null } | null;

          if (existingVisit && (existingVisit.status === 'synced' || existingVisit.status === 'completed')) {
            results.push({ id: clientId, success: false, error: 'VISIT_LOCKED' });
            break;
          }

          const visitDate = data.date || getTodayIST();
          let durationMin: number | null = null;
          if (data.startTime && data.endTime) {
            durationMin = Math.round((new Date(data.endTime).getTime() - new Date(data.startTime).getTime()) / 60000);
          }

          const incomingStatus = data.status || 'synced';
          const isCompletion = incomingStatus === 'completed' || incomingStatus === 'synced';

          // ── Fraud detection & photo validation for completed/synced visits ────────
          let validationFlags: string[] = [];
          let fraudScore = 0;

          if (isCompletion) {
            // Check required photo types
            const missingTypes = await checkRequiredPhotos(serverId);
            if (missingTypes.length > 0) {
              validationFlags.push(...missingTypes.map(t => `missing_photo_${t}`));
              fraudScore += missingTypes.length * 15;
            }

            // Run full fraud detection pipeline
            const fraudResult = await runFraudDetection({
              visitId: serverId,
              userId: req.user.userId,
              gpsCoords: data.gpsCoords,
              gpsAccuracy: data.gpsAccuracy,
              startTime: data.startTime,
            });
            // Merge flags (avoid duplicates from missing_photo checks already in fraud pipeline)
            for (const flag of fraudResult.flags) {
              if (!validationFlags.includes(flag)) validationFlags.push(flag);
            }
            fraudScore = Math.max(fraudScore, fraudResult.score);
          }

          const syncedAt = isCompletion ? new Date() : null;

          await execute(
            `INSERT INTO visits (id, salon_id, user_id, status, visit_date, start_time, end_time,
                                  duration_min, gps_coords, gps_accuracy, notes, synced_at,
                                  validation_flags, fraud_score)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
               status = VALUES(status), end_time = VALUES(end_time), duration_min = VALUES(duration_min),
               gps_coords = VALUES(gps_coords), gps_accuracy = VALUES(gps_accuracy),
               notes = VALUES(notes), synced_at = VALUES(synced_at), updated_at = NOW(),
               validation_flags = IF(VALUES(validation_flags) IS NOT NULL, VALUES(validation_flags), validation_flags),
               fraud_score = GREATEST(fraud_score, VALUES(fraud_score))`,
            [serverId, data.salonId, req.user.userId, isCompletion ? 'synced' : incomingStatus,
             visitDate, data.startTime || null, data.endTime || null, durationMin,
             data.gpsCoords || null, data.gpsAccuracy || null, data.notes || null, syncedAt,
             validationFlags.length ? JSON.stringify(validationFlags) : null, fraudScore]
          );
          results.push({ id: clientId, success: true, serverId });
          break;
        }
        case 'order': {
          const orderItems = data.items || [];
          if (orderItems.length === 0) {
            results.push({ id: clientId, success: false, error: 'Order must have at least one item' });
            break;
          }

          // Server-side price lookup
          const productIds = orderItems.map((i: any) => i.productId);
          const placeholders = productIds.map(() => '?').join(',');
          const products = await query(
            `SELECT id, name, sku, price FROM products WHERE id IN (${placeholders})`,
            productIds
          ) as { id: string; name: string; sku: string; price: number }[];
          const productMap = new Map(products.map((p: any) => [p.id, p]));

          const invalidIds = productIds.filter((pid: string) => !productMap.has(pid));
          if (invalidIds.length > 0) {
            results.push({ id: clientId, success: false, error: `Invalid product IDs: ${invalidIds.join(', ')}` });
            break;
          }

          const total = orderItems.reduce((s: number, i: any) => {
            const product = productMap.get(i.productId)!;
            return s + (Number(product.price) * i.quantity);
          }, 0);

          // Use transaction for stock validation + decrement
          const conn = await pool.getConnection();
          try {
            await conn.beginTransaction();

            // Stock validation with row locks
            let stockError: string | null = null;
            for (const oi of orderItems) {
              const [stockRows]: any = await conn.execute(
                'SELECT stock, name FROM products WHERE id = ? FOR UPDATE',
                [oi.productId]
              );
              if (stockRows[0].stock < oi.quantity) {
                stockError = `Insufficient stock for ${stockRows[0].name}: requested ${oi.quantity}, available ${stockRows[0].stock}`;
                break;
              }
            }
            if (stockError) {
              await conn.rollback();
              results.push({ id: clientId, success: false, error: stockError });
              break;
            }

            await conn.execute(
              `INSERT INTO orders (id, salon_id, user_id, total, synced_at)
               VALUES (?, ?, ?, ?, NOW())
               ON DUPLICATE KEY UPDATE total = VALUES(total), synced_at = NOW(), updated_at = NOW()`,
              [serverId, data.salonId, req.user.userId, total]
            );
            await conn.execute('DELETE FROM order_items WHERE order_id = ?', [serverId]);
            for (const oi of orderItems) {
              const product = productMap.get(oi.productId)!;
              await conn.execute(
                'INSERT INTO order_items (id, order_id, product_id, product_name, sku, price, quantity) VALUES (?,?,?,?,?,?,?)',
                [uuidv4(), serverId, oi.productId, product.name, product.sku, Number(product.price), oi.quantity]
              );
            }

            // Decrement stock
            for (const oi of orderItems) {
              await conn.execute(
                'UPDATE products SET stock = stock - ? WHERE id = ?',
                [oi.quantity, oi.productId]
              );
            }

            await conn.commit();
          } catch (err) {
            await conn.rollback();
            throw err;
          } finally {
            conn.release();
          }

          results.push({ id: clientId, success: true, serverId });
          break;
        }
        default:
          results.push({ id: item.id, success: false, error: `Unknown type: ${type}` });
      }
    } catch (err: any) {
      results.push({ id: item.id, success: false, error: err.message });
    }
  }

  const allOk = results.every((r) => r.success);
  res.status(allOk ? 200 : 207).json({ results });
});

export default router;
