/**
 * Navratna — Orders Screen
 * Simple order history with date-based filters.
 */
import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    FlatList,
    TouchableOpacity,
    ActivityIndicator,
    RefreshControl,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ordersApi } from '../../services/ordersApi';
import type { Order } from '../../types';

const ORDERS_CACHE_KEY = '@navratna/order_history';

type DateFilter = 'today' | 'week' | 'month' | 'all';

const DATE_FILTERS: { key: DateFilter; label: string }[] = [
    { key: 'today', label: 'Today' },
    { key: 'week', label: 'This Week' },
    { key: 'month', label: 'This Month' },
    { key: 'all', label: 'All Time' },
];

function dateOffset(days: number): string {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return d.toISOString().split('T')[0];
}

export function OrdersScreen() {
    const insets = useSafeAreaInsets();
    const [activeFilter, setActiveFilter] = useState<DateFilter>('all');
    const [orders, setOrders] = useState<Order[]>([]);
    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [isCached, setIsCached] = useState(false);

    const fetchOrders = useCallback(async () => {
        try {
            const response = await ordersApi.getAll({ limit: 50 });
            setOrders(response.data);
            setIsCached(false);
            AsyncStorage.setItem(ORDERS_CACHE_KEY, JSON.stringify(response.data)).catch(() => {});
        } catch {
            // Offline — try loading from cache
            try {
                const cached = await AsyncStorage.getItem(ORDERS_CACHE_KEY);
                if (cached) {
                    setOrders(JSON.parse(cached));
                    setIsCached(true);
                }
            } catch { /* cache read failed */ }
        }
    }, []);

    useEffect(() => {
        setLoading(true);
        fetchOrders().finally(() => setLoading(false));
    }, []);

    const onRefresh = async () => {
        setRefreshing(true);
        await fetchOrders();
        setRefreshing(false);
    };

    const filteredOrders = useMemo(() => {
        const today = dateOffset(0);
        const weekAgo = dateOffset(-7);
        const monthAgo = dateOffset(-30);
        const dateOf = (o: Order) => o.createdAt.split('T')[0];
        if (activeFilter === 'today') return orders.filter((o) => dateOf(o) === today);
        if (activeFilter === 'week') return orders.filter((o) => dateOf(o) >= weekAgo);
        if (activeFilter === 'month') return orders.filter((o) => dateOf(o) >= monthAgo);
        return orders;
    }, [orders, activeFilter]);

    const totalValue = filteredOrders.reduce((s, o) => s + o.total, 0);
    const totalItems = filteredOrders.reduce((s, o) => s + o.items.reduce((si, i) => si + i.quantity, 0), 0);

    const renderOrder = ({ item }: { item: Order }) => (
        <View style={styles.orderCard}>
            {/* Header */}
            <View style={styles.cardHeader}>
                <View style={styles.cardIconWrap}>
                    <Ionicons name="storefront-outline" size={18} color={Colors.primary} />
                </View>
                <View style={styles.cardTitleWrap}>
                    <Text style={styles.cardSalon} numberOfLines={1}>{item.salonName}</Text>
                </View>
            </View>

            {/* Items */}
            <View style={styles.itemsWrap}>
                {item.items.map((prod) => (
                    <View key={prod.productId} style={styles.itemRow}>
                        <Text style={styles.itemName} numberOfLines={1}>{prod.productName}</Text>
                        <Text style={styles.itemQty}>×{prod.quantity}</Text>
                        <Text style={styles.itemPrice}>₹{(prod.price * prod.quantity).toLocaleString()}</Text>
                    </View>
                ))}
            </View>

            {/* Footer */}
            <View style={styles.cardFooter}>
                <View style={styles.footerLeft}>
                    <Ionicons name="calendar-outline" size={13} color={Colors.textTertiary} />
                    <Text style={styles.footerText}>
                        {new Date(item.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </Text>
                </View>
                <Text style={styles.cardTotal}>₹{item.total.toLocaleString()}</Text>
            </View>
        </View>
    );

    return (
        <View style={[styles.container, { paddingTop: insets.top }]}>
            {/* Header */}
            <View style={styles.header}>
                <Text style={styles.screenTitle}>Orders</Text>
                <View style={styles.totalBadge}>
                    <Text style={styles.totalBadgeText}>₹{totalValue.toLocaleString()}</Text>
                </View>
            </View>

            {/* Summary */}
            <View style={styles.summaryRow}>
                <SummaryItem value={filteredOrders.length} label="Orders" color={Colors.primary} />
                <View style={styles.summaryDivider} />
                <SummaryItem value={totalItems} label="Items" color={Colors.inProgress} />
                <View style={styles.summaryDivider} />
                <SummaryItem value={`₹${totalValue.toLocaleString()}`} label="Value" color={Colors.success} />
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

            {loading ? (
                <ActivityIndicator color={Colors.primary} style={{ marginTop: Spacing['2xl'] }} />
            ) : (
                <FlatList
                    data={filteredOrders}
                    keyExtractor={(item) => item.id}
                    renderItem={renderOrder}
                    contentContainerStyle={[styles.listContent, { paddingBottom: insets.bottom + Spacing['3xl'] }]}
                    showsVerticalScrollIndicator={false}
                    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}
                    ListEmptyComponent={
                        <View style={styles.emptyState}>
                            <Ionicons name="cart-outline" size={48} color={Colors.gray300} />
                            <Text style={styles.emptyTitle}>No orders</Text>
                            <Text style={styles.emptySubtitle}>No orders in this period</Text>
                        </View>
                    }
                />
            )}
        </View>
    );
}

function SummaryItem({ value, label, color }: { value: number | string; label: string; color: string }) {
    return (
        <View style={styles.summaryItem}>
            <Text style={[styles.summaryValue, { color }]}>{value}</Text>
            <Text style={styles.summaryLabel}>{label}</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: Colors.backgroundSecondary },

    header: {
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

    summaryRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: Colors.white,
        marginHorizontal: Spacing.lg,
        borderRadius: BorderRadius.xl,
        padding: Spacing.lg,
        marginBottom: Spacing.md,
        ...Shadows.sm,
    },
    summaryItem: { flex: 1, alignItems: 'center', gap: 2 },
    summaryValue: { ...Typography.h3 },
    summaryLabel: { ...Typography.caption, color: Colors.textTertiary },
    summaryDivider: { width: 1, height: 32, backgroundColor: Colors.border },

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

    listContent: { paddingHorizontal: Spacing.lg },

    orderCard: {
        backgroundColor: Colors.white,
        borderRadius: BorderRadius.xl,
        marginBottom: Spacing.md,
        ...Shadows.sm,
        overflow: 'hidden',
    },
    cardHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: Spacing.lg,
        paddingBottom: Spacing.md,
        gap: Spacing.md,
    },
    cardIconWrap: {
        width: 36,
        height: 36,
        borderRadius: BorderRadius.md,
        backgroundColor: Colors.primarySoft,
        justifyContent: 'center',
        alignItems: 'center',
    },
    cardTitleWrap: { flex: 1 },
    cardSalon: { ...Typography.label, color: Colors.textPrimary, marginBottom: 2 },

    itemsWrap: {
        paddingHorizontal: Spacing.lg,
        borderTopWidth: 1,
        borderTopColor: Colors.border,
        paddingTop: Spacing.sm,
        paddingBottom: Spacing.sm,
    },
    itemRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 4,
        gap: Spacing.sm,
    },
    itemName: { ...Typography.bodySmall, color: Colors.textSecondary, flex: 1 },
    itemQty: { ...Typography.caption, color: Colors.textTertiary },
    itemPrice: { ...Typography.label, color: Colors.textPrimary, fontSize: 13 },

    cardFooter: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: Spacing.lg,
        paddingVertical: Spacing.md,
        borderTopWidth: 1,
        borderTopColor: Colors.border,
        backgroundColor: Colors.gray50,
    },
    footerLeft: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
    footerText: { ...Typography.caption, color: Colors.textTertiary },
    cardTotal: { ...Typography.label, color: Colors.primary, fontSize: 15 },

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
