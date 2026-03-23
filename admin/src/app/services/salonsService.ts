/**
 * Navratna Admin — Salons Service
 */
import { api } from './api';

export interface AdminSalon {
  id: string;
  name: string;
  ownerName: string | null;
  phone: string | null;
  email: string | null;
  address: string;
  city: string | null;
  pinCode: string | null;
  salonType: string | null;
  gpsCoords: string | null;
  isActive: boolean;
  assignedPromoterId: string | null;
  assignedPromoterName: string | null;
  createdAt: string;
}

export interface SalonPayload {
  name: string;
  address: string;
  ownerName?: string;
  phone?: string;
  email?: string;
  city?: string;
  pinCode?: string;
  salonType?: string;
  gpsCoords?: string;
  assignedPromoterId?: string | null;
}

export const salonsService = {
  getAll: (search?: string): Promise<{ data: AdminSalon[] }> =>
    api.get('/salons', { params: search ? { q: search } : undefined }),

  create: (payload: SalonPayload): Promise<{ data: AdminSalon }> =>
    api.post('/salons', payload),

  update: (id: string, payload: Partial<SalonPayload>): Promise<{ data: AdminSalon }> =>
    api.patch(`/salons/${id}`, payload),

  setStatus: (id: string, active: boolean): Promise<{ data: { id: string; active: boolean } }> =>
    api.patch(`/salons/${id}/status`, { active }),

  delete: (id: string): Promise<{ data: { id: string; deleted: boolean } }> =>
    api.delete(`/salons/${id}`),

  getStats: (): Promise<{ data: { salonId: string; totalVisits: number; lastVisitDate: string | null; uniquePromoters: number }[] }> =>
    api.get('/salons/stats'),
};
