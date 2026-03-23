/**
 * Navratna — Sync Settings Screen
 */
import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    Switch,
    TouchableOpacity,
    ActivityIndicator,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme';
import { Header, useToast } from '../../components';
import { useSyncStore } from '../../services/SyncService';
import type { RootStackParamList } from '../../navigation/types';

type Nav = NativeStackNavigationProp<RootStackParamList>;

const SYNC_SETTINGS_KEY = '@navratna/sync_settings';

function formatTimeAgo(ts: number): string {
    const diff = Date.now() - ts;
    const min = Math.floor(diff / 60_000);
    if (min < 1) return 'just now';
    if (min < 60) return `${min}m ago`;
    const hr = Math.floor(min / 60);
    if (hr < 24) return `${hr}h ago`;
    return `${Math.floor(hr / 24)}d ago`;
}

export function SyncSettingsScreen() {
    const navigation = useNavigation<Nav>();
    const insets = useSafeAreaInsets();
    const { show } = useToast();

    const { queue, isSyncing, lastSyncAt, isOnline, processQueue, getPendingCount } = useSyncStore();

    const [autoSync, setAutoSync] = useState(true);
    const [wifiOnly, setWifiOnly] = useState(false);
    const [syncPhotos, setSyncPhotos] = useState(true);
    const [backgroundSync, setBackgroundSync] = useState(true);

    // Load persisted toggle states on mount
    useEffect(() => {
        AsyncStorage.getItem(SYNC_SETTINGS_KEY)
            .then((raw) => {
                if (raw) {
                    const saved = JSON.parse(raw);
                    if (saved.autoSync !== undefined) setAutoSync(saved.autoSync);
                    if (saved.wifiOnly !== undefined) setWifiOnly(saved.wifiOnly);
                    if (saved.syncPhotos !== undefined) setSyncPhotos(saved.syncPhotos);
                    if (saved.backgroundSync !== undefined) setBackgroundSync(saved.backgroundSync);
                }
            })
            .catch(() => {});
    }, []);

    const persistSettings = (updates: Partial<{ autoSync: boolean; wifiOnly: boolean; syncPhotos: boolean; backgroundSync: boolean }>) => {
        const current = { autoSync, wifiOnly, syncPhotos, backgroundSync, ...updates };
        AsyncStorage.setItem(SYNC_SETTINGS_KEY, JSON.stringify(current)).catch(() => {});
    };

    const handleToggle = (key: string, setter: (v: boolean) => void) => (value: boolean) => {
        setter(value);
        persistSettings({ [key]: value });
    };

    const formatLastSync = () => {
        if (!lastSyncAt) return 'Never';
        const d = new Date(lastSyncAt);
        const now = new Date();
        const isToday = d.toDateString() === now.toDateString();
        const timeStr = d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
        return isToday ? `Today at ${timeStr}` : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) + ` at ${timeStr}`;
    };

    const pendingCount = getPendingCount();
    const syncDisabled = isSyncing || !isOnline || pendingCount === 0;

    const handleManualSync = () => {
        processQueue();
        show('success', 'Sync started — all pending records are being uploaded.');
    };

    // Recent activity: last 5 synced or failed items, newest first
    const recentActivity = queue
        .filter((i) => i.status === 'synced' || i.status === 'failed')
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, 5);

    return (
        <View style={styles.container}>
            <Header title="Sync Settings" onBack={() => navigation.goBack()} />

            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + Spacing['3xl'] }]}
            >
                {/* Status card */}
                <View style={[styles.statusCard, pendingCount > 0 && styles.statusCardPending]}>
                    <View style={styles.statusIconWrap}>
                        {isSyncing ? (
                            <ActivityIndicator size="small" color={pendingCount > 0 ? Colors.warning : Colors.success} />
                        ) : (
                            <Ionicons
                                name={pendingCount === 0 ? 'checkmark-circle' : 'cloud-upload-outline'}
                                size={28}
                                color={pendingCount === 0 ? Colors.success : Colors.warning}
                            />
                        )}
                    </View>
                    <View style={styles.statusText}>
                        <Text style={[styles.statusTitle, pendingCount > 0 && styles.statusTitlePending]}>
                            {pendingCount === 0 ? 'All data synced' : `${pendingCount} item${pendingCount > 1 ? 's' : ''} pending`}
                        </Text>
                        <Text style={[styles.statusMeta, pendingCount > 0 && styles.statusMetaPending]}>
                            {isOnline ? `Last sync: ${formatLastSync()}` : 'Offline — sync paused'}
                        </Text>
                    </View>
                    {!isOnline && (
                        <View style={styles.offlineBadge}>
                            <Text style={styles.offlineBadgeText}>Offline</Text>
                        </View>
                    )}
                </View>

                {/* Toggle settings */}
                <Text style={styles.sectionLabel}>Sync Options</Text>
                <View style={styles.card}>
                    <ToggleRow
                        icon="sync-outline"
                        label="Auto Sync"
                        subtitle="Automatically sync data in the background"
                        value={autoSync}
                        onChange={handleToggle('autoSync', setAutoSync)}
                    />
                    <ToggleRow
                        icon="wifi-outline"
                        label="Wi-Fi Only"
                        subtitle="Only sync when connected to Wi-Fi"
                        value={wifiOnly}
                        onChange={handleToggle('wifiOnly', setWifiOnly)}
                        last={false}
                    />
                    <ToggleRow
                        icon="image-outline"
                        label="Sync Photos"
                        subtitle="Include visit photos during sync"
                        value={syncPhotos}
                        onChange={handleToggle('syncPhotos', setSyncPhotos)}
                        last={false}
                    />
                    <ToggleRow
                        icon="phone-portrait-outline"
                        label="Background Sync"
                        subtitle="Sync even when the app is closed"
                        value={backgroundSync}
                        onChange={handleToggle('backgroundSync', setBackgroundSync)}
                        last
                    />
                </View>

                {/* Manual sync */}
                <Text style={styles.sectionLabel}>Manual Sync</Text>
                <TouchableOpacity
                    style={[styles.syncButton, syncDisabled && styles.syncButtonDisabled]}
                    onPress={handleManualSync}
                    activeOpacity={0.8}
                    disabled={syncDisabled}
                >
                    {isSyncing ? (
                        <ActivityIndicator size="small" color={Colors.primary} />
                    ) : (
                        <Ionicons name="cloud-upload-outline" size={20} color={syncDisabled ? Colors.gray400 : Colors.primary} />
                    )}
                    <Text style={[styles.syncButtonText, syncDisabled && styles.syncButtonTextDisabled]}>
                        {isSyncing ? 'Syncing…' : !isOnline ? 'Offline' : pendingCount === 0 ? 'Nothing to sync' : 'Sync Now'}
                    </Text>
                </TouchableOpacity>

                {/* Recent activity */}
                {recentActivity.length > 0 && (
                    <>
                        <Text style={styles.sectionLabel}>Recent Activity</Text>
                        <View style={styles.card}>
                            {recentActivity.map((item, idx) => {
                                const isFailed = item.status === 'failed';
                                const typeLabel = item.type.charAt(0).toUpperCase() + item.type.slice(1);
                                const ago = formatTimeAgo(item.createdAt);
                                return (
                                    <View key={item.id} style={[styles.activityRow, idx < recentActivity.length - 1 && styles.rowBorder]}>
                                        <View style={[styles.activityDot, { backgroundColor: isFailed ? Colors.error : Colors.success }]} />
                                        <View style={styles.activityText}>
                                            <Text style={styles.activityLabel}>{typeLabel} {isFailed ? 'failed' : 'synced'}</Text>
                                            <Text style={styles.activityTime}>{ago}</Text>
                                        </View>
                                        <Ionicons
                                            name={isFailed ? 'close-circle-outline' : 'checkmark-circle-outline'}
                                            size={16}
                                            color={isFailed ? Colors.error : Colors.success}
                                        />
                                    </View>
                                );
                            })}
                        </View>
                    </>
                )}

                {/* Pending info */}
                <View style={styles.infoCard}>
                    <Ionicons name="information-circle-outline" size={18} color={Colors.textTertiary} />
                    <Text style={styles.infoText}>
                        Pending items are synced when a connection is available. Photos may take longer depending on file size.
                    </Text>
                </View>
            </ScrollView>
        </View>
    );
}

