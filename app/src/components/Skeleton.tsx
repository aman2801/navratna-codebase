/**
 * Navratna — Skeleton Loading Component
 * Shimmer placeholders for loading states.
 */
import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, Animated, ViewStyle } from 'react-native';
import { Colors, BorderRadius, Spacing } from '../theme';

interface SkeletonProps {
    width: number | string;
    height: number;
    borderRadius?: number;
    style?: ViewStyle;
}

export function Skeleton({
    width,
    height,
    borderRadius = BorderRadius.sm,
    style,
}: SkeletonProps) {
    const anim = useRef(new Animated.Value(0.3)).current;

    useEffect(() => {
        const pulse = Animated.loop(
            Animated.sequence([
                Animated.timing(anim, {
                    toValue: 1,
                    duration: 800,
                    useNativeDriver: true,
                }),
                Animated.timing(anim, {
                    toValue: 0.3,
                    duration: 800,
                    useNativeDriver: true,
                }),
            ])
        );
        pulse.start();
        return () => pulse.stop();
    }, [anim]);

    return (
        <Animated.View
            style={[
                styles.skeleton,
                {
                    width: width as any,
                    height,
                    borderRadius,
                    opacity: anim,
                },
                style,
            ]}
        />
    );
}

/** Pre-built skeleton for visit cards */
export function VisitCardSkeleton() {
    return (
        <View style={styles.cardSkeleton}>
            <View style={styles.cardRow}>
                <Skeleton width="60%" height={18} />
                <Skeleton width={80} height={24} borderRadius={BorderRadius.full} />
            </View>
            <Skeleton width="80%" height={14} style={styles.mt} />
            <Skeleton width="50%" height={14} style={styles.mt} />
        </View>
    );
}

const styles = StyleSheet.create({
    skeleton: {
        backgroundColor: Colors.gray200,
    },
    cardSkeleton: {
        backgroundColor: Colors.white,
        borderRadius: BorderRadius.lg,
        borderWidth: 1,
        borderColor: Colors.cardBorder,
        padding: Spacing.lg,
        marginBottom: Spacing.md,
    },
    cardRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: Spacing.sm,
    },
    mt: {
        marginTop: Spacing.sm,
    },
});
