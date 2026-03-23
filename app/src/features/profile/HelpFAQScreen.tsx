/**
 * Navratna — Help & FAQ Screen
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

interface FAQItem {
    question: string;
    answer: string;
}

const FAQ_DATA: FAQItem[] = [
    {
        question: 'How do I start a visit?',
        answer: 'Tap "Start Next Visit" on the Home screen, or go to the Visits tab and select a salon. You will need to validate your GPS location first.',
    },
    {
        question: 'Why is my visit not syncing?',
        answer: 'Check your internet connection. If on mobile data, make sure "Wi-Fi Only" is disabled in Sync Settings. Pending visits sync automatically when connected.',
    },
    {
        question: 'How many photos do I need per visit?',
        answer: 'A minimum of 4 photos are required to complete a visit — product display, shelf arrangement, and at least 2 customer-facing shots.',
    },
    {
        question: 'Can I edit a visit after submission?',
        answer: 'Visits can be edited within 24 hours of submission. Contact your Reporting Manager if you need changes after that window.',
    },
    {
        question: 'How do I place a product order?',
        answer: 'During a visit, on the Review screen tap "Add Product Order". Select products and quantities, then tap "Place Order". The order is linked to that visit.',
    },
    {
        question: 'What is the check-in feature?',
        answer: 'Check-in records your location at the start of your work day. It is required before starting any visit. Tap "Check In" on the Home screen.',
    },
    {
        question: 'Who do I contact for support?',
        answer: 'Email: support@navratna.com\nPhone: 1800-123-4567 (Mon–Sat, 9 AM – 6 PM)\nYour RM is also available for field-related queries.',
    },
];

export function HelpFAQScreen() {
    const navigation = useNavigation<Nav>();
    const insets = useSafeAreaInsets();
    const [expanded, setExpanded] = useState<number | null>(null);

    const toggle = (idx: number) => {
        setExpanded(expanded === idx ? null : idx);
    };

    return (
        <View style={styles.container}>
            <Header title="Help & FAQ" onBack={() => navigation.goBack()} />

            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + Spacing['3xl'] }]}
            >
                {/* Contact card */}
                <View style={styles.contactCard}>
                    <View style={styles.contactRow}>
                        <View style={styles.contactIconWrap}>
                            <Ionicons name="mail-outline" size={20} color={Colors.primary} />
                        </View>
                        <View>
                            <Text style={styles.contactLabel}>Email Support</Text>
                            <Text style={styles.contactValue}>support@navratna.com</Text>
                        </View>
                    </View>
                    <View style={styles.contactDivider} />
                    <View style={styles.contactRow}>
                        <View style={styles.contactIconWrap}>
                            <Ionicons name="call-outline" size={20} color={Colors.primary} />
                        </View>
                        <View>
                            <Text style={styles.contactLabel}>Phone Support</Text>
                            <Text style={styles.contactValue}>1800-123-4567</Text>
                        </View>
                    </View>
                </View>

                {/* FAQ */}
                <Text style={styles.sectionLabel}>Frequently Asked Questions</Text>
                <View style={styles.faqCard}>
                    {FAQ_DATA.map((item, idx) => {
                        const isOpen = expanded === idx;
                        return (
                            <View key={idx} style={[styles.faqItem, idx < FAQ_DATA.length - 1 && styles.faqBorder]}>
                                <TouchableOpacity
                                    style={styles.faqQuestion}
                                    onPress={() => toggle(idx)}
                                    activeOpacity={0.7}
                                >
                                    <Text style={[styles.questionText, isOpen && styles.questionTextActive]}>
                                        {item.question}
                                    </Text>
                                    <Ionicons
                                        name={isOpen ? 'chevron-up' : 'chevron-down'}
                                        size={16}
                                        color={isOpen ? Colors.primary : Colors.gray400}
                                    />
                                </TouchableOpacity>
                                {isOpen && (
                                    <Text style={styles.answerText}>{item.answer}</Text>
                                )}
                            </View>
                        );
                    })}
                </View>
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: Colors.backgroundSecondary },
    scrollContent: { paddingHorizontal: Spacing.lg },

    contactCard: {
        backgroundColor: Colors.white,
        borderRadius: BorderRadius.xl,
        padding: Spacing.lg,
        marginBottom: Spacing.lg,
        ...Shadows.sm,
    },
    contactRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.md,
        paddingVertical: Spacing.sm,
    },
    contactIconWrap: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: Colors.primarySoft,
        justifyContent: 'center',
        alignItems: 'center',
    },
    contactLabel: { ...Typography.caption, color: Colors.textTertiary },
    contactValue: { ...Typography.label, color: Colors.textPrimary },
    contactDivider: { height: 1, backgroundColor: Colors.border, marginVertical: Spacing.sm },

    sectionLabel: {
        ...Typography.label,
        color: Colors.textSecondary,
        textTransform: 'uppercase',
        fontSize: 11,
        letterSpacing: 1,
        marginBottom: Spacing.sm,
        marginLeft: Spacing.xs,
    },

    faqCard: {
        backgroundColor: Colors.white,
        borderRadius: BorderRadius.xl,
        ...Shadows.sm,
    },
    faqItem: { paddingHorizontal: Spacing.lg },
    faqBorder: { borderBottomWidth: 1, borderBottomColor: Colors.border },
    faqQuestion: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: Spacing.lg,
        gap: Spacing.md,
    },
    questionText: { ...Typography.label, color: Colors.textPrimary, flex: 1 },
    questionTextActive: { color: Colors.primary },
    answerText: {
        ...Typography.body,
        color: Colors.textSecondary,
        lineHeight: 22,
        paddingBottom: Spacing.lg,
    },
});
