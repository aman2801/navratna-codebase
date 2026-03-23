/**
 * Navratna — VisitCard Component
 * Displays salon visit info with status badge and optional actions.
 */
import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Typography, Spacing, BorderRadius, Shadows } from '../theme';
import { StatusBadge } from './StatusBadge';
import { Button } from './Button';
import type { VisitStatus } from '../types';

interface VisitCardProps {
    salonName: string;
    address: string;
    time: string;
    status: VisitStatus;
    photoCount?: number;
    onPress?: () => void;
    onNavigate?: () => void;
    onStartVisit?: () => void;
    showActions?: boolean;
}

export function VisitCard({
    salonName,
    address,
    time,
    status,
    photoCount,
    onPress,
    onNavigate,
    onStartVisit,
    showActions = false,
}: VisitCardProps) {
    const borderColor =
        status === 'completed' || status === 'synced'
            ? Colors.successLight
            : status === 'assigned'
                ? Colors.assignedLight
                : Colors.cardBorder;

    return (
        <TouchableOpacity
            style={[styles.card, { borderColor }]}
            onPress={onPress}
            activeOpacity={onPress ? 0.7 : 1}
        >
            <View style={styles.header}>
                <Text style={styles.salonName} numberOfLines={1}>
                    {salonName}
                </Text>
                <StatusBadge status={status} />
            </View>

            <View style={styles.info}>
                <View style={styles.infoRow}>
                    <Ionicons name="location-outline" size={14} color={Colors.textTertiary} />
                    <Text style={styles.infoText} numberOfLines={1}>
                        {address}
                    </Text>
                </View>
                <View style={styles.infoRow}>
                    <Ionicons name="time-outline" size={14} color={Colors.textTertiary} />
                    <Text style={styles.infoText}>{time}</Text>
                    {photoCount !== undefined && (
                        <>
                            <Ionicons name="images-outline" size={14} color={Colors.textTertiary} style={styles.photoIcon} />
                            <Text style={styles.infoText}>{photoCount}</Text>
                        </>
                    )}
                </View>
            </View>

            {showActions && (status === 'assigned') && (
                <View style={styles.actions}>
                    <Button
                        title="Navigate"
                        variant="outline"
                        size="sm"
                        fullWidth={false}
                        onPress={onNavigate || (() => { })}
                        icon={<Ionicons name="navigate-outline" size={16} color={Colors.primary} />}
                    />
                    <Button
                        title="Start Visit"
                        variant="primary"
                        size="sm"
                        fullWidth={false}
                        onPress={onStartVisit || (() => { })}
                        icon={<Ionicons name="play-outline" size={16} color={Colors.white} />}
                    />
                </View>
            )}

            {!showActions && onPress && (
                <View style={styles.chevron}>
                    <Ionicons name="chevron-forward" size={18} color={Colors.gray400} />
                </View>
            )}
        </TouchableOpacity>
    );
}

const styles = StyleSheet.create({
    card: {
        backgroundColor: Colors.card,
        borderRadius: BorderRadius.lg,
        borderWidth: 1,
        padding: Spacing.lg,
        marginBottom: Spacing.md,
        ...Shadows.sm,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: Spacing.sm,
    },
    salonName: {
        ...Typography.h4,
        color: Colors.textPrimary,
        flex: 1,
        marginRight: Spacing.sm,
    },
    info: {
        gap: Spacing.xs,
    },
    infoRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.xs,
    },
    infoText: {
        ...Typography.bodySmall,
        color: Colors.textTertiary,
    },
    photoIcon: {
        marginLeft: Spacing.sm,
    },
    actions: {
        flexDirection: 'row',
        gap: Spacing.md,
        marginTop: Spacing.md,
        paddingTop: Spacing.md,
        borderTopWidth: 1,
        borderTopColor: Colors.cardBorder,
    },
    chevron: {
        position: 'absolute',
        right: Spacing.lg,
        top: '50%',
    },
});
