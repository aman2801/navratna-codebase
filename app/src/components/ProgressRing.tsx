/**
 * Navratna — ProgressRing Component
 * Animated circular progress indicator for daily visit targets.
 */
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Colors, Typography, Spacing } from '../theme';

interface ProgressRingProps {
    current: number;
    total: number;
    size?: number;
    strokeWidth?: number;
}

export function ProgressRing({
    current,
    total,
    size = 80,
    strokeWidth = 6,
}: ProgressRingProps) {
    const radius = (size - strokeWidth) / 2;
    const circumference = 2 * Math.PI * radius;
    const progress = total > 0 ? Math.min(current / total, 1) : 0;
    const strokeDashoffset = circumference * (1 - progress);

    return (
        <View style={[styles.container, { width: size, height: size }]}>
            <Svg width={size} height={size} style={styles.svg}>
                {/* Background circle */}
                <Circle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    stroke={Colors.gray200}
                    strokeWidth={strokeWidth}
                    fill="none"
                />
                {/* Progress circle */}
                <Circle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    stroke={Colors.primary}
                    strokeWidth={strokeWidth}
                    fill="none"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDashoffset}
                    strokeLinecap="round"
                    rotation="-90"
                    origin={`${size / 2}, ${size / 2}`}
                />
            </Svg>
            <View style={styles.textContainer}>
                <Text style={styles.current}>{current}</Text>
                <Text style={styles.total}>/{total}</Text>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        justifyContent: 'center',
        alignItems: 'center',
    },
    svg: {
        position: 'absolute',
    },
    textContainer: {
        flexDirection: 'row',
        alignItems: 'baseline',
    },
    current: {
        ...Typography.h2,
        color: Colors.textPrimary,
    },
    total: {
        ...Typography.bodySmall,
        color: Colors.textTertiary,
    },
});
