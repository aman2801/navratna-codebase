/**
 * Navratna — Sync Service
 * NetInfo-driven sync queue with AsyncStorage persistence.
 * Initialise once from App root with initSyncService().
 */
import { create } from 'zustand';
import NetInfo from '@react-native-community/netinfo';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system';
import { visitsApi } from './visitsApi';
import { salonsApi } from './salonsApi';
import { ordersApi } from './ordersApi';

const QUEUE_KEY = '@navratna/sync_queue';
const MAX_FAILED_AGE_MS = 24 * 60 * 60 * 1000; // 24 hours
const MAX_RETRY_COUNT = 5;

/** Remove synced items and stale permanently-failed items from the queue. */
function purgeQueue(queue: SyncItem[]): SyncItem[] {
    const now = Date.now();
    return queue.filter((item) => {
        if (item.status === 'synced') return false;
        if (item.status === 'failed' && item.retryCount >= MAX_RETRY_COUNT && (now - item.createdAt) > MAX_FAILED_AGE_MS) return false;
        return true;
    });
}

export interface SyncItem {
    id: string;
    type: 'visit' | 'photo' | 'salon' | 'order';
    data: any;
    createdAt: number;
    retryCount: number;
    status: 'pending' | 'syncing' | 'failed' | 'synced';
    lastError?: string;
}

interface SyncState {
    queue: SyncItem[];
    isSyncing: boolean;
    lastSyncAt: number | null;
    isOnline: boolean;

    // Actions
    addToQueue: (type: SyncItem['type'], data: any) => Promise<void>;
    processQueue: () => Promise<void>;
    markSynced: (id: string) => void;
    markFailed: (id: string) => void;
    markPermanentlyFailed: (id: string, reason: string) => void;
    setOnlineStatus: (isOnline: boolean) => void;
    getPendingCount: () => number;
    loadPersistedQueue: () => Promise<void>;
}

export const useSyncStore = create<SyncState>((set, get) => ({
    queue: [],
    isSyncing: false,
    lastSyncAt: null,
    isOnline: true,

    loadPersistedQueue: async () => {
        try {
            const raw = await AsyncStorage.getItem(QUEUE_KEY);
            if (raw) {
                const saved: SyncItem[] = JSON.parse(raw);
                // Reset syncing→pending on startup (interrupted sync)
                const reset = saved.map((i) =>
                    i.status === 'syncing' ? { ...i, status: 'pending' as const } : i
                );
                // Purge synced + stale failed items on restore
                const active = purgeQueue(reset);
                set({ queue: active });
                if (active.length !== saved.length) {
                    AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(active)).catch(() => {});
                }
            }
        } catch { /* corrupt data — start fresh */ }
    },

    addToQueue: async (type, data) => {
        const item: SyncItem = {
            id: `sync_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            type,
            data,
            createdAt: Date.now(),
            retryCount: 0,
            status: 'pending',
        };
        set((state) => {
            const next = [...state.queue, item];
            AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(next)).catch(() => {});
            return { queue: next };
        });

        if (get().isOnline) {
            get().processQueue();
        }
    },

    processQueue: async () => {
        const { queue, isSyncing, isOnline } = get();
        if (isSyncing || !isOnline) return;

        const pendingItems = queue.filter(
            (i) => (i.status === 'pending' || i.status === 'failed') && i.retryCount < 5
        );
        if (pendingItems.length === 0) return;

        set({ isSyncing: true });

        for (const item of pendingItems) {
            set((state) => ({
                queue: state.queue.map((i) =>
                    i.id === item.id ? { ...i, status: 'syncing' as const } : i
                ),
            }));

            try {
                await syncItem(item);
                get().markSynced(item.id);
            } catch (err: any) {
                // VISIT_LOCKED: the visit is already synced on the server — discard from queue
                const status = err?.response?.status;
                const errCode = err?.response?.data?.error;
                if ((status === 400 || status === 423) && errCode === 'VISIT_LOCKED') {
                    get().markSynced(item.id); // treat as successfully handled — no retry
                } else if (err?.permanent) {
                    // Permanent failure (e.g. local file deleted) — stop retrying
                    get().markPermanentlyFailed(item.id, err.message);
                } else {
                    get().markFailed(item.id);
                }
            }
        }

        set((state) => {
            const next = purgeQueue(state.queue);
            AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(next)).catch(() => {});
            return { queue: next, isSyncing: false, lastSyncAt: Date.now() };
        });
    },

    markSynced: (id) => {
        set((state) => {
            const next = state.queue.map((i) =>
                i.id === id ? { ...i, status: 'synced' as const } : i
            );
            AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(next)).catch(() => {});
            return { queue: next };
        });
    },

    markFailed: (id) => {
        set((state) => {
            const next = state.queue.map((i) =>
                i.id === id
                    ? { ...i, status: 'failed' as const, retryCount: i.retryCount + 1 }
                    : i
            );
            AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(next)).catch(() => {});
            return { queue: next };
        });
    },

    markPermanentlyFailed: (id, reason) => {
        set((state) => {
            const next = state.queue.map((i) =>
                i.id === id
                    ? { ...i, status: 'failed' as const, retryCount: 999, lastError: reason }
                    : i
            );
            AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(next)).catch(() => {});
            return { queue: next };
        });
    },

    setOnlineStatus: (isOnline) => {
        set({ isOnline });
        if (isOnline) get().processQueue();
    },

    getPendingCount: () =>
        get().queue.filter((i) => i.status === 'pending' || i.status === 'failed').length,
}));

/** Dispatch a single SyncItem to the real API. */
async function syncItem(item: SyncItem): Promise<void> {
    switch (item.type) {
        case 'visit':
            await visitsApi.createOrUpdate(item.data);
            break;
        case 'salon':
            await salonsApi.create(item.data);
            break;
        case 'order':
            await ordersApi.create(item.data);
            break;
        case 'photo': {
            const { localUri, visitId, photoType, gpsCoords, gpsAccuracy, timestamp, deviceId, userId } = item.data;
            // Check if the local file still exists (temp camera files may be cleaned up)
            const fileInfo = await FileSystem.getInfoAsync(localUri);
            if (!fileInfo.exists) {
                throw Object.assign(new Error('File no longer exists'), { permanent: true });
            }
            const photo = {
                uri: localUri,
                photoType,
                gpsLat: gpsCoords ? parseFloat(gpsCoords.split(',')[0]) : 0,
                gpsLng: gpsCoords ? parseFloat(gpsCoords.split(',')[1]) : 0,
                gpsAccuracy: gpsAccuracy ?? 999,
                capturedAt: timestamp ?? new Date().toISOString(),
                deviceId: deviceId ?? 'unknown',
                uploaded: false,
            };
            await visitsApi.uploadPhoto(visitId, photo);
            break;
        }
        default:
            console.warn(`[SyncService] Unknown sync item type: ${(item as any).type}`);
            throw new Error(`Unknown sync type: ${(item as any).type}`);
    }
}

/** Call once from App root. Sets up NetInfo listener + loads persisted queue. */
export function initSyncService(): () => void {
    const { loadPersistedQueue, setOnlineStatus, processQueue } = useSyncStore.getState();

    loadPersistedQueue().then(() => processQueue());

    const unsubscribe = NetInfo.addEventListener((state) => {
        const online = state.isConnected === true && state.isInternetReachable !== false;
        setOnlineStatus(online);
    });

    return unsubscribe;
}
