/**
 * Navratna — Splash Screen
 * Restores session from SecureStore before routing to Auth or Main.
 */
import React, { useEffect } from 'react';
import { View, Text, StyleSheet, Animated, Image } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Colors, Typography, Spacing } from '../../theme';
import { useAuthStore, useConfigStore } from '../../store';
import type { RootStackParamList } from '../../navigation/types';

type Nav = NativeStackNavigationProp<RootStackParamList, 'Splash'>;

export function SplashScreen() {
    const navigation = useNavigation<Nav>();
    const { restoreSession } = useAuthStore();
    const { loadConfig } = useConfigStore();
    const logoOpacity = React.useRef(new Animated.Value(0)).current;
    const logoScale = React.useRef(new Animated.Value(0.8)).current;

    useEffect(() => {
        Animated.parallel([
            Animated.timing(logoOpacity, {
                toValue: 1,
                duration: 800,
                useNativeDriver: true,
            }),
            Animated.spring(logoScale, {
                toValue: 1,
                friction: 6,
                useNativeDriver: true,
            }),
        ]).start();

        // Restore session from SecureStore, load config, then route
        restoreSession().then(async () => {
            // Load fresh config before navigating (ensures admin changes take effect)
            await loadConfig().catch(() => {/* silent: defaults will be used */});

            // Read the latest state directly from the store (not the stale closure)
            const auth = useAuthStore.getState();
            navigation.reset({
                index: 0,
                routes: [{ name: auth.isAuthenticated ? 'Main' : 'Auth' }],
            });
        });
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []); // Only run once on mount

    return (
        <LinearGradient
            colors={[...Colors.primaryGradient]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.container}
        >
            <Animated.View
                style={[
                    styles.logoContainer,
                    { opacity: logoOpacity, transform: [{ scale: logoScale }] },
                ]}
            >
                <Image
                    source={require('../../../assets/logo.png')}
                    style={styles.logo}
                />
                <Text style={styles.brand}>Navratna</Text>
                <Text style={styles.tagline}>Salon Visit Management</Text>
            </Animated.View>

            <Animated.View style={[styles.footer, { opacity: logoOpacity }]}>
                <Text style={styles.version}>v1.0.0</Text>
            </Animated.View>
        </LinearGradient>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    logoContainer: {
        alignItems: 'center',
    },
    logo: {
        width: 100,
        height: 100,
        borderRadius: 50,
        marginBottom: Spacing['2xl'],
    },
    brand: {
        ...Typography.displayMedium,
        color: Colors.white,
        letterSpacing: 1,
    },
    tagline: {
        ...Typography.bodyLarge,
        color: 'rgba(255, 255, 255, 0.85)',
        marginTop: Spacing.sm,
    },
    footer: {
        position: 'absolute',
        bottom: 60,
    },
    version: {
        ...Typography.caption,
        color: 'rgba(255, 255, 255, 0.6)',
    },
});
