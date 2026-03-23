/**
 * Navratna Admin — Orders Service
 */
import { api } from './api';

export interface AdminOrderItem {
  productId: string;
  productName: string;
  sku: string;
  price: number;
  quantity: number;
}

export interface AdminOrder {
  id: string;
  salonId: string;
  salonName: string;
  address: string;
  promoterName: string;
  employeeId: string;
  status: 'placed' | 'confirmed' | 'fulfilled' | 'cancelled';
  total: number;
  createdAt: string;
  items: AdminOrderItem[];
}

export const ordersService = {
  getAll: (params?: { limit?: number; offset?: number; status?: string }): Promise<{ data: AdminOrder[] }> =>
    api.get('/admin/orders', { params }),

  updateStatus: (id: string, status: AdminOrder['status']): Promise<{ data: { id: string; status: string } }> =>
    api.patch(`/admin/orders/${id}/status`, { status }),
};
