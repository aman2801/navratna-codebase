/**
 * Navratna — Profile Screen
 * User profile, settings, and logout.
 */
import React, { useEffect, useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme';
import { Header, useToast } from '../../components';
import { useAuthStore } from '../../store';
import { profileApi, type UserStats } from '../../services/profileApi';
import type { RootStackParamList } from '../../navigation/types';

type Nav = NativeStackNavigationProp<RootStackParamList>;

interface MenuItem {
    icon: string;
    label: string;
    subtitle?: string;
    onPress?: () => void;
    color?: string;
    showChevron?: boolean;
}

export function ProfileScreen() {
    const navigation = useNavigation<Nav>();
    const insets = useSafeAreaInsets();
    const user = useAuthStore((s) => s.user);
    const logout = useAuthStore((s) => s.logout);
    const { show } = useToast();
    const [stats, setStats] = useState<UserStats | null>(null);

    useEffect(() => {
        profileApi.getStats().then((r) => setStats(r.data)).catch(() => {});
    }, []);

    const handleLogout = () => {
        logout();
        show('info', 'Signed out successfully.');
        navigation.reset({ index: 0, routes: [{ name: 'Auth' }] });
    };

    const handleAvatarUpload = () => {
        show('info', 'Photo upload coming soon.');
    };

    const menuSections: { title: string; items: MenuItem[] }[] = [
        {
            title: 'Account',
            items: [
                {
                    icon: 'person-outline',
                    label: 'Personal Information',
                    subtitle: user?.name ?? '...',
                    showChevron: true,
                    onPress: () => navigation.navigate('PersonalInfo'),
                },
                {
                    icon: 'calendar-outline',
                    label: 'Attendance',
                    subtitle: 'View your monthly attendance',
                    showChevron: true,
                    onPress: () => navigation.navigate('Attendance'),
                },
            ],
        },
        {
            title: 'App Settings',
            items: [
                {
                    icon: 'cloud-outline',
                    label: 'Sync Settings',
                    subtitle: 'Auto-sync enabled',
                    showChevron: true,
                    onPress: () => navigation.navigate('SyncSettings'),
                },
                {
                    icon: 'language-outline',
                    label: 'Language',
                    subtitle: 'English',
                    showChevron: true,
                    onPress: () => navigation.navigate('Language'),
                },
            ],
        },
        {
            title: 'Support',
            items: [
                {
                    icon: 'help-circle-outline',
                    label: 'Help & FAQ',
                    showChevron: true,
                    onPress: () => navigation.navigate('HelpFAQ'),
                },
                {
                    icon: 'document-text-outline',
                    label: 'Terms & Privacy',
                    showChevron: true,
                    onPress: () => navigation.navigate('TermsPrivacy'),
                },
                {
                    icon: 'information-circle-outline',
                    label: 'App Version',
                    subtitle: 'v1.0.0 (Build 1)',
                    showChevron: false,
                },
            ],
        },
    ];

    return (
        <View style={styles.container}>
            <Header title="Profile" onBack={() => navigation.goBack()} />

            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + Spacing['3xl'] }]}
            >
                {/* Avatar + Name Card */}
                <View style={styles.avatarCard}>
                    <TouchableOpacity onPress={handleAvatarUpload} activeOpacity={0.8}>
                        <View style={styles.avatarWrap}>
                            <View style={styles.avatarLarge}>
                                <Text style={styles.avatarLargeText}>{user?.initials ?? '--'}</Text>
                            </View>
                            <View style={styles.cameraOverlay}>
                                <Ionicons name="camera" size={14} color={Colors.white} />
                            </View>
                        </View>
                    </TouchableOpacity>
                    <Text style={styles.profileName}>{user?.name ?? '...'}</Text>
                    <Text style={styles.profileRole}>{user?.role ?? '...'}</Text>
                    <View style={styles.idBadge}>
                        <Ionicons name="card-outline" size={14} color={Colors.primary} />
                        <Text style={styles.idText}>ID: {user?.employeeId ?? '---'}</Text>
                    </View>
                </View>

                {/* Stats row */}
                <View style={styles.statsRow}>
                    <View style={styles.statItem}>
                        <Text style={styles.statValue}>{stats?.totalVisits ?? '—'}</Text>
                        <Text style={styles.statLabel}>Total Visits</Text>
                    </View>
                    <View style={styles.statDivider} />
                    <View style={styles.statItem}>
                        <Text style={styles.statValue}>{stats?.totalSalons ?? '—'}</Text>
                        <Text style={styles.statLabel}>Salons</Text>
                    </View>
                    <View style={styles.statDivider} />
                    <View style={styles.statItem}>
                        <Text style={styles.statValue}>{stats != null ? `${stats.syncRate}%` : '—'}</Text>
                        <Text style={styles.statLabel}>Sync Rate</Text>
                    </View>
                </View>

                {/* Menu sections */}
                {menuSections.map((section) => (
                    <View key={section.title} style={styles.section}>
                        <Text style={styles.sectionTitle}>{section.title}</Text>
                        <View style={styles.sectionCard}>
                            {section.items.map((item, idx) => (
                                <TouchableOpacity
                                    key={item.label}
                                    style={[
                                        styles.menuItem,
                                        idx < section.items.length - 1 && styles.menuItemBorder,
                                    ]}
                                    onPress={item.onPress}
                                    activeOpacity={item.onPress ? 0.7 : 1}
                                >
                                    <View style={styles.menuIconCircle}>
                                        <Ionicons
                                            name={item.icon as any}
                                            size={18}
                                            color={item.color ?? Colors.textSecondary}
                                        />
                                    </View>
                                    <View style={styles.menuTextArea}>
                                        <Text style={[styles.menuLabel, item.color ? { color: item.color } : null]}>
                                            {item.label}
                                        </Text>
                                        {item.subtitle && (
                                            <Text style={styles.menuSubtitle}>{item.subtitle}</Text>
                                        )}
                                    </View>
                                    {item.showChevron && (
                                        <Ionicons name="chevron-forward" size={16} color={Colors.gray400} />
                                    )}
                                </TouchableOpacity>
                            ))}
                        </View>
                    </View>
                ))}

                {/* Logout button */}
                <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
                    <Ionicons name="log-out-outline" size={20} color={Colors.error} />
                    <Text style={styles.logoutText}>Sign Out</Text>
                </TouchableOpacity>
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: Colors.backgroundSecondary },
    scrollContent: { paddingHorizontal: Spacing.lg },

    avatarCard: {
        alignItems: 'center',
        backgroundColor: Colors.white,
        borderRadius: BorderRadius.xl,
        padding: Spacing['2xl'],
        marginBottom: Spacing.lg,
        ...Shadows.sm,
    },
    avatarWrap: {
        position: 'relative',
        marginBottom: Spacing.md,
    },
    avatarLarge: {
        width: 72,
        height: 72,
        borderRadius: 36,
        backgroundColor: Colors.primary,
        justifyContent: 'center',
        alignItems: 'center',
    },
    avatarLargeText: { ...Typography.h2, color: Colors.white },
    cameraOverlay: {
        position: 'absolute',
        bottom: 0,
        right: 0,
        width: 24,
        height: 24,
        borderRadius: 12,
        backgroundColor: Colors.primaryDark,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 2,
        borderColor: Colors.white,
    },
    profileName: { ...Typography.h3, color: Colors.textPrimary, marginBottom: 2 },
    profileRole: { ...Typography.body, color: Colors.textTertiary, marginBottom: Spacing.md },
    idBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: Colors.primarySoft,
        paddingHorizontal: Spacing.md,
        paddingVertical: Spacing.xs,
        borderRadius: BorderRadius.full,
    },
    idText: { ...Typography.caption, color: Colors.primary, fontWeight: '600' },

    statsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: Colors.white,
        borderRadius: BorderRadius.xl,
        padding: Spacing.xl,
        marginBottom: Spacing.xl,
        ...Shadows.sm,
    },
    statItem: { flex: 1, alignItems: 'center' },
    statValue: { ...Typography.h3, color: Colors.textPrimary },
    statLabel: { ...Typography.caption, color: Colors.textTertiary, marginTop: 2 },
    statDivider: { width: 1, height: 32, backgroundColor: Colors.border },

    section: { marginBottom: Spacing.lg },
    sectionTitle: {
        ...Typography.label,
        color: Colors.textSecondary,
        textTransform: 'uppercase',
        marginBottom: Spacing.sm,
        marginLeft: Spacing.xs,
        fontSize: 11,
        letterSpacing: 1,
    },
    sectionCard: {
        backgroundColor: Colors.white,
        borderRadius: BorderRadius.xl,
        ...Shadows.sm,
    },
    menuItem: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: Spacing.lg,
        gap: Spacing.md,
    },
    menuItemBorder: {
        borderBottomWidth: 1,
        borderBottomColor: Colors.border,
    },
    menuIconCircle: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: Colors.gray100,
        justifyContent: 'center',
        alignItems: 'center',
    },
    menuTextArea: { flex: 1 },
    menuLabel: { ...Typography.label, color: Colors.textPrimary },
    menuSubtitle: { ...Typography.caption, color: Colors.textTertiary, marginTop: 1 },

    logoutButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: Spacing.sm,
        backgroundColor: Colors.white,
        borderRadius: BorderRadius.xl,
        padding: Spacing.lg,
        borderWidth: 1,
        borderColor: '#FFCDD2',
        marginTop: Spacing.sm,
    },
    logoutText: { ...Typography.label, color: Colors.error },
});
