/**
 * Navratna — Home Dashboard Screen
 * Greeting, check-in banner, progress ring, stats, recent visits.
 */
import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    RefreshControl,
    ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, CompositeNavigationProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme';
import { ProgressRing, VisitCard, Button, useToast } from '../../components';
import { useAuthStore, useVisitsStore } from '../../store';
import { profileApi } from '../../services/profileApi';
import { useSyncStore } from '../../services/SyncService';
import { requestLocationPermission } from '../../services/permissions';
import { useLocationNameFromString } from '../../hooks/useLocationName';
import type { RootStackParamList, TabParamList } from '../../navigation/types';

type Nav = CompositeNavigationProp<
    BottomTabNavigationProp<TabParamList>,
    NativeStackNavigationProp<RootStackParamList>
>;

export function HomeScreen() {
    const navigation = useNavigation<Nav>();
    const insets = useSafeAreaInsets();
    const user = useAuthStore((s) => s.user);
    const { progress, checkIn, visits, pendingSalons, setCheckIn, loadDailyPlan, loadTodayVisits } = useVisitsStore();
    const { show } = useToast();
    const pendingCount = useSyncStore((s) => s.getPendingCount());
    const isSyncing = useSyncStore((s) => s.isSyncing);
    const [refreshing, setRefreshing] = React.useState(false);
    const checkinLocationName = useLocationNameFromString(checkIn.gpsCoords);

    // Load real data on mount
    useEffect(() => {
        loadDailyPlan();
        loadTodayVisits();
        // Restore check-in state from backend
        profileApi.getTodayAttendance()
            .then(({ data }) => {
                if (data.checkedIn) {
                    const coords = data.gpsCoords?.split(',').map(Number);
                    setCheckIn({
                        isCheckedIn: true,
                        timestamp: data.checkInAt,
                        gpsCoords: data.gpsCoords ?? undefined,
                        location: coords && coords.length === 2
                            ? { latitude: coords[0], longitude: coords[1] }
                            : undefined,
                    });
                } else {
                    setCheckIn({ isCheckedIn: false, location: undefined, timestamp: undefined, gpsCoords: undefined });
                }
            })
            .catch(() => {});
    }, []);

    const greeting = useMemo(() => {
        const hour = new Date().getHours();
        if (hour < 12) return 'Good Morning';
        if (hour < 17) return 'Good Afternoon';
        return 'Good Evening';
    }, []);

    // Use real visits from store (populated by loadTodayVisits)
    const recentVisits = visits.slice(0, 3);

    const onRefresh = useCallback(async () => {
        setRefreshing(true);
        await Promise.all([loadDailyPlan(), loadTodayVisits()]);
        setRefreshing(false);
    }, [loadDailyPlan, loadTodayVisits]);

    const formatDate = () => {
        return new Date().toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
        });
    };

    // ---- Handler: Start Next Visit — navigate to Visits tab to pick a salon ----
    const handleStartNextVisit = () => {
        if (pendingSalons.length === 0) {
            show('info', 'No pending visits for today. Great work!');
            return;
        }
        navigation.navigate('Visits');
    };

    // ---- Handler: Check-in toggle ----
    const [isCheckingIn, setIsCheckingIn] = useState(false);

    const handleCheckIn = async () => {
        if (isCheckingIn) return; // guard against double-click
        setIsCheckingIn(true);
        try {
            if (checkIn.isCheckedIn) {
                try {
                    await profileApi.checkOut();
                } catch { /* ignore — still update local state */ }
                setCheckIn({ isCheckedIn: false, location: undefined, timestamp: undefined });
                show('info', 'Checked out successfully.');
            } else {
                const granted = await requestLocationPermission();
                if (!granted) {
                    show('error', 'Location permission required for check-in.');
                    return;
                }
                const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
                const gpsCoords = `${loc.coords.latitude},${loc.coords.longitude}`;
                await profileApi.checkIn(gpsCoords);
                setCheckIn({
                    isCheckedIn: true,
                    location: { latitude: loc.coords.latitude, longitude: loc.coords.longitude },
                    timestamp: new Date().toISOString(),
                    gpsCoords,
                });
                show('success', 'Checked in! Your location has been recorded.');
            }
        } catch {
            show('error', 'Check-in failed. Please try again.');
        } finally {
            setIsCheckingIn(false);
        }
    };

    // ---- Handler: Notification bell → Notifications screen ----
    const handleNotifications = () => {
        navigation.navigate('Notifications');
    };

    // ---- Handler: Navigate to profile ----
    const handleProfile = () => {
        navigation.navigate('Profile');
    };

    // ---- Handler: My Visits quick action ----
    const handleMyVisits = () => {
        navigation.navigate('Visits');
    };

    // ---- Handler: View All recent visits ----
    const handleViewAll = () => {
        navigation.navigate('Visits');
    };

    // ---- Handler: Visit card press → VisitDetails for completed/synced ----
    const handleVisitCardPress = (visit: typeof recentVisits[0]) => {
        if (visit.status === 'completed' || visit.status === 'synced') {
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
        } else {
            navigation.navigate('VisitFlow', { salonId: visit.salonId, salonName: visit.salonName });
        }
    };

    return (
        <View style={[styles.container, { paddingTop: insets.top }]}>
            <ScrollView
                showsVerticalScrollIndicator={false}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />
                }
                contentContainerStyle={styles.scrollContent}
            >
                {/* ---- Header ---- */}
                <View style={styles.header}>
                    <View style={styles.headerLeft}>
                        <Text style={styles.greeting}>{greeting} 👋</Text>
                        <Text style={styles.userName}>{user?.name ?? '...'}</Text>
                    </View>
                    <View style={styles.headerRight}>
                        <View style={[styles.syncBadge, pendingCount > 0 && styles.syncBadgePending]}>
                            <Ionicons
                                name={isSyncing ? 'sync-outline' : pendingCount > 0 ? 'cloud-upload-outline' : 'checkmark-circle'}
                                size={14}
                                color={pendingCount > 0 ? Colors.warning : Colors.success}
                            />
                            <Text style={[styles.syncText, pendingCount > 0 && styles.syncTextPending]}>
                                {isSyncing ? 'Syncing...' : pendingCount > 0 ? `${pendingCount} pending` : 'Synced'}
                            </Text>
                        </View>
                        <TouchableOpacity style={styles.iconButton} hitSlop={8} onPress={handleNotifications}>
                            <Ionicons name="notifications-outline" size={22} color={Colors.textPrimary} />
                        </TouchableOpacity>
                        <TouchableOpacity onPress={handleProfile} activeOpacity={0.7}>
                            <View style={styles.avatar}>
                                <Text style={styles.avatarText}>{user?.initials ?? '--'}</Text>
                            </View>
                        </TouchableOpacity>
                    </View>
                </View>

                {/* ---- Check-in Banner with Toggle ---- */}
                <View style={styles.checkinBanner}>
                    <Ionicons
                        name={checkIn.isCheckedIn ? 'checkmark-circle' : 'radio-button-off'}
                        size={22}
                        color={Colors.checkinText}
                    />
                    <View style={styles.checkinInfo}>
                        <Text style={styles.checkinTitle}>
                            {checkIn.isCheckedIn ? 'Checked In' : 'Not Checked In'}
                            <Text style={styles.checkinTime}>
                                {checkIn.isCheckedIn && checkIn.timestamp
                                    ? ` · ${new Date(checkIn.timestamp).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`
                                    : ''}
                            </Text>
                        </Text>
                        {checkIn.isCheckedIn ? (
                            <View style={styles.checkinMetaRow}>
                                <Ionicons name="time-outline" size={13} color={Colors.textTertiary} />
                                <Text style={styles.checkinMeta}>
                                    {checkIn.timestamp ? new Date(checkIn.timestamp).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : '—'}
                                </Text>
                                <Text style={styles.checkinMetaDot}> · </Text>
                                <Ionicons name="location-outline" size={13} color={Colors.textTertiary} />
                                <Text style={styles.checkinMeta}>
                                    {checkinLocationName ?? '—'}
                                </Text>
                            </View>
                        ) : (
                            <Text style={styles.checkinMeta}>Tap to check in with GPS location</Text>
                        )}
                    </View>
                    {/* Toggle button */}
                    <TouchableOpacity
                        style={[styles.checkinToggle, checkIn.isCheckedIn && styles.checkinToggleActive, isCheckingIn && styles.checkinToggleDisabled]}
                        onPress={handleCheckIn}
                        activeOpacity={0.8}
                        disabled={isCheckingIn}
                    >
                        {isCheckingIn ? (
                            <ActivityIndicator size="small" color={checkIn.isCheckedIn ? Colors.white : Colors.primary} />
                        ) : (
                            <Text style={[styles.checkinToggleText, checkIn.isCheckedIn && styles.checkinToggleTextActive]}>
                                {checkIn.isCheckedIn ? 'Logout' : 'Login'}
                            </Text>
                        )}
                    </TouchableOpacity>
                </View>

                {/* ---- Today's Progress ---- */}
                <View style={styles.progressCard}>
                    <View style={styles.progressHeader}>
                        <Text style={styles.progressTitle}>Today's Progress</Text>
                        <Text style={styles.progressDate}>{formatDate()}</Text>
                    </View>
                    <View style={styles.progressBody}>
                        <ProgressRing current={progress.done} total={progress.target} size={80} />
                        <View style={styles.statsRow}>
                            <StatItem
                                icon="flag-outline"
                                iconColor={Colors.primary}
                                value={progress.target}
                                label="Assigned"
                            />
                            <StatItem
                                icon="checkmark-done-outline"
                                iconColor={Colors.success}
                                value={progress.done}
                                label="Done"
                            />
                            <StatItem
                                icon="trending-up-outline"
                                iconColor={Colors.primary}
                                value={progress.left}
                                label="Left"
                            />
                        </View>
                    </View>
                </View>

                {/* ---- Start Next Visit CTA ---- */}
                <Button
                    title="Start Next Visit"
                    onPress={handleStartNextVisit}
                    icon={<Ionicons name="add" size={20} color={Colors.white} />}
                    style={styles.ctaButton}
                />

                {/* ---- Quick Actions ---- */}
                <View style={styles.quickActions}>
                    <TouchableOpacity
                        style={styles.quickAction}
                        onPress={handleMyVisits}
                    >
                        <Ionicons name="time-outline" size={20} color={Colors.textSecondary} />
                        <Text style={styles.quickActionText}>My Visits</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={styles.quickAction}
                        onPress={() => navigation.navigate('AddSalon')}
                    >
                        <Ionicons name="add" size={20} color={Colors.primary} />
                        <Text style={[styles.quickActionText, { color: Colors.primary }]}>New Salon</Text>
                    </TouchableOpacity>
                </View>

                {/* ---- Recent Visits ---- */}
                <View style={styles.sectionHeader}>
                    <Text style={styles.sectionTitle}>Recent Visits</Text>
                    <TouchableOpacity onPress={handleViewAll}>
                        <Text style={styles.viewAll}>View All →</Text>
                    </TouchableOpacity>
                </View>

                {recentVisits.map((visit) => (
                    <VisitCard
                        key={visit.id}
                        salonName={visit.salonName}
                        address={visit.address}
                        time={visit.startTime ?? ''}
                        status={visit.status}
                        photoCount={visit.photos?.length}
                        onPress={() => handleVisitCardPress(visit)}
                    />
                ))}

                <View style={{ height: Spacing['3xl'] }} />
            </ScrollView>
        </View>
    );
}

