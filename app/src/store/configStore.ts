/**
 * Navratna — App Config Store (Zustand)
 * Loads server-driven config from GET /config/mobile.
 * Falls back to AsyncStorage cache (24h TTL) then hardcoded defaults.
 */
import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from '../services/api';

const STORAGE_KEY = '@navratna/app_config';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;   // 24 hours
const BG_REFRESH_AGE_MS = 60 * 60 * 1000;   // 1 hour — trigger background refresh

interface AppConfig {
  gpsAccuracyThresholdM: number;
  gpsMismatchThresholdM: number;
  duplicateHashThreshold: number;
  maxTravelSpeedKmh: number;
  requiredPhotoCount: number;
  requiredPhotoTypes: string[];
  optionalPhotoTypes: string[];
  salonTypes: string[];
  productCategories: string[];
  lateThresholdTime: string;
  maxOfflineQueueSize: number;
  incompleteVisitTimeoutHours: number;
  isLoaded: boolean;
}

interface ConfigStore extends AppConfig {
  loadConfig: () => Promise<void>;
}

const DEFAULTS: Omit<AppConfig, 'isLoaded'> = {
  gpsAccuracyThresholdM: 30,
  gpsMismatchThresholdM: 100,
  duplicateHashThreshold: 10,
  maxTravelSpeedKmh: 40,
  requiredPhotoCount: 3,
  requiredPhotoTypes: ['storefront', 'inside_salon', 'activity'],
  optionalPhotoTypes: ['additional'],
  salonTypes: ['Hair Salon', 'Beauty Parlour', 'Unisex Salon', 'Spa & Salon', 'Barber Shop'],
  productCategories: ['oil', 'display', 'marketing'],
  lateThresholdTime: '09:30',
  maxOfflineQueueSize: 50,
  incompleteVisitTimeoutHours: 4,
};

function mapServerConfig(raw: Record<string, any>): Omit<AppConfig, 'isLoaded'> {
  return {
    gpsAccuracyThresholdM:       raw.gps_accuracy_threshold_m       ?? DEFAULTS.gpsAccuracyThresholdM,
    gpsMismatchThresholdM:       raw.gps_mismatch_threshold_m       ?? DEFAULTS.gpsMismatchThresholdM,
    duplicateHashThreshold:      raw.duplicate_hash_threshold        ?? DEFAULTS.duplicateHashThreshold,
    maxTravelSpeedKmh:           raw.max_travel_speed_kmh            ?? DEFAULTS.maxTravelSpeedKmh,
    requiredPhotoCount:          raw.required_photo_count            ?? DEFAULTS.requiredPhotoCount,
    requiredPhotoTypes:          raw.required_photo_types            ?? DEFAULTS.requiredPhotoTypes,
    optionalPhotoTypes:          raw.optional_photo_types            ?? DEFAULTS.optionalPhotoTypes,
    salonTypes:                  raw.salon_types                     ?? DEFAULTS.salonTypes,
    productCategories:           raw.product_categories              ?? DEFAULTS.productCategories,
    lateThresholdTime:           raw.late_threshold_time             ?? DEFAULTS.lateThresholdTime,
    maxOfflineQueueSize:         raw.max_offline_queue_size          ?? DEFAULTS.maxOfflineQueueSize,
    incompleteVisitTimeoutHours: raw.incomplete_visit_timeout_hours  ?? DEFAULTS.incompleteVisitTimeoutHours,
  };
}

async function fetchAndCache(): Promise<Omit<AppConfig, 'isLoaded'> | null> {
  try {
    const { data } = await api.get('/config/mobile');
    const mapped = mapServerConfig(data);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ ...mapped, fetchedAt: Date.now() }));
    return mapped;
  } catch {
    return null;
  }
}

export const useConfigStore = create<ConfigStore>((set) => ({
  ...DEFAULTS,
  isLoaded: false,

  loadConfig: async () => {
    // 1. Load cache immediately so UI isn't blocked
    let cachedConfig: Record<string, any> | null = null;
    try {
      const cached = await AsyncStorage.getItem(STORAGE_KEY);
      if (cached) {
        const { fetchedAt, ...configValues } = JSON.parse(cached);
        cachedConfig = configValues;
        set({ ...configValues, isLoaded: true });
      }
    } catch {
      // Cache read failed — continue
    }

    // 2. Always fetch fresh config from server (ensures admin changes take effect immediately)
    const fresh = await fetchAndCache();
    if (fresh) {
      set({ ...fresh, isLoaded: true });
      return;
    }

    // 3. If fetch failed and we had no cache, use hardcoded defaults
    if (!cachedConfig) {
      set({ ...DEFAULTS, isLoaded: true });
    }
  },
}));
