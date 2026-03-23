/**
 * Navratna — Personal Information Screen
 */
import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    ActivityIndicator,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme';
import { Header } from '../../components';
import { useAuthStore } from '../../store';
import { profileApi } from '../../services/profileApi';
import type { RootStackParamList } from '../../navigation/types';

type Nav = NativeStackNavigationProp<RootStackParamList>;

interface InfoRow {
    label: string;
    value: string;
    icon: string;
}

const ROLE_LABELS: Record<string, string> = {
    sales_rep: 'Sales Representative',
    manager: 'Manager',
    admin: 'Admin',
};

function formatDate(d: string | null | undefined): string {
    if (!d) return '—';
    const date = new Date(d + 'T00:00:00');
    if (isNaN(date.getTime())) return d;
    return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function PersonalInfoScreen() {
    const navigation = useNavigation<Nav>();
    const insets = useSafeAreaInsets();
    const user = useAuthStore((s) => s.user);
    const [profile, setProfile] = useState<any>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        profileApi.getProfile()
            .then((r) => setProfile(r.data))
            .catch(() => {})
            .finally(() => setLoading(false));
    }, []);

    const p = profile;
    const roleName = ROLE_LABELS[p?.role ?? user?.role ?? ''] ?? p?.role ?? user?.role ?? '—';

    const rows: InfoRow[] = [
        { label: 'Full Name', value: p?.name ?? user?.name ?? '—', icon: 'person-outline' },
        { label: 'Employee ID', value: p?.employeeId ?? user?.employeeId ?? '—', icon: 'card-outline' },
        { label: 'Role', value: roleName, icon: 'briefcase-outline' },
        { label: 'Phone', value: p?.phone ?? '—', icon: 'call-outline' },
        { label: 'Email', value: p?.email ?? '—', icon: 'mail-outline' },
        { label: 'Territory', value: p?.territory ?? '—', icon: 'map-outline' },
        { label: 'Reporting Manager', value: p?.managerName ?? '—', icon: 'people-outline' },
        { label: 'Date of Joining', value: formatDate(p?.joinDate), icon: 'calendar-outline' },
    ];

    if (loading) {
        return (
            <View style={styles.container}>
                <Header title="Personal Information" onBack={() => navigation.goBack()} />
                <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
                    <ActivityIndicator size="large" color={Colors.primary} />
                </View>
            </View>
        );
    }

    return (
        <View style={styles.container}>
            <Header title="Personal Information" onBack={() => navigation.goBack()} />

            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + Spacing['3xl'] }]}
            >
                {/* Avatar */}
                <View style={styles.avatarCard}>
                    <View style={styles.avatar}>
                        <Text style={styles.avatarText}>{p?.initials ?? user?.initials ?? '??'}</Text>
                    </View>
                    <Text style={styles.name}>{p?.name ?? user?.name ?? '—'}</Text>
                    <Text style={styles.role}>{roleName}</Text>
                </View>

                {/* Info rows */}
                <View style={styles.card}>
                    {rows.map((row, idx) => (
                        <View
                            key={row.label}
                            style={[styles.row, idx < rows.length - 1 && styles.rowBorder]}
                        >
                            <View style={styles.iconWrap}>
                                <Ionicons name={row.icon as any} size={18} color={Colors.primary} />
                            </View>
                            <View style={styles.rowText}>
                                <Text style={styles.rowLabel}>{row.label}</Text>
                                <Text style={styles.rowValue}>{row.value}</Text>
                            </View>
                        </View>
                    ))}
                </View>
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
    avatar: {
        width: 72,
        height: 72,
        borderRadius: 36,
        backgroundColor: Colors.primary,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: Spacing.md,
    },
    avatarText: { ...Typography.h2, color: Colors.white },
    name: { ...Typography.h3, color: Colors.textPrimary, marginBottom: 4 },
    role: { ...Typography.body, color: Colors.textTertiary },

    card: {
        backgroundColor: Colors.white,
        borderRadius: BorderRadius.xl,
        ...Shadows.sm,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: Spacing.lg,
        gap: Spacing.md,
    },
    rowBorder: {
        borderBottomWidth: 1,
        borderBottomColor: Colors.border,
    },
    iconWrap: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: Colors.primarySoft,
        justifyContent: 'center',
        alignItems: 'center',
    },
    rowText: { flex: 1 },
    rowLabel: { ...Typography.caption, color: Colors.textTertiary, marginBottom: 2 },
    rowValue: { ...Typography.label, color: Colors.textPrimary },
});
