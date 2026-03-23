/**
 * Navratna — StatusBadge Component
 * Color-coded status chips: Completed, Synced, Assigned, In Progress, Failed, Incomplete
 */
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Colors, Typography, Spacing, BorderRadius } from '../theme';
import type { VisitStatus } from '../types';

interface StatusBadgeProps {
    status: VisitStatus;
    size?: 'sm' | 'md';
}

const statusConfig: Record<VisitStatus, { label: string; color: string; bg: string }> = {
    completed:  { label: 'Completed',  color: Colors.completed,  bg: Colors.successLight },
    synced:     { label: 'Synced',     color: Colors.synced,     bg: Colors.successLight },
    assigned:   { label: 'Assigned',   color: Colors.assigned,   bg: Colors.assignedLight },
    in_progress:{ label: 'In Progress',color: Colors.inProgress, bg: Colors.inProgressLight },
    pending:    { label: 'Pending',    color: Colors.warning,    bg: Colors.warningLight },
    failed:     { label: 'Failed',     color: Colors.failed,     bg: Colors.failedLight },
    incomplete: { label: 'Incomplete', color: Colors.warning,    bg: Colors.warningLight },
};

const fallbackConfig = { label: 'Unknown', color: Colors.gray400, bg: Colors.gray100 };

export function StatusBadge({ status, size = 'sm' }: StatusBadgeProps) {
    const config = statusConfig[status] ?? fallbackConfig;
    const isSmall = size === 'sm';

    return (
        <View style={[styles.badge, { backgroundColor: config.bg }, isSmall && styles.badgeSm]}>
            <View style={[styles.dot, { backgroundColor: config.color }]} />
            <Text style={[styles.text, { color: config.color }, isSmall && styles.textSm]}>
                {config.label}
            </Text>
        </View>
    );
}

const styles = StyleSheet.create({
    badge: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: Spacing.md,
        paddingVertical: Spacing.xs + 2,
        borderRadius: BorderRadius.full,
        gap: Spacing.xs,
    },
    badgeSm: {
        paddingHorizontal: Spacing.sm,
        paddingVertical: Spacing.xs,
    },
    dot: {
        width: 6,
        height: 6,
        borderRadius: 3,
    },
    text: {
        ...Typography.labelSmall,
    },
    textSm: {
        fontSize: 11,
    },
});
