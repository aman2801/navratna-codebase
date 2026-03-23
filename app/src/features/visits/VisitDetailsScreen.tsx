/**
 * Navratna — Visit Details Screen
 * Shows complete details of a completed or synced visit.
 */
import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    Image,
    ActivityIndicator,
} from 'react-native';
import { parseCoords } from '../../utils/geo';
import { BASE_URL } from '../../services/api';

let MapView: React.ComponentType<any> | null = null;
let Marker: React.ComponentType<any> | null = null;
try {
    const rnMaps = require('react-native-maps');
    MapView = rnMaps.default;
    Marker = rnMaps.Marker;
} catch {
    // Expo Go — maps not available
}
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme';
import { Header, StatusBadge } from '../../components';
import { visitsApi } from '../../services/visitsApi';
import type { Visit, VisitStatus } from '../../types';
import type { RootStackParamList } from '../../navigation/types';

type Route = RouteProp<RootStackParamList, 'VisitDetails'>;

const PHOTO_TYPE_LABELS: Record<string, string> = {
    storefront: 'Storefront',
    inside_salon: 'Inside Salon',
    activity: 'Activity',
    additional: 'Additional',
};

export function VisitDetailsScreen() {
    const navigation = useNavigation();
    const route = useRoute<Route>();
    const insets = useSafeAreaInsets();
    const { visitId, salonName, salonId, address, time, status, photoCount, date } = route.params;

    const [visit, setVisit] = useState<Visit | null>(null);
    const [loading, setLoading] = useState(true);
    const [mapAvailable] = useState(MapView !== null);

    useEffect(() => {
        visitsApi.getById(visitId)
            .then((r) => setVisit(r.data))
            .catch(() => {})
            .finally(() => setLoading(false));
    }, [visitId]);

    if (loading) {
        return (
            <View style={styles.container}>
                <Header title="Visit Details" onBack={() => navigation.goBack()} />
                <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
                    <ActivityIndicator size="large" color={Colors.primary} />
                </View>
            </View>
        );
    }

    const realPhotoCount = visit?.photos?.length ?? photoCount;
    const gpsCoords = visit?.gpsCoords ?? '—';
    const notes = visit?.notes ?? 'No notes recorded.';

    return (
        <View style={styles.container}>
            <Header title="Visit Details" onBack={() => navigation.goBack()} />

            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + Spacing['3xl'] }]}
            >
                {/* Salon name + status */}
                <View style={styles.heroCard}>
                    <View style={styles.heroTop}>
                        <View style={styles.heroIcon}>
                            <Ionicons name="storefront-outline" size={24} color={Colors.primary} />
                        </View>
                        <View style={styles.heroInfo}>
                            <Text style={styles.heroName}>{salonName}</Text>
                            <Text style={styles.heroAddress} numberOfLines={2}>{address}</Text>
                        </View>
                        <StatusBadge status={status as VisitStatus} />
                    </View>
                </View>

                {/* Location Map — only shown if visit has GPS coords */}
                {(() => {
                    const primaryCoords = parseCoords(gpsCoords !== '—' ? gpsCoords : null);
                    if (!primaryCoords || !mapAvailable || !MapView || !Marker) return null;

                    const photoMarkers = (visit?.photos ?? [])
                        .map((p: any) => parseCoords(p.gpsCoords))
                        .filter((c): c is { latitude: number; longitude: number } => c !== null);

                    return (
                        <View style={styles.section}>
                            <MapView
                                style={styles.visitMap}
                                initialRegion={{
                                    latitude: primaryCoords.latitude,
                                    longitude: primaryCoords.longitude,
                                    latitudeDelta: 0.005,
                                    longitudeDelta: 0.005,
                                }}
                                scrollEnabled={false}
                                zoomEnabled={false}
                            >
                                <Marker
                                    coordinate={primaryCoords}
                                    pinColor={Colors.primary}
                                    title={salonName}
                                />
                                {photoMarkers.map((c, i) => (
                                    <Marker
                                        key={i}
                                        coordinate={c}
                                        pinColor="#2196f3"
                                    />
                                ))}
                            </MapView>
                        </View>
                    );
                })()}

                {/* Visit metadata */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>Visit Info</Text>
                    <View style={styles.infoCard}>
                        <InfoRow icon="calendar-outline" label="Date" value={date ?? new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })} />
                        <InfoRow icon="time-outline" label="Time" value={time} />
                        <InfoRow icon="location-outline" label="GPS" value={gpsCoords} />
                        <InfoRow icon="camera-outline" label="Photos Captured" value={`${realPhotoCount} photos`} last />
                    </View>
                </View>

                {/* Photos */}
                {realPhotoCount > 0 && (
                    <View style={styles.section}>
                        <Text style={styles.sectionTitle}>Photos Captured</Text>
                        <View style={styles.photoGrid}>
                            {(visit?.photos ?? []).map((photo: any, idx) => (
                                <View key={idx} style={styles.photoCard}>
                                    <PhotoThumbnail uri={photo.uri} />
                                    <Text style={styles.photoLabel}>
                                        {PHOTO_TYPE_LABELS[photo.type ?? photo.photoType] ?? photo.type ?? photo.photoType}
                                    </Text>
                                </View>
                            ))}
                        </View>
                    </View>
                )}

                {/* Notes */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>Visit Notes</Text>
                    <View style={styles.notesCard}>
                        <Text style={styles.notesText}>{notes}</Text>
                    </View>
                </View>

                {/* Order placed */}
                {visit?.orderId ? (
                    <View style={styles.section}>
                        <Text style={styles.sectionTitle}>Order Placed</Text>
                        <View style={styles.infoCard}>
                            <View style={styles.productRow}>
                                <Text style={styles.productEmoji}>📦</Text>
                                <View style={styles.productInfo}>
                                    <Text style={styles.productName}>Order #{visit.orderId.slice(0, 8).toUpperCase()}</Text>
                                    <Text style={styles.productBrand}>Placed during this visit</Text>
                                </View>
                            </View>
                        </View>
                    </View>
                ) : null}

                {/* Sync status */}
                <View style={styles.syncRow}>
                    <Ionicons
                        name={status === 'synced' ? 'checkmark-circle' : 'cloud-upload-outline'}
                        size={16}
                        color={status === 'synced' ? Colors.success : Colors.warning}
                    />
                    <Text style={[styles.syncText, { color: status === 'synced' ? Colors.success : Colors.warning }]}>
                        {status === 'synced' ? 'Synced to server' : 'Pending sync'}
                    </Text>
                </View>
            </ScrollView>
        </View>
    );
}

