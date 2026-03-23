/**
 * Navratna — Terms & Privacy Screen
 */
import React, { useState } from 'react';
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
import { Header } from '../../components';
import type { RootStackParamList } from '../../navigation/types';

type Nav = NativeStackNavigationProp<RootStackParamList>;

type Tab = 'terms' | 'privacy';

const TERMS_CONTENT = `1. ACCEPTANCE OF TERMS

By using the Navratna Sales App, you agree to these Terms of Service. If you do not agree, do not use the app.

2. USE OF THE APP

This app is provided exclusively for authorised Navratna sales personnel. Your credentials are personal and must not be shared.

3. DATA COLLECTION

The app collects GPS location, visit photos, and order data strictly for business reporting purposes. No personal data is shared with third parties outside Navratna.

4. INTELLECTUAL PROPERTY

All content, branding, and code within this app are the property of Navratna Industries Pvt. Ltd. Unauthorised copying or distribution is prohibited.

5. TERMINATION

Access may be revoked at any time if the Terms are violated or employment is terminated.

6. LIMITATION OF LIABILITY

Navratna is not liable for data loss due to device failure or network issues. Always ensure sync before closing the app.

7. UPDATES

Terms may be updated periodically. Continued use of the app constitutes acceptance of revised terms.`;

const PRIVACY_CONTENT = `PRIVACY POLICY — Navratna Sales App

Last updated: February 2026

1. DATA WE COLLECT

• Location data: GPS coordinates during check-in and visits
• Photos: Images captured during salon visits
• Usage data: Screens visited, actions performed within the app
• Device info: OS version and device model (for support purposes)

2. HOW WE USE YOUR DATA

All data is used solely for:
• Verifying visit authenticity
• Generating sales and attendance reports
• Product order management
• Providing technical support

3. DATA STORAGE

Data is stored securely on Navratna servers hosted in India, compliant with Indian IT Act 2000.

4. DATA SHARING

We do not sell your data. Data may be shared internally with your reporting manager and senior management for performance reviews.

5. RETENTION

Visit data is retained for 3 years. Attendance data is retained for 5 years as per company policy.

6. YOUR RIGHTS

You may request a copy of your data or raise data concerns by contacting: privacy@navratna.com

7. CONTACT

Privacy Officer: Navratna Industries Pvt. Ltd.
Email: privacy@navratna.com`;

export function TermsPrivacyScreen() {
    const navigation = useNavigation<Nav>();
    const insets = useSafeAreaInsets();
    const [activeTab, setActiveTab] = useState<Tab>('terms');

    return (
        <View style={styles.container}>
            <Header title="Terms & Privacy" onBack={() => navigation.goBack()} />

            {/* Tab switcher */}
            <View style={styles.tabRow}>
                <TouchableOpacity
                    style={[styles.tab, activeTab === 'terms' && styles.tabActive]}
                    onPress={() => setActiveTab('terms')}
                >
                    <Ionicons
                        name="document-text-outline"
                        size={16}
                        color={activeTab === 'terms' ? Colors.primary : Colors.textTertiary}
                    />
                    <Text style={[styles.tabText, activeTab === 'terms' && styles.tabTextActive]}>
                        Terms of Service
                    </Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.tab, activeTab === 'privacy' && styles.tabActive]}
                    onPress={() => setActiveTab('privacy')}
                >
                    <Ionicons
                        name="shield-checkmark-outline"
                        size={16}
                        color={activeTab === 'privacy' ? Colors.primary : Colors.textTertiary}
                    />
                    <Text style={[styles.tabText, activeTab === 'privacy' && styles.tabTextActive]}>
                        Privacy Policy
                    </Text>
                </TouchableOpacity>
            </View>

            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + Spacing['3xl'] }]}
            >
                <View style={styles.contentCard}>
                    <Text style={styles.contentText}>
                        {activeTab === 'terms' ? TERMS_CONTENT : PRIVACY_CONTENT}
                    </Text>
                </View>

                <View style={styles.footer}>
                    <Ionicons name="shield-outline" size={16} color={Colors.textTertiary} />
                    <Text style={styles.footerText}>
                        Navratna Industries Pvt. Ltd. · navratna.com/privacy
                    </Text>
                </View>
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: Colors.backgroundSecondary },

    tabRow: {
        flexDirection: 'row',
        paddingHorizontal: Spacing.lg,
        paddingVertical: Spacing.sm,
        gap: Spacing.sm,
        backgroundColor: Colors.white,
        borderBottomWidth: 1,
        borderBottomColor: Colors.border,
    },
    tab: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: Spacing.xs,
        paddingVertical: Spacing.sm,
        borderRadius: BorderRadius.lg,
    },
    tabActive: {
        backgroundColor: Colors.primarySoft,
    },
    tabText: { ...Typography.caption, color: Colors.textTertiary, fontWeight: '500' },
    tabTextActive: { color: Colors.primary, fontWeight: '700' },

    scrollContent: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.lg },

    contentCard: {
        backgroundColor: Colors.white,
        borderRadius: BorderRadius.xl,
        padding: Spacing.xl,
        ...Shadows.sm,
        marginBottom: Spacing.lg,
    },
    contentText: {
        ...Typography.body,
        color: Colors.textSecondary,
        lineHeight: 24,
    },

    footer: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: Spacing.xs,
    },
    footerText: { ...Typography.caption, color: Colors.textTertiary },
});
