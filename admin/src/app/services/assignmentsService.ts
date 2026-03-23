/**
 * Navratna Admin — Assignments Service
 */
import { api } from './api';

export interface Assignment {
  id: string;
  userId: string;
  userName: string;
  salonId: string;
  salonName: string;
  assignedDate: string;
  visitId: string | null;
  status: string | null;
}

export const assignmentsService = {
  getByDate: (date: string, userId?: string): Promise<{ data: Assignment[] }> =>
    api.get('/admin/assignments', { params: { date, ...(userId ? { userId } : {}) } }),

  create: (payload: { userId: string; salonIds: string[]; date: string }): Promise<{ data: any }> =>
    api.post('/admin/assignments', payload),

  delete: (id: string): Promise<void> =>
    api.delete(`/admin/assignments/${id}`),
};
