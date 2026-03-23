import { execute } from './db';
import { v4 as uuidv4 } from 'uuid';

/**
 * Write a record to the audit_logs table.
 * Non-blocking — errors are swallowed to avoid breaking primary operations.
 */
export function auditLog(opts: {
  actorId: string;
  actorRole: string;
  action: string;
  targetType?: string;
  targetId?: string;
  details?: Record<string, unknown>;
  ipAddress?: string;
}): void {
  execute(
    `INSERT INTO audit_logs (id, actor_id, actor_role, action, target_type, target_id, details, ip_address)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      uuidv4(),
      opts.actorId,
      opts.actorRole,
      opts.action,
      opts.targetType ?? null,
      opts.targetId ?? null,
      opts.details ? JSON.stringify(opts.details) : null,
      opts.ipAddress ?? null,
    ]
  ).catch(() => {});
}
