/**
 * Navratna — Offline Indicator
 * Shows a banner when the app is offline, with queued item count.
 */
import React from 'react';
import { View, Text, StyleSheet, Animated } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Typography, Spacing, BorderRadius } from '../theme';
import { useSyncStore } from '../services/SyncService';

export function OfflineIndicator() {
    const isOnline = useSyncStore((s) => s.isOnline);
    const pendingCount = useSyncStore((s) => s.getPendingCount());
    const isSyncing = useSyncStore((s) => s.isSyncing);

    if (isOnline && pendingCount === 0) return null;

    return (
        <View
            style={[
                styles.container,
                isOnline ? styles.syncingBg : styles.offlineBg,
            ]}
        >
            <Ionicons
                name={isOnline ? 'sync-outline' : 'cloud-offline-outline'}
                size={16}
                color={Colors.white}
            />
            <Text style={styles.text}>
                {!isOnline
                    ? `Offline · ${pendingCount} item${pendingCount !== 1 ? 's' : ''} queued`
                    : isSyncing
                        ? `Syncing ${pendingCount} item${pendingCount !== 1 ? 's' : ''}...`
                        : `${pendingCount} item${pendingCount !== 1 ? 's' : ''} pending sync`}
            </Text>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: Spacing.sm,
        paddingVertical: Spacing.sm,
    },
    offlineBg: {
        backgroundColor: Colors.error,
    },
    syncingBg: {
        backgroundColor: Colors.warning,
    },
    text: {
        ...Typography.caption,
        color: Colors.white,
        fontWeight: '600',
    },
});
