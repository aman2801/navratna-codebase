/**
 * Navratna — Auth Store (Zustand)
 * Handles OTP-based mobile login, token persistence, and session restore.
 */
import { create } from 'zustand';
import { Platform } from 'react-native';
import * as Application from 'expo-application';
import * as SecureStore from '../services/secureStorage';
import { api } from '../services/api';
import { syncPushToken } from '../services/notificationsService';
import type { User, AuthState } from '../types';

const DEVICE_ID_KEY = 'navratna_device_id';

function generateUUID(): string {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        const v = c === 'x' ? r : (r & 0x3) | 0x8;
        return v.toString(16);
    });
}

/**
 * Returns a persistent hardware-bound device identifier.
 * - Android: Application.getAndroidId() — survives app reinstall
 * - iOS: Application.getIosIdForVendorAsync() — persists across updates
 * - Fallback (web/testing): random UUID stored in SecureStore
 */
export async function getDeviceId(): Promise<string> {
    if (Platform.OS === 'android') {
        const androidId = Application.getAndroidId();
        if (androidId) return androidId;
    } else if (Platform.OS === 'ios') {
        const iosId = await Application.getIosIdForVendorAsync();
        if (iosId) return iosId;
    }
    // Fallback for web/testing — use stored random UUID
    let stored = await SecureStore.getItemAsync(DEVICE_ID_KEY);
    if (!stored) {
        stored = generateUUID();
        await SecureStore.setItemAsync(DEVICE_ID_KEY, stored);
    }
    return stored;
}

interface AuthStore extends AuthState {
    // Step 1 of login: request OTP for mobile number
    requestOtp: (mobile: string) => Promise<void>;
    // Step 2 of login: verify OTP and get tokens
    verifyOtp: (mobile: string, otp: string) => Promise<void>;
    // Restore session from secure storage on app start
    restoreSession: () => Promise<void>;
    // Clear session
    logout: () => Promise<void>;
    setLoading: (loading: boolean) => void;
}

export const useAuthStore = create<AuthStore>((set) => ({
    user: null,
    token: null,
    isAuthenticated: false,
    isLoading: false,

    requestOtp: async (mobile: string) => {
        set({ isLoading: true });
        try {
            await api.post('/auth/otp/request', { mobile });
        } finally {
            set({ isLoading: false });
        }
    },

    verifyOtp: async (mobile: string, otp: string) => {
        set({ isLoading: true });
        try {
            const deviceId = await getDeviceId();
            const { data } = await api.post('/auth/otp/verify', { mobile, otp, deviceId });

            // Persist tokens securely
            await SecureStore.setItemAsync('accessToken', data.accessToken);
            await SecureStore.setItemAsync('refreshToken', data.refreshToken);
            await SecureStore.setItemAsync('user', JSON.stringify(data.user));

            const user: User = {
                id: data.user.id,
                employeeId: data.user.employeeId,
                name: data.user.name,
                initials: data.user.initials,
                role: data.user.role,
            };

            set({ user, token: data.accessToken, isAuthenticated: true, isLoading: false });

            // Register push token with backend (best-effort, non-blocking)
            syncPushToken();
        } catch (err) {
            set({ isLoading: false });
            throw err; // Let the screen handle and display the error
        }
    },

    restoreSession: async () => {
        set({ isLoading: true });
        try {
            const [accessToken, userJson] = await Promise.all([
                SecureStore.getItemAsync('accessToken'),
                SecureStore.getItemAsync('user'),
            ]);

            if (!accessToken || !userJson) {
                set({ isLoading: false });
                return;
            }

            const user: User = JSON.parse(userJson);
            set({ user, token: accessToken, isAuthenticated: true, isLoading: false });
        } catch {
            // Corrupted storage — clear and start fresh
            await SecureStore.deleteItemAsync('accessToken');
            await SecureStore.deleteItemAsync('refreshToken');
            await SecureStore.deleteItemAsync('user');
            set({ isLoading: false });
        }
    },

    logout: async () => {
        try {
            const refreshToken = await SecureStore.getItemAsync('refreshToken');
            if (refreshToken) {
                await api.post('/auth/logout', { refreshToken }).catch(() => {}); // best-effort
            }
        } finally {
            await SecureStore.deleteItemAsync('accessToken');
            await SecureStore.deleteItemAsync('refreshToken');
            await SecureStore.deleteItemAsync('user');
            set({ user: null, token: null, isAuthenticated: false });
        }
    },

    setLoading: (loading: boolean) => set({ isLoading: loading }),
}));