function StatItem({
    icon,
    iconColor,
    value,
    label,
}: {
    icon: string;
    iconColor: string;
    value: number;
    label: string;
}) {
    return (
        <View style={styles.statItem}>
            <Ionicons name={icon as any} size={16} color={iconColor} />
            <Text style={[styles.statValue, { color: iconColor }]}>{value}</Text>
            <Text style={styles.statLabel}>{label}</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: Colors.backgroundSecondary },
    scrollContent: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.md },

    // Header
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: Spacing.lg,
    },
    headerLeft: {},
    greeting: { ...Typography.bodySmall, color: Colors.textSecondary },
    userName: { ...Typography.h3, color: Colors.textPrimary },
    headerRight: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
    syncBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: Colors.successLight,
        paddingHorizontal: Spacing.sm,
        paddingVertical: Spacing.xs,
        borderRadius: BorderRadius.full,
    },
    syncText: { ...Typography.caption, color: Colors.success, fontWeight: '500' },
    syncBadgePending: { backgroundColor: Colors.warningLight },
    syncTextPending: { color: Colors.warning },
    iconButton: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: Colors.gray100,
        justifyContent: 'center',
        alignItems: 'center',
    },
    avatar: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: Colors.primary,
        justifyContent: 'center',
        alignItems: 'center',
    },
    avatarText: { ...Typography.labelSmall, color: Colors.white },

    // Check-in
    checkinBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: Colors.checkinBg,
        borderRadius: BorderRadius.lg,
        padding: Spacing.lg,
        marginBottom: Spacing.lg,
        gap: Spacing.md,
    },
    checkinInfo: { flex: 1 },
    checkinTitle: { ...Typography.label, color: Colors.checkinText },
    checkinTime: { ...Typography.bodySmall, color: Colors.checkinText, fontWeight: '400' },
    checkinMeta: { ...Typography.caption, color: Colors.checkinText, opacity: 0.75 },
    checkinMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 2 },
    checkinMetaDot: { ...Typography.caption, color: Colors.checkinText, opacity: 0.75 },
    checkinToggle: {
        paddingHorizontal: Spacing.md,
        paddingVertical: Spacing.sm,
        borderRadius: BorderRadius.full,
        borderWidth: 1.5,
        borderColor: Colors.checkinText,
    },
    checkinToggleActive: {
        backgroundColor: Colors.checkinText,
        borderColor: Colors.checkinText,
    },
    checkinToggleDisabled: {
        opacity: 0.6,
    },
    checkinToggleText: {
        ...Typography.labelSmall,
        color: Colors.checkinText,
    },
    checkinToggleTextActive: {
        color: Colors.white,
    },

    // Progress
    progressCard: {
        backgroundColor: Colors.white,
        borderRadius: BorderRadius.xl,
        padding: Spacing.xl,
        marginBottom: Spacing.lg,
        ...Shadows.sm,
    },
    progressHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: Spacing.lg,
    },
    progressTitle: { ...Typography.h4, color: Colors.textPrimary },
    progressDate: { ...Typography.caption, color: Colors.textTertiary },
    progressBody: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.xl,
    },
    statsRow: {
        flex: 1,
        flexDirection: 'row',
        justifyContent: 'space-around',
    },
    statItem: {
        alignItems: 'center',
        gap: Spacing.xs,
    },
    statValue: { ...Typography.h3 },
    statLabel: { ...Typography.caption, color: Colors.textTertiary },

    // CTA
    ctaButton: { marginBottom: Spacing.lg },

    // Quick Actions
    quickActions: {
        flexDirection: 'row',
        gap: Spacing.md,
        marginBottom: Spacing['2xl'],
    },
    quickAction: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: Spacing.sm,
        backgroundColor: Colors.white,
        borderRadius: BorderRadius.lg,
        paddingVertical: Spacing.md + 2,
        borderWidth: 1,
        borderColor: Colors.cardBorder,
    },
    quickActionText: { ...Typography.label, color: Colors.textSecondary },

    // Section
    sectionHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: Spacing.md,
    },
    sectionTitle: { ...Typography.h4, color: Colors.textPrimary },
    viewAll: { ...Typography.labelSmall, color: Colors.primary },
});
