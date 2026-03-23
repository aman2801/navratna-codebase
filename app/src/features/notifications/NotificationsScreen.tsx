/**
 * Navratna — Notifications Screen
 * Fetches real notifications from backend and supports mark-as-read.
 */
import React, { useState, useEffect, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    FlatList,
    TouchableOpacity,
    ActivityIndicator,
    RefreshControl,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme';
import { Header } from '../../components';
import { api } from '../../services/api';

interface Notification {
    id: string;
    type: 'visit' | 'order' | 'sync' | 'reminder';
    title: string;
    body: string;
    createdAt: string;
    read: boolean;
}

function timeAgo(iso: string): string {
    const diff = Date.now() - new Date(iso).getTime();
    const minutes = Math.floor(diff / 60_000);
    if (minutes < 1) return 'just now';
    if (minutes < 60) return `${minutes} min ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours} hr ago`;
    const days = Math.floor(hours / 24);
    return days === 1 ? 'Yesterday' : `${days} days ago`;
}

const TYPE_CONFIG: Record<Notification['type'], { icon: string; bg: string; color: string }> = {
    visit:    { icon: 'storefront-outline',  bg: Colors.primarySoft,    color: Colors.primary },
    order:    { icon: 'cart-outline',         bg: Colors.inProgressLight, color: Colors.inProgress },
    sync:     { icon: 'cloud-done-outline',   bg: Colors.successLight,   color: Colors.success },
    reminder: { icon: 'alarm-outline',        bg: Colors.warningLight,   color: Colors.warning },
};

export function NotificationsScreen() {
    const navigation = useNavigation();
    const insets = useSafeAreaInsets();
    const [notifications, setNotifications] = useState<Notification[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const fetchNotifications = useCallback(async () => {
        try {
            const { data } = await api.get<Notification[]>('/me/notifications');
            setNotifications(data);
        } catch {
            // On error, keep existing list (or empty)
        } finally {
            setLoading(false);
        }
    }, []);

    const onRefresh = async () => {
        setRefreshing(true);
        await fetchNotifications();
        setRefreshing(false);
    };

    useEffect(() => {
        fetchNotifications();
    }, [fetchNotifications]);

    const unreadCount = notifications.filter((n) => !n.read).length;

    const markAllRead = async () => {
        try {
            await api.patch('/me/notifications/read-all');
            setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
        } catch {
            // Best-effort
        }
    };

    const markRead = async (id: string) => {
        setNotifications((prev) =>
            prev.map((n) => (n.id === id ? { ...n, read: true } : n))
        );
        try {
            await api.patch(`/me/notifications/${id}/read`);
        } catch {
            // Best-effort
        }
    };

    const renderItem = ({ item }: { item: Notification }) => {
        const config = TYPE_CONFIG[item.type] ?? TYPE_CONFIG.reminder;
        return (
            <TouchableOpacity
                style={[styles.notifCard, !item.read && styles.notifCardUnread]}
                onPress={() => markRead(item.id)}
                activeOpacity={0.7}
            >
                <View style={[styles.notifIcon, { backgroundColor: config.bg }]}>
                    <Ionicons name={config.icon as any} size={20} color={config.color} />
                </View>
                <View style={styles.notifBody}>
                    <View style={styles.notifHeader}>
                        <Text style={styles.notifTitle}>{item.title}</Text>
                        {!item.read && <View style={styles.unreadDot} />}
                    </View>
                    <Text style={styles.notifText}>{item.body}</Text>
                    <Text style={styles.notifTime}>{timeAgo(item.createdAt)}</Text>
                </View>
            </TouchableOpacity>
        );
    };

    if (loading) {
        return (
            <View style={styles.container}>
                <Header title="Notifications" onBack={() => navigation.goBack()} />
                <View style={styles.loadingState}>
                    <ActivityIndicator size="large" color={Colors.primary} />
                </View>
            </View>
        );
    }

    return (
        <View style={styles.container}>
            <Header
                title="Notifications"
                onBack={() => navigation.goBack()}
                rightElement={
                    unreadCount > 0 ? (
                        <TouchableOpacity onPress={markAllRead}>
                            <Text style={styles.markAllText}>Mark all read</Text>
                        </TouchableOpacity>
                    ) : undefined
                }
            />

            <FlatList
                data={notifications}
                keyExtractor={(item) => item.id}
                renderItem={renderItem}
                contentContainerStyle={[
                    styles.listContent,
                    { paddingBottom: insets.bottom + Spacing['3xl'] },
                ]}
                showsVerticalScrollIndicator={false}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}
                ListHeaderComponent={
                    unreadCount > 0 ? (
                        <View style={styles.badge}>
                            <Text style={styles.badgeText}>{unreadCount} unread</Text>
                        </View>
                    ) : null
                }
                ListEmptyComponent={
                    <View style={styles.emptyState}>
                        <Ionicons name="notifications-off-outline" size={48} color={Colors.gray300} />
                        <Text style={styles.emptyTitle}>No notifications</Text>
                        <Text style={styles.emptySubtitle}>You're all caught up!</Text>
                    </View>
                }
            />
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: Colors.backgroundSecondary },

    listContent: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm },

    loadingState: { flex: 1, justifyContent: 'center', alignItems: 'center' },

    badge: {
        alignSelf: 'flex-start',
        backgroundColor: Colors.primarySoft,
        paddingHorizontal: Spacing.md,
        paddingVertical: Spacing.xs,
        borderRadius: BorderRadius.full,
        marginBottom: Spacing.md,
    },
    badgeText: { ...Typography.caption, color: Colors.primary, fontWeight: '600' },

    notifCard: {
        flexDirection: 'row',
        backgroundColor: Colors.white,
        borderRadius: BorderRadius.lg,
        padding: Spacing.lg,
        marginBottom: Spacing.sm,
        gap: Spacing.md,
        ...Shadows.sm,
    },
    notifCardUnread: {
        borderLeftWidth: 3,
        borderLeftColor: Colors.primary,
    },
    notifIcon: {
        width: 42,
        height: 42,
        borderRadius: BorderRadius.md,
        justifyContent: 'center',
        alignItems: 'center',
        flexShrink: 0,
    },
    notifBody: { flex: 1 },
    notifHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 3,
    },
    notifTitle: { ...Typography.label, color: Colors.textPrimary, flex: 1 },
    unreadDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: Colors.primary,
        marginLeft: Spacing.sm,
    },
    notifText: { ...Typography.bodySmall, color: Colors.textSecondary, marginBottom: 4 },
    notifTime: { ...Typography.caption, color: Colors.textTertiary },

    markAllText: { ...Typography.labelSmall, color: Colors.primary },

    emptyState: {
        alignItems: 'center',
        paddingTop: Spacing['4xl'],
        gap: Spacing.md,
    },
    emptyTitle: { ...Typography.h4, color: Colors.textSecondary },
    emptySubtitle: { ...Typography.body, color: Colors.textTertiary },
});
