/**
 * Navratna — My Visits Screen
 * Search, filter tabs, visit list. Completed/synced visits navigate to VisitDetails.
 */
import React, { useState, useMemo, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    FlatList,
    TextInput,
    TouchableOpacity,
    ActivityIndicator,
    RefreshControl,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme';
import { VisitCard } from '../../components';
import { useVisitsStore } from '../../store/visitsStore';
import type { Visit } from '../../types';
import type { RootStackParamList } from '../../navigation/types';

type Nav = NativeStackNavigationProp<RootStackParamList>;
type FilterTab = 'all' | 'pending' | 'completed' | 'synced';

const FILTER_TABS: { key: FilterTab; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'pending', label: 'Pending' },
    { key: 'completed', label: 'Completed' },
    { key: 'synced', label: 'Synced' },
];

export function MyVisitsScreen() {
    const navigation = useNavigation<Nav>();
    const insets = useSafeAreaInsets();
    const [search, setSearch] = useState('');
    const [activeFilter, setActiveFilter] = useState<FilterTab>('all');
    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);

    const { visits, pendingSalons, loadTodayVisits, loadDailyPlan } = useVisitsStore();

    useEffect(() => {
        setLoading(true);
        Promise.all([loadTodayVisits(), loadDailyPlan()]).finally(() => setLoading(false));
    }, []);

    const onRefresh = async () => {
        setRefreshing(true);
        await Promise.all([loadTodayVisits(), loadDailyPlan()]);
        setRefreshing(false);
    };

    // Merge assigned salons (not yet started) with actual visits
    const allItems = useMemo(() => {
        // Salons that already have a visit row
        const visitedSalonIds = new Set(visits.map((v) => v.salonId));

        // Convert pending assignments (no visit yet) into Visit-like items
        const assignedItems: Visit[] = pendingSalons
            .filter((ps) => !visitedSalonIds.has(ps.salonId) && ps.status !== 'completed')
            .map((ps) => ({
                id: `assigned-${ps.salonId}`,
                salonId: ps.salonId,
                salonName: ps.salonName,
                address: ps.address,
                date: new Date().toISOString().split('T')[0],
                status: 'assigned' as const,
                photos: [],
            }));

        return [...assignedItems, ...visits];
    }, [visits, pendingSalons]);

    const filteredVisits = useMemo(() => {
        let result = allItems;
        if (activeFilter === 'pending') {
            result = result.filter((v) => v.status === 'pending' || v.status === 'assigned' || v.status === 'in_progress');
        } else if (activeFilter !== 'all') {
            result = result.filter((v) => v.status === activeFilter);
        }
        if (search.trim()) {
            const q = search.toLowerCase();
            result = result.filter(
                (v) =>
                    v.salonName.toLowerCase().includes(q) ||
                    (v.address ?? '').toLowerCase().includes(q)
            );
        }
        return result;
    }, [allItems, search, activeFilter]);

    const handleVisitPress = (visit: Visit) => {
        if (visit.status === 'pending' || visit.status === 'assigned' || visit.status === 'in_progress') {
            navigation.navigate('VisitFlow', {
                salonId: visit.salonId,
                salonName: visit.salonName,
            });
        } else {
            navigation.navigate('VisitDetails', {
                visitId: visit.id,
                salonName: visit.salonName,
                salonId: visit.salonId,
                address: visit.address ?? '',
                time: visit.startTime ?? '',
                status: visit.status,
                photoCount: visit.photos?.length ?? 0,
                date: visit.date,
            });
        }
    };

    return (
        <View style={[styles.container, { paddingTop: insets.top }]}>
            {/* Header */}
            <View style={styles.headerRow}>
                <Text style={styles.screenTitle}>My Visits</Text>
                <View style={styles.headerBadge}>
                    <Text style={styles.headerBadgeText}>{allItems.length} total</Text>
                </View>
            </View>

            {/* Search bar */}
            <View style={styles.searchBar}>
                <Ionicons name="search-outline" size={18} color={Colors.gray400} />
                <TextInput
                    style={styles.searchInput}
                    placeholder="Search salons..."
                    placeholderTextColor={Colors.gray400}
                    value={search}
                    onChangeText={setSearch}
                />
                {search.length > 0 && (
                    <TouchableOpacity onPress={() => setSearch('')}>
                        <Ionicons name="close-circle" size={18} color={Colors.gray400} />
                    </TouchableOpacity>
                )}
            </View>

            {/* Filter tabs */}
            <View style={styles.filterRow}>
                {FILTER_TABS.map((tab) => {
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

            {/* Visit list */}
            {loading ? (
                <ActivityIndicator color={Colors.primary} style={{ marginTop: Spacing['2xl'] }} />
            ) : (
                <FlatList
                    data={filteredVisits}
                    keyExtractor={(item) => item.id}
                    renderItem={({ item }) => (
                        <VisitCard
                            salonName={item.salonName}
                            address={item.address}
                            time={item.startTime ?? ''}
                            status={item.status}
                            photoCount={item.photos?.length}
                            onPress={() => handleVisitPress(item)}
                        />
                    )}
                    contentContainerStyle={styles.listContent}
                    showsVerticalScrollIndicator={false}
                    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}
                    ListEmptyComponent={() => (
                        <View style={styles.emptyState}>
                            <Ionicons name="document-text-outline" size={48} color={Colors.gray300} />
                            <Text style={styles.emptyTitle}>No visits found</Text>
                            <Text style={styles.emptySubtitle}>
                                {search ? 'Try a different search term' : 'No visits match this filter'}
                            </Text>
                        </View>
                    )}
                />
            )}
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
    headerBadge: {
        backgroundColor: Colors.primarySoft,
        paddingHorizontal: Spacing.md,
        paddingVertical: Spacing.xs,
        borderRadius: BorderRadius.full,
    },
    headerBadgeText: { ...Typography.caption, color: Colors.primary, fontWeight: '600' },

    searchBar: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: Colors.white,
        marginHorizontal: Spacing.lg,
        borderRadius: BorderRadius.lg,
        paddingHorizontal: Spacing.md,
        paddingVertical: Spacing.sm,
        gap: Spacing.sm,
        ...Shadows.sm,
    },
    searchInput: {
        flex: 1,
        ...Typography.body,
        color: Colors.textPrimary,
        paddingVertical: 4,
    },

    filterRow: {
        flexDirection: 'row',
        paddingHorizontal: Spacing.lg,
        marginVertical: Spacing.md,
        gap: Spacing.sm,
    },
    filterTab: {
        paddingHorizontal: Spacing.lg,
        paddingVertical: Spacing.sm,
        borderRadius: BorderRadius.full,
        backgroundColor: Colors.white,
        borderWidth: 1,
        borderColor: Colors.border,
    },
    filterTabActive: {
        backgroundColor: Colors.primary,
        borderColor: Colors.primary,
    },
    filterText: { ...Typography.labelSmall, color: Colors.textSecondary },
    filterTextActive: { color: Colors.white },

    listContent: {
        paddingHorizontal: Spacing.lg,
        paddingBottom: Spacing['3xl'],
    },

    emptyState: {
        alignItems: 'center',
        paddingTop: Spacing['4xl'],
        gap: Spacing.md,
    },
    emptyTitle: { ...Typography.h4, color: Colors.textSecondary },
    emptySubtitle: { ...Typography.body, color: Colors.textTertiary, textAlign: 'center' },
});
