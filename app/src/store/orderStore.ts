/**
 * Navratna — Order Store (Zustand)
 * Shared state for the current order so ReviewVisit can display it.
 */
import { create } from 'zustand';
import type { OrderedItem } from '../types';

export type { OrderedItem };

interface OrderStore {
    items: OrderedItem[];
    setItems: (items: OrderedItem[]) => void;
    clearOrder: () => void;
    totalItems: () => number;
    totalPrice: () => number;
}

export const useOrderStore = create<OrderStore>((set, get) => ({
    items: [],
    setItems: (items) => set({ items }),
    clearOrder: () => set({ items: [] }),
    totalItems: () => get().items.reduce((sum, i) => sum + i.qty, 0),
    totalPrice: () => get().items.reduce((sum, i) => sum + i.price * i.qty, 0),
}));
