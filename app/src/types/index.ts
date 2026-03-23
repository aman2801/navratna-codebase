/**
 * Navratna — Shared TypeScript Types
 */

// Visit status
export type VisitStatus = 'assigned' | 'in_progress' | 'completed' | 'synced' | 'pending' | 'failed' | 'incomplete';

// Salon
export interface Salon {
    id: string;
    name: string;
    address: string;
    ownerName?: string;
    phone?: string;
    pinCode?: string;
    salonType?: string;
    gpsCoords?: string;
    email?: string;
    createdAt?: string;
    createdBy?: string;
    isActive?: boolean;
}

// Visit
export interface Visit {
    id: string;
    salonId: string;
    salonName: string;
    address: string;
    status: VisitStatus;
    date: string;
    startTime?: string;
    endTime?: string;
    duration?: string;
    gpsCoords?: string;
    gpsAccuracy?: number;
    photos: VisitPhoto[];
    notes?: string;
    orderId?: string;
    syncedAt?: string;
}

// Photo
export type PhotoType = 'storefront' | 'inside_salon' | 'activity' | 'additional';

export interface VisitPhoto {
    uri: string;                // Local file URI (compressed)
    photoType: PhotoType;
    gpsLat: number;
    gpsLng: number;
    gpsAccuracy: number;        // meters
    capturedAt: string;         // ISO timestamp
    deviceId: string;
    uploaded: boolean;          // false until synced to server
    serverUri?: string;         // populated after successful upload
}

// Product
export interface Product {
    id: string;
    name: string;
    sku: string;
    category: string;
    price: number;
    stock: number;
    isFree: boolean;
}

// Order — API payload item (sent to server on sync)
export interface OrderItem {
    productId: string;
    productName: string;
    sku: string;
    price: number;
    quantity: number;
}

// Order — UI display item (used in order store / review screen)
export interface OrderedItem {
    id: string;
    name: string;
    brand: string;
    price: number;
    unit: string;
    icon: string;
    qty: number;
}

export interface Order {
    id: string;
    salonId: string;
    salonName: string;
    items: OrderItem[];
    total: number;
    createdAt: string;
    syncedAt?: string;
}

// User / Auth
export interface User {
    id: string;
    employeeId: string;
    name: string;
    initials: string;
    role: string;
}

export interface AuthState {
    user: User | null;
    token: string | null;
    isAuthenticated: boolean;
    isLoading: boolean;
}

// Daily Progress
export interface DailyProgress {
    date: string;
    target: number;
    done: number;
    left: number;
}

// Check-in
export interface CheckInState {
    isCheckedIn: boolean;
    checkedInAt?: string;
    gpsCoords?: string;
    gpsAccuracy?: number;
    location?: { latitude: number; longitude: number };
    timestamp?: string;
}

// Sync
export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'error';

export interface SyncQueueItem {
    id: string;
    type: 'visit' | 'salon' | 'order' | 'photo';
    data: unknown;
    createdAt: string;
    retryCount: number;
    lastError?: string;
}
