/**
 * Navratna — Visit History Screen
 * Date-grouped visit list with date-based filter tabs.
 */
import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    SectionList,
    TouchableOpacity,
    ActivityIndicator,
    RefreshControl,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, CompositeNavigationProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme';
import { StatusBadge } from '../../components';
import { visitsApi } from '../../services/visitsApi';
import type { Visit } from '../../types';
import type { RootStackParamList, TabParamList } from '../../navigation/types';

const HISTORY_CACHE_KEY = '@navratna/visit_history';

type Nav = CompositeNavigationProp<
    BottomTabNavigationProp<TabParamList>,
    NativeStackNavigationProp<RootStackParamList>
>;

type DateFilter = 'today' | 'week' | 'month' | 'all';

interface HistorySection {
    title: string;
    data: Visit[];
}

const DATE_FILTERS: { key: DateFilter; label: string }[] = [
    { key: 'today', label: 'Today' },
    { key: 'week', label: 'This Week' },
    { key: 'month', label: 'This Month' },
    { key: 'all', label: 'All Time' },
];

/** Groups a flat Visit[] by date (YYYY-MM-DD) into SectionList sections. */
function groupByDate(visits: Visit[]): HistorySection[] {
    const map = new Map<string, Visit[]>();
    for (const v of visits) {
        const key = v.date;
        if (!map.has(key)) map.set(key, []);
        map.get(key)!.push(v);
    }
    return Array.from(map.entries()).map(([date, data]) => ({
        title: new Date(date + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
        data,
    }));
}

/** Returns a YYYY-MM-DD string offset from today by `days` (negative = past). */
function dateOffset(days: number): string {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return d.toISOString().split('T')[0];
}

export function HistoryScreen() {
    const insets = useSafeAreaInsets();
    const navigation = useNavigation<Nav>();
    const [activeFilter, setActiveFilter] = useState<DateFilter>('all');
    const [allVisits, setAllVisits] = useState<Visit[]>([]);
    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [isCached, setIsCached] = useState(false);

    const fetchHistory = useCallback(async () => {
        try {
            const response = await visitsApi.getHistory({ limit: 50 });
            setAllVisits(response.data);
            setIsCached(false);
            AsyncStorage.setItem(HISTORY_CACHE_KEY, JSON.stringify(response.data)).catch(() => {});
        } catch {
            // Offline — try loading from cache
            try {
                const cached = await AsyncStorage.getItem(HISTORY_CACHE_KEY);
                if (cached) {
                    setAllVisits(JSON.parse(cached));
                    setIsCached(true);
                }
            } catch { /* cache read failed */ }
        }
    }, []);

    useEffect(() => {
        setLoading(true);
        fetchHistory().finally(() => setLoading(false));
    }, []);

    const onRefresh = async () => {
        setRefreshing(true);
        await fetchHistory();
        setRefreshing(false);
    };

    const filteredVisits = useMemo(() => {
        const today = dateOffset(0);
        const weekAgo = dateOffset(-7);
        const monthAgo = dateOffset(-30);
        if (activeFilter === 'today') return allVisits.filter((v) => v.date === today);
        if (activeFilter === 'week') return allVisits.filter((v) => v.date >= weekAgo);
        if (activeFilter === 'month') return allVisits.filter((v) => v.date >= monthAgo);
        return allVisits;
    }, [allVisits, activeFilter]);

    const filteredSections = useMemo(() => groupByDate(filteredVisits), [filteredVisits]);

    const totalVisits = filteredVisits.length;
    const syncedVisits = filteredVisits.filter((v) => v.status === 'synced').length;
    const pendingVisits = totalVisits - syncedVisits;

    const handleVisitPress = (item: Visit) => {
        navigation.navigate('VisitDetails', {
            visitId: item.id,
            salonName: item.salonName,
            salonId: item.salonId,
            address: item.address ?? '',
            time: item.startTime ?? '',
            status: item.status,
            photoCount: item.photos?.length ?? 0,
            date: item.date,
        });
    };

    return (
        <View style={[styles.container, { paddingTop: insets.top }]}>
            {/* Header */}
            <View style={styles.headerRow}>
                <Text style={styles.screenTitle}>History</Text>
                <View style={styles.totalBadge}>
                    <Text style={styles.totalBadgeText}>{totalVisits} visits</Text>
                </View>
            </View>

            {/* Stats bar */}
            <View style={styles.statsRow}>
                <StatPill icon="document-text" value={totalVisits} label="Total" color={Colors.primary} />
                <StatPill icon="checkmark-done" value={syncedVisits} label="Synced" color={Colors.success} />
                <StatPill icon="time" value={pendingVisits} label="Pending" color={Colors.warning} />
            </View>

            {/* Cached data banner */}
            {isCached && (
                <View style={styles.cachedBanner}>
                    <Ionicons name="cloud-offline-outline" size={14} color={Colors.warning} />
                    <Text style={styles.cachedBannerText}>Showing cached data</Text>
                </View>
            )}

            {/* Date filter tabs */}
            <View style={styles.filterRow}>
                {DATE_FILTERS.map((tab) => {
                    const isActive = activeFilter === tab.key;
                    return (
                        <TouchableOpacity
                            key={tab.key}
                            onPress={() => setActiveFilter(tab.key)}
                            style={[styles.filterTab, isActive && styles.filterTabActive]}
                        >
                            <Text style={[styles.filterText, isActive && styles.filterTextActive]}>
                                {tab.label}
                            </Text>
                        </TouchableOpacity>
                    );
                })}
            </View>

            {/* Section list */}
            {loading ? (
                <ActivityIndicator color={Colors.primary} style={{ marginTop: Spacing['2xl'] }} />
            ) : (
                <SectionList
                    sections={filteredSections}
                    keyExtractor={(item) => item.id}
                    renderSectionHeader={({ section }) => (
                        <View style={styles.sectionHeader}>
                            <Text style={styles.sectionTitle}>{section.title}</Text>
                            <Text style={styles.sectionCount}>{section.data.length} visits</Text>
                        </View>
                    )}
                    renderItem={({ item }) => (
                        <TouchableOpacity
                            style={styles.visitItem}
                            onPress={() => handleVisitPress(item)}
                            activeOpacity={0.7}
                        >
                            <View style={styles.visitLeft}>
                                <Text style={styles.visitSalon} numberOfLines={1}>{item.salonName}</Text>
                                <View style={styles.visitMeta}>
                                    <Ionicons name="time-outline" size={12} color={Colors.textTertiary} />
                                    <Text style={styles.visitTime}>{item.startTime ?? '—'}</Text>
                                    <Ionicons name="camera-outline" size={12} color={Colors.textTertiary} />
                                    <Text style={styles.visitTime}>{item.photos?.length ?? 0}</Text>
                                </View>
                            </View>
                            <StatusBadge status={item.status} />
                            <Ionicons name="chevron-forward" size={16} color={Colors.gray400} />
                        </TouchableOpacity>
                    )}
                    contentContainerStyle={[styles.listContent, { paddingBottom: insets.bottom + Spacing['3xl'] }]}
                    showsVerticalScrollIndicator={false}
                    stickySectionHeadersEnabled={false}
                    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}
                    ListEmptyComponent={
                        <View style={styles.emptyState}>
                            <Ionicons name="time-outline" size={48} color={Colors.gray300} />
                            <Text style={styles.emptyTitle}>No visits</Text>
                            <Text style={styles.emptySubtitle}>No visits found for this period</Text>
                        </View>
                    }
                />
            )}
        </View>
    );
}

