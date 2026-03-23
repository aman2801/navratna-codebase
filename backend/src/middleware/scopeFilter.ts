import type { JwtPayload } from './auth';

interface ScopeFilter {
  /** SQL fragment to AND into WHERE clause — already includes leading AND */
  clause: string;
  /** Bind values for the clause placeholders */
  params: any[];
}

/**
 * Returns a SQL WHERE fragment that restricts a user-scoped query based on role.
 *
 * Usage (assumes users table aliased as `u`):
 *   const scope = getScopeFilter(req.user);
 *   `SELECT ... FROM users u WHERE u.is_active = 1 ${scope.clause}`
 *   params: [...otherParams, ...scope.params]
 *
 * - admin     → no restriction (empty clause, empty params)
 * - manager   → AND u.manager_id = ? (manager's own employee_id)
 * - sales_rep → AND u.id = ?       (safety guard, reps shouldn't hit admin routes)
 */
export function getScopeFilter(user: JwtPayload): ScopeFilter {
  switch (user.role) {
    case 'admin':
      return { clause: '', params: [] };

    case 'manager':
      return { clause: 'AND u.manager_id = ?', params: [user.employeeId] };

    case 'sales_rep':
    default:
      return { clause: 'AND u.id = ?', params: [user.userId] };
  }
}

/**
 * Checks whether a target employee (looked up by id) belongs to the requesting
 * manager's team. Returns true if the actor is admin, or if the target employee's
 * manager_id matches the requesting manager's employee_id.
 *
 * Pass `targetManagerId` as the `manager_id` column value from the target user row.
 */
export function isInManagerScope(user: JwtPayload, targetManagerId: string | null): boolean {
  if (user.role === 'admin') return true;
  if (user.role === 'manager') return targetManagerId === user.employeeId;
  return false;
}
