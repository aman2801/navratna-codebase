/**
 * Navratna — Language Screen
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
import { Header, useToast } from '../../components';
import type { RootStackParamList } from '../../navigation/types';

type Nav = NativeStackNavigationProp<RootStackParamList>;

interface Language {
    code: string;
    name: string;
    nativeName: string;
    flag: string;
}

const LANGUAGES: Language[] = [
    { code: 'en', name: 'English', nativeName: 'English', flag: '🇬🇧' },
    { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', flag: '🇮🇳' },
    { code: 'mr', name: 'Marathi', nativeName: 'मराठी', flag: '🇮🇳' },
    { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்', flag: '🇮🇳' },
    { code: 'te', name: 'Telugu', nativeName: 'తెలుగు', flag: '🇮🇳' },
    { code: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ', flag: '🇮🇳' },
];

export function LanguageScreen() {
    const navigation = useNavigation<Nav>();
    const insets = useSafeAreaInsets();
    const { show } = useToast();
    const [selected, setSelected] = useState('en');

    const handleSelect = (code: string) => {
        setSelected(code);
        const lang = LANGUAGES.find((l) => l.code === code);
        show('success', `Language changed to ${lang?.name ?? code}.`);
    };

    return (
        <View style={styles.container}>
            <Header title="Language" onBack={() => navigation.goBack()} />

            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + Spacing['3xl'] }]}
            >
                <Text style={styles.hint}>
                    Select your preferred language for the app interface.
                </Text>

                <View style={styles.card}>
                    {LANGUAGES.map((lang, idx) => {
                        const isSelected = selected === lang.code;
                        return (
                            <TouchableOpacity
                                key={lang.code}
                                style={[
                                    styles.langRow,
                                    idx < LANGUAGES.length - 1 && styles.rowBorder,
                                    isSelected && styles.langRowSelected,
                                ]}
                                onPress={() => handleSelect(lang.code)}
                                activeOpacity={0.7}
                            >
                                <Text style={styles.flag}>{lang.flag}</Text>
                                <View style={styles.langText}>
                                    <Text style={[styles.langName, isSelected && styles.langNameSelected]}>
                                        {lang.name}
                                    </Text>
                                    <Text style={styles.langNative}>{lang.nativeName}</Text>
                                </View>
                                {isSelected && (
                                    <Ionicons name="checkmark-circle" size={22} color={Colors.primary} />
                                )}
                            </TouchableOpacity>
                        );
                    })}
                </View>

                <View style={styles.infoCard}>
                    <Ionicons name="information-circle-outline" size={18} color={Colors.textTertiary} />
                    <Text style={styles.infoText}>
                        More language options will be available in future updates.
                    </Text>
                </View>
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: Colors.backgroundSecondary },
    scrollContent: { paddingHorizontal: Spacing.lg },

    hint: {
        ...Typography.body,
        color: Colors.textTertiary,
        marginBottom: Spacing.lg,
        paddingTop: Spacing.sm,
    },

    card: {
        backgroundColor: Colors.white,
        borderRadius: BorderRadius.xl,
        ...Shadows.sm,
        marginBottom: Spacing.lg,
    },
    langRow: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: Spacing.lg,
        gap: Spacing.md,
    },
    rowBorder: { borderBottomWidth: 1, borderBottomColor: Colors.border },
    langRowSelected: { backgroundColor: Colors.primarySoft },
    flag: { fontSize: 24 },
    langText: { flex: 1 },
    langName: { ...Typography.label, color: Colors.textPrimary },
    langNameSelected: { color: Colors.primary },
    langNative: { ...Typography.caption, color: Colors.textTertiary, marginTop: 2 },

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
