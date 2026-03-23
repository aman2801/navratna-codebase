/**
 * Navratna — Visit Done Screen
 * Success state with visit summary and next actions.
 * FULLY WIRED: "Start Next Visit" restarts flow, "Back to Home" exits cleanly.
 */
import React, { useEffect, useRef } from 'react';
import {
    View,
    Text,
    StyleSheet,
    Animated,
} from 'react-native';
import { useNavigation, useRoute, CommonActions } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme';
import { Button } from '../../components';
import type { VisitFlowParamList, RootStackParamList } from '../../navigation/types';
import { useVisitsStore } from '../../store';

type Nav = NativeStackNavigationProp<VisitFlowParamList, 'VisitDone'>;
type Route = RouteProp<VisitFlowParamList, 'VisitDone'>;

export function VisitDoneScreen() {
    const navigation = useNavigation<Nav>();
    const route = useRoute<Route>();
    const { visitId, salonName, photoCount, duration } = route.params;
    const insets = useSafeAreaInsets();
    const { pendingSalons } = useVisitsStore();

    const scaleAnim = useRef(new Animated.Value(0)).current;
    const fadeAnim = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        Animated.sequence([
            Animated.spring(scaleAnim, {
                toValue: 1,
                friction: 5,
                tension: 40,
                useNativeDriver: true,
            }),
            Animated.timing(fadeAnim, {
                toValue: 1,
                duration: 500,
                useNativeDriver: true,
            }),
        ]).start();
    }, [scaleAnim, fadeAnim]);

    // Go back to Home (dismiss the entire VisitFlow modal)
    const handleBackToHome = () => {
        // Use getParent to get the RootNavigator, then go back which dismisses the modal
        const rootNav = navigation.getParent();
        if (rootNav) {
            rootNav.goBack();
        } else {
            navigation.goBack();
        }
    };

    // Start a new visit — dismiss current flow, then navigate to a new VisitFlow
    const handleStartNextVisit = () => {
        const nextSalon = pendingSalons[0];
        if (!nextSalon) {
            handleBackToHome();
            return;
        }
        const rootNav = navigation.getParent();
        if (rootNav) {
            rootNav.dispatch(
                CommonActions.reset({
                    index: 1,
                    routes: [
                        { name: 'Main' },
                        { name: 'VisitFlow', params: { salonId: nextSalon.salonId, salonName: nextSalon.salonName } },
                    ],
                })
            );
        }
    };

    return (
        <View style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
            <View style={styles.content}>
                {/* Success icon */}
                <Animated.View style={[styles.iconCircle, { transform: [{ scale: scaleAnim }] }]}>
                    <Ionicons name="checkmark-circle" size={64} color={Colors.success} />
                </Animated.View>

                <Animated.View style={[styles.textBlock, { opacity: fadeAnim }]}>
                    <Text style={styles.title}>Visit Submitted!</Text>
                    <Text style={styles.subtitle}>
                        Your salon visit has been recorded{'\n'}successfully and will be synced{'\n'}shortly.
                    </Text>
                </Animated.View>

                {/* Summary card */}
                <Animated.View style={[styles.summaryCard, { opacity: fadeAnim }]}>
                    <SummaryRow label="Visit ID" value={visitId} />
                    <SummaryRow label="Salon" value={salonName} />
                    <SummaryRow label="Photos" value={`${photoCount} uploaded`} />
                    <SummaryRow label="Duration" value={duration} />
                    <SummaryRow label="Status" value="Syncing..." isLast />
                </Animated.View>
            </View>

            {/* Actions */}
            <Animated.View style={[styles.actions, { opacity: fadeAnim }]}>
                <Button
                    title={pendingSalons.length > 0 ? 'Start Next Visit  →' : 'Back to Home'}
                    onPress={handleStartNextVisit}
                    icon={<Ionicons name={pendingSalons.length > 0 ? 'add' : 'home-outline'} size={20} color={Colors.white} />}
                />
                <Button
                    title="Back to Home"
                    variant="ghost"
                    onPress={handleBackToHome}
                    icon={<Ionicons name="home-outline" size={18} color={Colors.primary} />}
                    style={styles.homeButton}
                />
            </Animated.View>
        </View>
    );
}

function SummaryRow({
    label,
    value,
    isLast = false,
}: {
    label: string;
    value: string;
    isLast?: boolean;
}) {
    return (
        <View style={[styles.summaryRow, !isLast && styles.summaryRowBorder]}>
            <Text style={styles.summaryLabel}>{label}</Text>
            <Text style={styles.summaryValue}>{value}</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: Colors.white,
    },
    content: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: Spacing['2xl'],
    },

    iconCircle: {
        width: 100,
        height: 100,
        borderRadius: 50,
        backgroundColor: Colors.successLight,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: Spacing['2xl'],
    },

    textBlock: { alignItems: 'center', marginBottom: Spacing['2xl'] },
    title: {
        ...Typography.h2,
        color: Colors.textPrimary,
        marginBottom: Spacing.sm,
    },
    subtitle: {
        ...Typography.body,
        color: Colors.textTertiary,
        textAlign: 'center',
        lineHeight: 22,
    },

    summaryCard: {
        width: '100%',
        backgroundColor: Colors.gray50,
        borderRadius: BorderRadius.xl,
        padding: Spacing.xl,
        ...Shadows.sm,
    },
    summaryRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: Spacing.md,
    },
    summaryRowBorder: {
        borderBottomWidth: 1,
        borderBottomColor: Colors.border,
    },
    summaryLabel: { ...Typography.body, color: Colors.textTertiary },
    summaryValue: { ...Typography.label, color: Colors.textPrimary },

    actions: {
        paddingHorizontal: Spacing.lg,
        paddingBottom: Spacing.lg,
        gap: Spacing.md,
    },
    homeButton: {
        marginTop: -Spacing.xs,
    },
});
