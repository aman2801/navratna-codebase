/**
 * Navratna — Products API Service
 */
import { api } from './api';
import type { Product } from '../types';

export const productsApi = {
  getAll: (category?: string): Promise<{ data: Product[] }> =>
    api.get('/products', { params: category ? { category } : undefined }),
};
