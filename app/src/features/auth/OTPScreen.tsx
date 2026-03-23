/**
 * Navratna — OTP Verification Screen
 * 6-digit OTP entry with auto-advance, resend timer.
 */
import React, { useState, useRef, useCallback, useEffect } from 'react';
import {
    View, Text, StyleSheet, TextInput,
    KeyboardAvoidingView, Platform, TouchableOpacity,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme';
import { Button, useToast } from '../../components';
import { useAuthStore } from '../../store';
import type { RootStackParamList } from '../../navigation/types';

type Nav   = NativeStackNavigationProp<RootStackParamList, 'OTP'>;
type Route = RouteProp<RootStackParamList, 'OTP'>;

const OTP_LENGTH = 6;
const RESEND_SECONDS = 60;
const MAX_ATTEMPTS = 3;

export function OTPScreen() {
    const navigation = useNavigation<Nav>();
    const route = useRoute<Route>();
    const { mobile } = route.params;
    const { verifyOtp, requestOtp, isLoading } = useAuthStore();
    const { show } = useToast();
    const insets = useSafeAreaInsets();

    const [digits, setDigits] = useState<string[]>(Array(OTP_LENGTH).fill(''));
    const [resendSeconds, setResendSeconds] = useState(RESEND_SECONDS);
    const [attempts, setAttempts] = useState(0);
    const [lockedOut, setLockedOut] = useState(false);
    const inputRefs = useRef<Array<TextInput | null>>(Array(OTP_LENGTH).fill(null));

    // Resend countdown
    useEffect(() => {
        if (resendSeconds <= 0) return;
        const interval = setInterval(() => setResendSeconds((s) => s - 1), 1000);
        return () => clearInterval(interval);
    }, [resendSeconds]);

    const handleDigitChange = useCallback((text: string, index: number) => {
        const digit = text.replace(/\D/g, '').slice(-1); // keep only last digit
        const newDigits = [...digits];
        newDigits[index] = digit;
        setDigits(newDigits);
        if (digit && index < OTP_LENGTH - 1) {
            inputRefs.current[index + 1]?.focus();
        }
    }, [digits]);

    const handleKeyPress = useCallback((key: string, index: number) => {
        if (key === 'Backspace' && !digits[index] && index > 0) {
            inputRefs.current[index - 1]?.focus();
        }
    }, [digits]);

    const handleVerify = useCallback(async () => {
        if (lockedOut) return;
        const otp = digits.join('');
        if (otp.length !== OTP_LENGTH) {
            show('error', 'Please enter the complete 6-digit OTP');
            return;
        }
        try {
            await verifyOtp(mobile, otp);
            navigation.reset({ index: 0, routes: [{ name: 'Main' }] });
        } catch (err: any) {
            const newAttempts = attempts + 1;
            setAttempts(newAttempts);

            if (newAttempts >= MAX_ATTEMPTS) {
                setLockedOut(true);
                show('error', 'Too many failed attempts. Please request a new OTP.');
                setTimeout(() => navigation.goBack(), 2000);
            } else {
                const msg = err?.response?.data?.message ?? err?.response?.data?.error ?? 'Invalid OTP. Please try again.';
                show('error', msg);
            }
            // Clear digits on failure
            setDigits(Array(OTP_LENGTH).fill(''));
            inputRefs.current[0]?.focus();
        }
    }, [digits, mobile, verifyOtp, navigation, show, attempts, lockedOut]);

    const handleResend = useCallback(async () => {
        if (resendSeconds > 0) return;
        try {
            await requestOtp(mobile);
            setResendSeconds(RESEND_SECONDS);
            setDigits(Array(OTP_LENGTH).fill(''));
            setAttempts(0);
            setLockedOut(false);
            show('info', 'New OTP sent successfully');
        } catch {
            show('error', 'Failed to resend OTP');
        }
    }, [resendSeconds, mobile, requestOtp, show]);

    const maskedMobile = `+91 XXXXXX${mobile.slice(-4)}`;

    return (
        <View style={styles.container}>
            <LinearGradient
                colors={[...Colors.primaryGradient]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[styles.header, { paddingTop: insets.top + Spacing['3xl'] }]}
            >
                <Text style={styles.headerTitle}>Verify OTP</Text>
                <Text style={styles.headerSubtitle}>
                    OTP sent to {maskedMobile}
                </Text>
            </LinearGradient>

            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                style={styles.formWrapper}
            >
                <View style={styles.card}>
                    {/* OTP Input Boxes */}
                    <View style={styles.otpRow}>
                        {digits.map((digit, index) => (
                            <TextInput
                                key={index}
                                ref={(ref) => { inputRefs.current[index] = ref; }}
                                style={[styles.otpBox, digit ? styles.otpBoxFilled : null, lockedOut && styles.otpBoxDisabled]}
                                value={digit}
                                onChangeText={(text) => handleDigitChange(text, index)}
                                onKeyPress={({ nativeEvent }) => handleKeyPress(nativeEvent.key, index)}
                                keyboardType="number-pad"
                                maxLength={1}
                                selectTextOnFocus
                                autoFocus={index === 0}
                                editable={!lockedOut}
                            />
                        ))}
                    </View>

                    {attempts > 0 && !lockedOut && (
                        <Text style={styles.attemptsHint}>
                            {MAX_ATTEMPTS - attempts} attempt{MAX_ATTEMPTS - attempts !== 1 ? 's' : ''} remaining
                        </Text>
                    )}

                    <Button
                        title={lockedOut ? 'Locked' : 'Verify OTP'}
                        onPress={handleVerify}
                        loading={isLoading}
                        disabled={lockedOut}
                        style={styles.verifyButton}
                    />

                    {/* Resend */}
                    <View style={styles.resendRow}>
                        <Text style={styles.resendText}>Didn't receive OTP? </Text>
                        <TouchableOpacity onPress={handleResend} disabled={resendSeconds > 0}>
                            <Text style={[styles.resendLink, resendSeconds > 0 && styles.resendDisabled]}>
                                {resendSeconds > 0 ? `Resend in ${resendSeconds}s` : 'Resend OTP'}
                            </Text>
                        </TouchableOpacity>
                    </View>

                    <TouchableOpacity
                        style={styles.changeNumber}
                        onPress={() => navigation.goBack()}
                    >
                        <Text style={styles.changeNumberText}>← Change Mobile Number</Text>
                    </TouchableOpacity>
                </View>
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
    headerTitle: { ...Typography.h1, color: Colors.white, marginBottom: Spacing.xs },
    headerSubtitle: { ...Typography.body, color: 'rgba(255,255,255,0.85)', textAlign: 'center' },
    formWrapper: { flex: 1, marginTop: -Spacing['3xl'], paddingHorizontal: Spacing.lg },
    card: {
        backgroundColor: Colors.white,
        borderRadius: BorderRadius.xl,
        padding: Spacing['2xl'],
        ...Shadows.lg,
    },
    otpRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: Spacing['2xl'] },
    otpBox: {
        width: 44, height: 52,
        borderWidth: 1.5, borderColor: Colors.gray200,
        borderRadius: BorderRadius.md,
        textAlign: 'center',
        ...Typography.h2,
        color: Colors.textPrimary,
    },
    otpBoxFilled: { borderColor: Colors.primary, backgroundColor: `${Colors.primary}10` },
    otpBoxDisabled: { borderColor: Colors.gray200, backgroundColor: Colors.gray100, opacity: 0.5 },
    attemptsHint: { ...Typography.bodySmall, color: Colors.error, textAlign: 'center', marginBottom: Spacing.md },
    verifyButton: { marginBottom: Spacing.lg },
    resendRow: { flexDirection: 'row', justifyContent: 'center', marginBottom: Spacing.md },
    resendText: { ...Typography.bodySmall, color: Colors.textSecondary },
    resendLink: { ...Typography.bodySmall, color: Colors.primary, fontWeight: '600' },
    resendDisabled: { color: Colors.textTertiary },
    changeNumber: { alignItems: 'center', paddingTop: Spacing.sm },
    changeNumberText: { ...Typography.labelSmall, color: Colors.textSecondary },
});
