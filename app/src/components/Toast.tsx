/**
 * Navratna — Toast Component
 * Lightweight toast notifications (success, error, info).
 */
import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Typography, Spacing, BorderRadius, Shadows } from '../theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';

type ToastType = 'success' | 'error' | 'info';

interface ToastMessage {
    id: string;
    type: ToastType;
    message: string;
}

interface ToastState {
    toasts: ToastMessage[];
    show: (type: ToastType, message: string) => void;
    dismiss: (id: string) => void;
}

export const useToast = create<ToastState>((set) => ({
    toasts: [],
    show: (type, message) => {
        const id = `toast_${Date.now()}`;
        set((state) => ({ toasts: [...state.toasts, { id, type, message }] }));
        // Auto-dismiss after 3 seconds
        setTimeout(() => {
            set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }));
        }, 3000);
    },
    dismiss: (id) => {
        set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }));
    },
}));

const TOAST_CONFIG: Record<ToastType, { icon: string; bg: string }> = {
    success: { icon: 'checkmark-circle', bg: Colors.success },
    error: { icon: 'alert-circle', bg: Colors.error },
    info: { icon: 'information-circle', bg: '#1565C0' },
};

export function ToastContainer() {
    const insets = useSafeAreaInsets();
    const toasts = useToast((s) => s.toasts);

    return (
        <View style={[styles.container, { top: insets.top + Spacing.md }]} pointerEvents="box-none">
            {toasts.map((toast) => (
                <ToastItem key={toast.id} toast={toast} />
            ))}
        </View>
    );
}

function ToastItem({ toast }: { toast: ToastMessage }) {
    const slideAnim = useRef(new Animated.Value(-100)).current;
    const config = TOAST_CONFIG[toast.type];

    useEffect(() => {
        Animated.spring(slideAnim, {
            toValue: 0,
            friction: 8,
            useNativeDriver: true,
        }).start();
    }, [slideAnim]);

    return (
        <Animated.View
            style={[
                styles.toast,
                { backgroundColor: config.bg, transform: [{ translateY: slideAnim }] },
            ]}
        >
            <Ionicons name={config.icon as any} size={20} color={Colors.white} />
            <Text style={styles.toastText} numberOfLines={2}>
                {toast.message}
            </Text>
        </Animated.View>
    );
}

const styles = StyleSheet.create({
    container: {
        position: 'absolute',
        left: Spacing.lg,
        right: Spacing.lg,
        zIndex: 9999,
        gap: Spacing.sm,
    },
    toast: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.md,
        paddingHorizontal: Spacing.lg,
        paddingVertical: Spacing.md,
        borderRadius: BorderRadius.lg,
        ...Shadows.lg,
    },
    toastText: {
        ...Typography.label,
        color: Colors.white,
        flex: 1,
    },
});