function ToggleRow({
    icon,
    label,
    subtitle,
    value,
    onChange,
    last = false,
}: {
    icon: string;
    label: string;
    subtitle: string;
    value: boolean;
    onChange: (v: boolean) => void;
    last?: boolean;
}) {
    return (
        <View style={[styles.toggleRow, !last && styles.rowBorder]}>
            <View style={styles.toggleIconWrap}>
                <Ionicons name={icon as any} size={18} color={Colors.primary} />
            </View>
            <View style={styles.toggleText}>
                <Text style={styles.toggleLabel}>{label}</Text>
                <Text style={styles.toggleSubtitle}>{subtitle}</Text>
            </View>
            <Switch
                value={value}
                onValueChange={onChange}
                trackColor={{ false: Colors.gray200, true: Colors.primarySoft }}
                thumbColor={value ? Colors.primary : Colors.gray400}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: Colors.backgroundSecondary },
    scrollContent: { paddingHorizontal: Spacing.lg },

    statusCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#E8F5E9',
        borderRadius: BorderRadius.xl,
        padding: Spacing.lg,
        gap: Spacing.md,
        marginBottom: Spacing.lg,
    },
    statusCardPending: {
        backgroundColor: '#FFF3E0',
    },
    statusIconWrap: {
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: Colors.white,
        justifyContent: 'center',
        alignItems: 'center',
    },
    statusText: { flex: 1 },
    statusTitle: { ...Typography.label, color: Colors.success },
    statusTitlePending: { color: Colors.warning },
    statusMeta: { ...Typography.caption, color: Colors.success, opacity: 0.75 },
    statusMetaPending: { color: Colors.warning },
    offlineBadge: {
        backgroundColor: Colors.gray200,
        borderRadius: BorderRadius.full,
        paddingHorizontal: Spacing.sm,
        paddingVertical: 2,
    },
    offlineBadgeText: { ...Typography.caption, color: Colors.textSecondary, fontSize: 10 },

    sectionLabel: {
        ...Typography.label,
        color: Colors.textSecondary,
        textTransform: 'uppercase',
        fontSize: 11,
        letterSpacing: 1,
        marginBottom: Spacing.sm,
        marginLeft: Spacing.xs,
    },

    card: {
        backgroundColor: Colors.white,
        borderRadius: BorderRadius.xl,
        ...Shadows.sm,
        marginBottom: Spacing.lg,
    },
    toggleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: Spacing.lg,
        gap: Spacing.md,
    },
    rowBorder: { borderBottomWidth: 1, borderBottomColor: Colors.border },
    toggleIconWrap: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: Colors.primarySoft,
        justifyContent: 'center',
        alignItems: 'center',
    },
    toggleText: { flex: 1 },
    toggleLabel: { ...Typography.label, color: Colors.textPrimary },
    toggleSubtitle: { ...Typography.caption, color: Colors.textTertiary, marginTop: 1 },

    syncButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: Spacing.sm,
        backgroundColor: Colors.white,
        borderRadius: BorderRadius.xl,
        padding: Spacing.lg,
        borderWidth: 1.5,
        borderColor: Colors.primary,
        marginBottom: Spacing.lg,
        ...Shadows.sm,
    },
    syncButtonText: { ...Typography.label, color: Colors.primary },
    syncButtonDisabled: { borderColor: Colors.gray300, backgroundColor: Colors.gray50 },
    syncButtonTextDisabled: { color: Colors.gray400 },

    activityRow: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: Spacing.lg,
        gap: Spacing.md,
    },
    activityDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
    },
    activityText: { flex: 1 },
    activityLabel: { ...Typography.label, color: Colors.textPrimary, fontSize: 13 },
    activityTime: { ...Typography.caption, color: Colors.textTertiary, marginTop: 1 },

    infoCard: {
        flexDirection: 'row',
        gap: Spacing.sm,
        backgroundColor: Colors.gray50,
        borderRadius: BorderRadius.lg,
        padding: Spacing.md,
        alignItems: 'flex-start',
    },
    infoText: { ...Typography.caption, color: Colors.textTertiary, flex: 1, lineHeight: 18 },
});