function StatPill({
    icon,
    value,
    label,
    color,
}: {
    icon: string;
    value: number;
    label: string;
    color: string;
}) {
    return (
        <View style={styles.statPill}>
            <Ionicons name={icon as any} size={16} color={color} />
            <Text style={[styles.statValue, { color }]}>{value}</Text>
            <Text style={styles.statLabel}>{label}</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: Colors.backgroundSecondary },

    headerRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: Spacing.lg,
        paddingTop: Spacing.md,
        marginBottom: Spacing.md,
    },
    screenTitle: { ...Typography.h2, color: Colors.textPrimary },
    totalBadge: {
        backgroundColor: Colors.primarySoft,
        paddingHorizontal: Spacing.md,
        paddingVertical: Spacing.xs,
        borderRadius: BorderRadius.full,
    },
    totalBadgeText: { ...Typography.label, color: Colors.primary, fontWeight: '700' },

    statsRow: {
        flexDirection: 'row',
        paddingHorizontal: Spacing.lg,
        gap: Spacing.sm,
        marginBottom: Spacing.md,
    },
    statPill: {
        flex: 1,
        alignItems: 'center',
        gap: 2,
        backgroundColor: Colors.white,
        borderRadius: BorderRadius.lg,
        paddingVertical: Spacing.md,
        ...Shadows.sm,
    },
    statValue: { ...Typography.h4 },
    statLabel: { ...Typography.caption, color: Colors.textTertiary },

    filterRow: {
        flexDirection: 'row',
        paddingHorizontal: Spacing.lg,
        marginBottom: Spacing.md,
        gap: Spacing.sm,
    },
    filterTab: {
        flex: 1,
        alignItems: 'center',
        paddingVertical: Spacing.sm,
        borderRadius: BorderRadius.full,
        backgroundColor: Colors.white,
        borderWidth: 1,
        borderColor: Colors.border,
    },
    filterTabActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
    filterText: { ...Typography.caption, color: Colors.textSecondary, fontWeight: '500' },
    filterTextActive: { color: Colors.white },

    sectionHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: Spacing.sm,
        marginTop: Spacing.sm,
    },
    sectionTitle: { ...Typography.label, color: Colors.textSecondary },
    sectionCount: { ...Typography.caption, color: Colors.textTertiary },

    visitItem: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: Colors.white,
        borderRadius: BorderRadius.lg,
        padding: Spacing.lg,
        marginBottom: Spacing.sm,
        gap: Spacing.md,
        ...Shadows.sm,
    },
    visitLeft: { flex: 1 },
    visitSalon: { ...Typography.label, color: Colors.textPrimary, marginBottom: 4 },
    visitMeta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    visitTime: { ...Typography.caption, color: Colors.textTertiary },

    listContent: { paddingHorizontal: Spacing.lg },

    emptyState: {
        alignItems: 'center',
        paddingTop: Spacing['4xl'],
        gap: Spacing.md,
    },
    emptyTitle: { ...Typography.h4, color: Colors.textSecondary },
    emptySubtitle: { ...Typography.body, color: Colors.textTertiary },

    cachedBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: Spacing.xs,
        marginHorizontal: Spacing.lg,
        marginBottom: Spacing.sm,
        paddingVertical: Spacing.xs,
        backgroundColor: Colors.warningLight,
        borderRadius: BorderRadius.md,
    },
    cachedBannerText: { ...Typography.caption, color: Colors.warning, fontWeight: '600' },
});
