/**
 * Navratna Admin — Promoters Service (employees/sales_reps)
 */
import { api } from './api';

export interface Promoter {
  id: string;
  employeeId: string;
  name: string;
  initials: string;
  role: string;
  phone: string | null;
  email: string | null;
  territory: string | null;
  dailyTarget: number;
  isActive: boolean;
  createdAt?: string;
  managerId?: string | null;
}

export interface PromoterStats {
  mtdVisits: number;
  mtdTarget: number;
  completionRate: number;
  totalSalons: number;
  avgDurationMin: number;
  lastActiveDate: string | null;
  joinDate: string | null;
  recentVisits: Array<{
    id: string;
    salonName: string;
    visitDate: string;
    status: string;
    photoCount: number;
  }>;
  weeklyData: Array<{
    day: string;
    date: string;
    visits: number;
  }>;
}

export interface BulkPromoterStats {
  userId: string;
  mtdVisits: number;
  mtdTarget: number;
  completionRate: number;
  totalSalons: number;
  avgDurationMin: number;
  lastActiveDate: string | null;
  joinDate: string | null;
}

export interface CreatePromoterPayload {
  name: string;
  employeeId?: string;
  phone?: string;
  email?: string;
  territory?: string;
  dailyTarget?: number;
  password?: string;
  role?: string;
}

export const promotersService = {
  getAll: (role?: string): Promise<{ data: Promoter[] }> =>
    api.get('/admin/employees', { params: role ? { role } : undefined }),

  create: (payload: CreatePromoterPayload): Promise<{ data: Promoter }> =>
    api.post('/admin/employees', payload),

  update: (id: string, payload: Partial<CreatePromoterPayload & { isActive: boolean }>): Promise<{ data: Promoter }> =>
    api.patch(`/admin/employees/${id}`, payload),

  deactivate: (id: string): Promise<void> =>
    api.delete(`/admin/employees/${id}`),

  resetDevice: (id: string): Promise<void> =>
    api.post(`/admin/employees/${id}/reset-device`),

  getStats: (id: string): Promise<{ data: PromoterStats }> =>
    api.get(`/admin/employees/${id}/stats`),

  getAllStats: (): Promise<{ data: BulkPromoterStats[] }> =>
    api.get('/admin/employees/stats'),
};