const API_BASE = BASE_URL;

function PhotoThumbnail({ uri }: { uri?: string }) {
    const [failed, setFailed] = useState(false);
    const [loading, setLoading] = useState(true);

    // Build full URL: if relative path, prepend API base
    const imageUri = uri
        ? uri.startsWith('http') ? uri : `${API_BASE}/${uri.replace(/^\//, '')}`
        : null;

    if (!imageUri || failed) {
        return (
            <View style={styles.photoPlaceholder}>
                <Ionicons name="image-outline" size={24} color={Colors.gray400} />
            </View>
        );
    }

    return (
        <View style={styles.photoPlaceholder}>
            <Image
                source={{ uri: imageUri }}
                style={styles.photoImage}
                resizeMode="cover"
                onLoad={() => setLoading(false)}
                onError={() => { setLoading(false); setFailed(true); }}
            />
            {loading && (
                <ActivityIndicator
                    style={StyleSheet.absoluteFill}
                    size="small"
                    color={Colors.primary}
                />
            )}
        </View>
    );
}

function InfoRow({
    icon,
    label,
    value,
    last = false,
}: {
    icon: string;
    label: string;
    value: string;
    last?: boolean;
}) {
    return (
        <View style={[styles.infoRow, !last && styles.infoRowBorder]}>
            <View style={styles.infoIconWrap}>
                <Ionicons name={icon as any} size={16} color={Colors.textTertiary} />
            </View>
            <Text style={styles.infoLabel}>{label}</Text>
            <Text style={styles.infoValue}>{value}</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: Colors.backgroundSecondary },
    scrollContent: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm },

    heroCard: {
        backgroundColor: Colors.white,
        borderRadius: BorderRadius.xl,
        padding: Spacing.lg,
        marginBottom: Spacing.lg,
        ...Shadows.sm,
    },
    heroTop: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.md },
    heroIcon: {
        width: 48,
        height: 48,
        borderRadius: BorderRadius.md,
        backgroundColor: Colors.primarySoft,
        justifyContent: 'center',
        alignItems: 'center',
    },
    heroInfo: { flex: 1 },
    heroName: { ...Typography.h4, color: Colors.textPrimary, marginBottom: 2 },
    heroAddress: { ...Typography.bodySmall, color: Colors.textTertiary },

    visitMap: {
        height: 180,
        borderRadius: BorderRadius.xl,
        overflow: 'hidden',
        ...Shadows.sm,
    },
    section: { marginBottom: Spacing.lg },
    sectionTitle: {
        ...Typography.label,
        color: Colors.textSecondary,
        textTransform: 'uppercase',
        fontSize: 11,
        letterSpacing: 0.8,
        marginBottom: Spacing.sm,
        marginLeft: Spacing.xs,
    },

    infoCard: {
        backgroundColor: Colors.white,
        borderRadius: BorderRadius.lg,
        ...Shadows.sm,
    },
    infoRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: Spacing.lg,
        paddingVertical: Spacing.md,
        gap: Spacing.sm,
    },
    infoRowBorder: {
        borderBottomWidth: 1,
        borderBottomColor: Colors.border,
    },
    infoIconWrap: { width: 20, alignItems: 'center' },
    infoLabel: { ...Typography.bodySmall, color: Colors.textSecondary, flex: 1 },
    infoValue: { ...Typography.label, color: Colors.textPrimary, fontSize: 14 },

    photoGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: Spacing.sm,
    },
    photoCard: { width: '47%', alignItems: 'center' },
    photoPlaceholder: {
        width: '100%',
        aspectRatio: 1.4,
        backgroundColor: Colors.gray100,
        borderRadius: BorderRadius.lg,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: Colors.border,
    },

    photoImage: {
        width: '100%',
        height: '100%',
        borderRadius: BorderRadius.lg,
    },
    photoLabel: {
        ...Typography.caption,
        color: Colors.textTertiary,
        marginTop: Spacing.xs,
    },

    notesCard: {
        backgroundColor: Colors.white,
        borderRadius: BorderRadius.lg,
        padding: Spacing.lg,
        ...Shadows.sm,
    },
    notesText: { ...Typography.body, color: Colors.textSecondary, lineHeight: 22 },

    productRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: Spacing.lg,
        paddingVertical: Spacing.md,
        gap: Spacing.md,
    },
    productRowBorder: {
        borderBottomWidth: 1,
        borderBottomColor: Colors.border,
    },
    productEmoji: { fontSize: 22 },
    productInfo: { flex: 1 },
    productName: { ...Typography.label, color: Colors.textPrimary, fontSize: 14 },
    productBrand: { ...Typography.caption, color: Colors.textTertiary },
    productRight: { alignItems: 'flex-end' },
    productQty: { ...Typography.caption, color: Colors.textTertiary },
    productPrice: { ...Typography.label, color: Colors.primary, fontSize: 14 },

    orderTotal: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: Spacing.lg,
        paddingVertical: Spacing.md,
        borderTopWidth: 1,
        borderTopColor: Colors.border,
        backgroundColor: Colors.primarySoft,
        borderBottomLeftRadius: BorderRadius.lg,
        borderBottomRightRadius: BorderRadius.lg,
    },
    orderTotalLabel: { ...Typography.label, color: Colors.textSecondary },
    orderTotalValue: { ...Typography.h4, color: Colors.primary },

    syncRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: Spacing.xs,
        paddingVertical: Spacing.md,
    },
    syncText: { ...Typography.caption, fontWeight: '500' },
});
