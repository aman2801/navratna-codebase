/**
 * Navratna Admin — Visits Service
 */
import { api } from './api';
import type { AdminVisit } from './dashboardService';

export interface CreateVisitPayload {
  userId: string;
  salonId: string;
  date?: string;
  status?: string;
  notes?: string;
}

export const visitsService = {
  create: (payload: CreateVisitPayload): Promise<{ data: AdminVisit }> =>
    api.post('/admin/dashboard/visits', payload),

  updateStatus: (id: string, status: string, notes?: string): Promise<{ data: { id: string; updated: boolean } }> =>
    api.patch(`/admin/dashboard/visits/${id}`, { status, ...(notes !== undefined ? { notes } : {}) }),
};
