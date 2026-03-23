/**
 * Navratna — Login Screen (Mobile Number Entry)
 * Promoter enters their 10-digit mobile number; we request an OTP.
 */
import React, { useState, useCallback } from 'react';
import {
    View, Text, StyleSheet, ScrollView,
    KeyboardAvoidingView, Platform, Image,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme';
import { Button, Input, useToast } from '../../components';
import { useAuthStore } from '../../store';
import type { RootStackParamList } from '../../navigation/types';

type Nav = NativeStackNavigationProp<RootStackParamList, 'Auth'>;

export function LoginScreen() {
    const navigation = useNavigation<Nav>();
    const { requestOtp, isLoading } = useAuthStore();
    const { show } = useToast();
    const insets = useSafeAreaInsets();

    const [mobile, setMobile] = useState('');
    const [error, setError] = useState<string | undefined>();

    const validate = useCallback(() => {
        if (!mobile.trim()) { setError('Mobile number is required'); return false; }
        if (!/^\d{10}$/.test(mobile.trim())) { setError('Enter a valid 10-digit mobile number'); return false; }
        setError(undefined);
        return true;
    }, [mobile]);

    const handleSendOtp = useCallback(async () => {
        if (!validate()) return;
        try {
            await requestOtp(mobile.trim());
            navigation.navigate('OTP', { mobile: mobile.trim() });
        } catch (err: any) {
            const msg = err?.response?.data?.error ?? 'Failed to send OTP. Please try again.';
            show('error', msg);
        }
    }, [mobile, validate, requestOtp, navigation, show]);

    return (
        <View style={styles.container}>
            <LinearGradient
                colors={[...Colors.primaryGradient]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[styles.header, { paddingTop: insets.top + Spacing['3xl'] }]}
            >
                <Image
                    source={require('../../../assets/logo.png')}
                    style={styles.headerLogo}
                />
                <Text style={styles.headerTitle}>Navratna</Text>
                <Text style={styles.headerTagline}>Salon Visit Management</Text>
                <Text style={styles.headerSubtitle}>Enter your mobile number to continue</Text>
            </LinearGradient>

            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                style={styles.formWrapper}
            >
                <ScrollView
                    contentContainerStyle={styles.scrollContent}
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                >
                    <View style={styles.card}>
                        <Input
                            label="Mobile Number"
                            placeholder="Enter 10-digit mobile number"
                            value={mobile}
                            onChangeText={(text) => {
                                setMobile(text.replace(/\D/g, '').slice(0, 10));
                                if (error) setError(undefined);
                            }}
                            error={error}
                            keyboardType="number-pad"
                            maxLength={10}
                            leftIcon={<Ionicons name="phone-portrait-outline" size={20} color={Colors.gray400} />}
                        />

                        <Button
                            title="Send OTP"
                            onPress={handleSendOtp}
                            loading={isLoading}
                            style={styles.sendButton}
                        />
                    </View>

                    <View style={[styles.footer, { paddingBottom: insets.bottom + Spacing.lg }]}>
                        <Text style={styles.footerText}>
                            By signing in, you agree to our{' '}
                            <Text style={styles.footerLink}>Terms of Service</Text>
                            {' & '}
                            <Text style={styles.footerLink}>Privacy Policy</Text>
                        </Text>
                    </View>
                </ScrollView>
            </KeyboardAvoidingView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: Colors.backgroundSecondary },
    header: {
        paddingHorizontal: Spacing['2xl'],
        paddingBottom: Spacing['4xl'] + Spacing.lg,
        alignItems: 'center',
    },
    headerLogo: {
        width: 72, height: 72, borderRadius: 36,
        marginBottom: Spacing.lg,
    },
    headerTitle: { ...Typography.h1, color: Colors.white, letterSpacing: 1, marginBottom: 2 },
    headerTagline: { ...Typography.body, color: 'rgba(255,255,255,0.8)', marginBottom: Spacing.xs },
    headerSubtitle: { ...Typography.body, color: 'rgba(255,255,255,0.85)' },
    formWrapper: { flex: 1, marginTop: -Spacing['3xl'] },
    scrollContent: { paddingHorizontal: Spacing.lg, flexGrow: 1 },
    card: {
        backgroundColor: Colors.white,
        borderRadius: BorderRadius.xl,
        padding: Spacing['2xl'],
        ...Shadows.lg,
    },
    sendButton: { marginTop: Spacing.md },
    footer: { alignItems: 'center', paddingTop: Spacing['2xl'], paddingHorizontal: Spacing.xl },
    footerText: { ...Typography.caption, color: Colors.textTertiary, textAlign: 'center', lineHeight: 20 },
    footerLink: { color: Colors.primary, fontWeight: '500' },
});
