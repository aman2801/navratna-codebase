/**
 * Navratna — Orders API Service
 */
import { api } from './api';
import type { Order } from '../types';

export interface CreateOrderPayload {
  salonId: string;
  visitId?: string;
  items: Array<{
    productId: string;
    productName: string;
    sku: string;
    price: number;
    quantity: number;
  }>;
}

export const ordersApi = {
  getAll: (params?: { limit?: number; offset?: number }): Promise<{ data: Order[] }> =>
    api.get('/orders', { params }),

  create: (payload: CreateOrderPayload): Promise<{ data: Order }> =>
    api.post('/orders', payload),
};
