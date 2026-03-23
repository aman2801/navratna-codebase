/**
 * Navratna — Salons API Service
 */
import { api } from './api';
import type { Salon } from '../types';

export const salonsApi = {
  getAll: (search?: string): Promise<{ data: Salon[] }> =>
    api.get('/salons', { params: search ? { q: search } : undefined }),

  getById: (id: string): Promise<{ data: Salon }> =>
    api.get(`/salons/${id}`),

  create: (salon: Partial<Salon>): Promise<{ data: Salon }> =>
    api.post('/salons', salon),
};
