/**
 * Navratna — Review Visit Screen (Step 3/3)
 * Photo grid, visit details, map, notes, order option, submit.
 */
import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TextInput,
    TouchableOpacity,
    Image,
    Alert,
} from 'react-native';
import { parseCoords } from '../../utils/geo';
import { useLocationNameFromString } from '../../hooks/useLocationName';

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
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme';
import { Header, Button } from '../../components';
import { useOrderStore, useAuthStore } from '../../store';
import { visitsApi } from '../../services/visitsApi';
import { useSyncStore } from '../../services/SyncService';
import { useVisitsStore } from '../../store/visitsStore';
import { getDeviceId } from '../../store/authStore';
import type { VisitFlowParamList, RootStackParamList } from '../../navigation/types';
import type { VisitPhoto } from '../../types';

type Nav = NativeStackNavigationProp<VisitFlowParamList, 'ReviewVisit'>;
type Route = RouteProp<VisitFlowParamList, 'ReviewVisit'>;

const STEPS = ['GPS Validation', 'Camera', 'Review Visit'];

const PHOTO_TYPE_LABELS: Record<string, string> = {
    storefront:   'Storefront',
    inside_salon: 'Inside Salon',
    activity:     'Activity',
    additional:   'Additional',
};

export function ReviewVisitScreen() {
    const navigation = useNavigation<Nav>();
    const route = useRoute<Route>();
    const { salonId, salonName, gpsCoords, visitId, photos, visitStartedAt } = route.params;
    const activeVisit = useVisitsStore((s) => s.activeVisit);
    const insets = useSafeAreaInsets();

    const [notes, setNotes] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [mapAvailable, setMapAvailable] = useState(MapView !== null);
    const parsedCoords = parseCoords(gpsCoords);
    const visitLocationName = useLocationNameFromString(gpsCoords);

    // Per-photo upload status: 'pending' | 'uploading' | 'success' | 'failed'
    type PhotoStatus = 'pending' | 'uploading' | 'success' | 'failed';
    const [photoStatuses, setPhotoStatuses] = useState<PhotoStatus[]>(
        photos.map((p) => (p.uploaded ? 'success' : 'pending'))
    );
    const totalPhotos = photos.length;
    const successCount = photoStatuses.filter((s) => s === 'success').length;
    const failedCount = photoStatuses.filter((s) => s === 'failed').length;
    const uploadingCount = photoStatuses.filter((s) => s === 'uploading' || s === 'pending').length;
    const allDone = uploadingCount === 0; // no pending or in-flight uploads remain

    const now = new Date();
    const dateStr = now.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    });
    const timeStr = now.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
    });

    // Upload pending photos and track per-photo success/failure
    const uploadSinglePhoto = async (photo: VisitPhoto, index: number) => {
        setPhotoStatuses((prev) => {
            const next = [...prev];
            next[index] = 'uploading';
            return next;
        });
        try {
            await visitsApi.uploadPhoto(visitId, photo);
            setPhotoStatuses((prev) => {
                const next = [...prev];
                next[index] = 'success';
                return next;
            });
        } catch (err: any) {
            setPhotoStatuses((prev) => {
                const next = [...prev];
                next[index] = 'failed';
                return next;
            });
            if (err?.response?.status === 422 && err?.response?.data?.error === 'GALLERY_UPLOAD_REJECTED') {
                Alert.alert('Upload Rejected', 'Photos must be taken with the device camera. Gallery uploads are not allowed.');
                return;
            }
            // Queue for background retry via SyncService
            const user = useAuthStore.getState().user;
            const deviceId = await getDeviceId();
            useSyncStore.getState().addToQueue('photo', {
                localUri: photo.uri,
                visitId,
                photoType: photo.photoType,
                gpsCoords: `${photo.gpsLat},${photo.gpsLng}`,
                gpsAccuracy: photo.gpsAccuracy,
                timestamp: photo.capturedAt,
                deviceId,
                userId: user?.id ?? '',
            });
        }
    };

    useEffect(() => {
        let cancelled = false;
        const pendingIndices = photos
            .map((p, i) => (!p.uploaded ? i : -1))
            .filter((i) => i !== -1);
        if (pendingIndices.length === 0) return;

        const uploadAll = async () => {
            for (const idx of pendingIndices) {
                if (cancelled) return;
                await uploadSinglePhoto(photos[idx], idx);
            }
        };
        uploadAll();
        return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const completeVisit = async (extraNotes?: string) => {
        setSubmitting(true);
        try {
            const finalNotes = extraNotes ? (notes ? `${notes}\n${extraNotes}` : extraNotes) : notes;
            await visitsApi.createOrUpdate({
                id: visitId,
                salonId,
                status: 'completed',
                gpsCoords,
                endTime: new Date().toISOString(),
                notes: finalNotes,
                date: new Date().toISOString().split('T')[0],
            });
            const startMs = visitStartedAt || Date.now() - 15 * 60 * 1000;
            const durationMin = Math.round((Date.now() - startMs) / 60000);
            const durationStr = durationMin < 60
                ? `${durationMin} min`
                : `${Math.floor(durationMin / 60)}h ${durationMin % 60}m`;

            navigation.navigate('VisitDone', {
                visitId,
                salonName,
                photoCount: photos.length,
                duration: durationStr,
            });
        } catch (err: any) {
            const msg = err?.response?.data?.error ?? 'Failed to submit visit. Please try again.';
            Alert.alert('Submission Failed', msg);
        } finally {
            setSubmitting(false);
        }
    };

    const handleSubmit = () => {
        if (!allDone) return;

        if (failedCount > 0) {
            Alert.alert(
                'Some photos failed to upload',
                `${failedCount} of ${totalPhotos} photo(s) failed to upload. They have been queued for retry. Do you still want to mark this visit as complete?`,
                [
                    { text: 'Wait', style: 'cancel' },
                    {
                        text: 'Complete Anyway',
                        style: 'destructive',
                        onPress: () => completeVisit(`[Auto] ${failedCount} photo(s) pending sync at completion time`),
                    },
                ]
            );
        } else {
            completeVisit();
        }
    };

    return (
        <View style={styles.container}>
            <Header
                title="Review Visit"
                subtitle="Step 3 of 3"
                onBack={() => navigation.goBack()}
            />

            {/* Step progress bar */}
            <View style={styles.stepBar}>
                {STEPS.map((_, i) => (
                    <View
                        key={i}
                        style={[styles.stepSegment, { backgroundColor: Colors.primary }]}
                    />
                ))}
            </View>

            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 100 }]}
            >
                {/* Photo Grid */}
                <Text style={styles.sectionTitle}>Photos ({photos.length})</Text>
                <View style={styles.photoGrid}>
                    {photos.map((photo, i) => {
                        const status = photoStatuses[i];
                        return (
                            <TouchableOpacity
                                key={i}
                                style={styles.photoCard}
                                activeOpacity={status === 'failed' ? 0.7 : 1}
                                onPress={status === 'failed' ? () => uploadSinglePhoto(photo, i) : undefined}
                            >
                                <Image
                                    source={{ uri: photo.uri }}
                                    style={styles.photoThumbnail}
                                    resizeMode="cover"
                                />
                                {/* Upload status overlay */}
                                {status === 'success' && (
                                    <View style={styles.photoStatusSuccess}>
                                        <Ionicons name="checkmark-circle" size={22} color={Colors.success} />
                                    </View>
                                )}
                                {status === 'failed' && (
                                    <View style={styles.photoStatusFailed}>
                                        <Ionicons name="alert-circle" size={22} color={Colors.error} />
                                        <Text style={styles.photoRetryText}>Tap to retry</Text>
                                    </View>
                                )}
                                {status === 'uploading' && (
                                    <View style={styles.photoStatusUploading}>
                                        <Ionicons name="cloud-upload-outline" size={22} color={Colors.white} />
                                    </View>
                                )}
                                <View style={styles.photoGeoOverlay}>
                                    <Ionicons name="location" size={8} color={Colors.white} />
                                    <Text style={styles.photoGeoText}>
                                        {visitLocationName ?? salonName}
                                    </Text>
                                </View>
                                <View style={styles.photoTypeOverlay}>
                                    <Text style={styles.photoTypeLabel}>{PHOTO_TYPE_LABELS[photo.photoType] ?? photo.photoType}</Text>
                                </View>
                            </TouchableOpacity>
                        );
                    })}
                </View>

                {/* Visit Details */}
                <Text style={styles.sectionTitle}>Visit Details</Text>
                <View style={styles.detailsCard}>
                    <DetailRow icon="business-outline" label="Salon" value={salonName} />
                    <DetailRow icon="location-outline" label="Address" value={activeVisit?.address ?? 'Unknown address'} />
                    <DetailRow icon="calendar-outline" label="Date" value={dateStr} />
                    <DetailRow icon="time-outline" label="Time" value={timeStr} />
                    <DetailRow
                        icon="navigate-outline"
                        label="Location"
                        value={visitLocationName ?? salonName}
                    />
                    <DetailRow icon="hourglass-outline" label="Duration" value={(() => {
                        if (activeVisit?.duration) return activeVisit.duration;
                        if (!visitStartedAt) return '—';
                        const mins = Math.round((Date.now() - visitStartedAt) / 60000);
                        if (mins < 1) return '< 1 min';
                        return mins < 60 ? `${mins} min` : `${Math.floor(mins / 60)}h ${mins % 60}m`;
                    })()} isLast />
                </View>

                {/* Map Preview */}
                <Text style={styles.sectionTitle}>Location</Text>
                {mapAvailable && MapView && Marker && parsedCoords ? (
                    <MapView
                        style={styles.mapView}
                        initialRegion={{
                            latitude: parsedCoords.latitude,
                            longitude: parsedCoords.longitude,
                            latitudeDelta: 0.005,
                            longitudeDelta: 0.005,
                        }}
                        scrollEnabled={false}
                        zoomEnabled={false}
                        onError={() => setMapAvailable(false)}
                    >
                        <Marker
                            coordinate={parsedCoords}
                            pinColor={Colors.primary}
                            title={salonName}
                        />
                    </MapView>
                ) : (
                    <View style={styles.mapPreview}>
                        <Ionicons name="map" size={40} color={Colors.gray400} />
                        <Text style={styles.mapText}>Location Preview</Text>
                        <Text style={styles.mapCoords}>{gpsCoords}</Text>
                    </View>
                )}

                {/* Notes */}
                <Text style={styles.sectionTitle}>Notes (Optional)</Text>
                <TextInput
                    style={styles.notesInput}
                    placeholder="Add any observations or notes about the visit..."
                    placeholderTextColor={Colors.gray400}
                    multiline
                    numberOfLines={4}
                    textAlignVertical="top"
                    value={notes}
                    onChangeText={setNotes}
                />

                {/* Order Summary (from shared store) */}
                <OrderSummarySection />

                {/* Add Order */}
                <TouchableOpacity
                    style={styles.addOrderButton}
                    onPress={() => {
                        const rootNav = navigation.getParent();
                        if (rootNav) {
                            rootNav.navigate('PlaceOrder', { salonId, salonName });
                        }
                    }}
                    activeOpacity={0.7}
                >
                    <Ionicons name="cart-outline" size={20} color={Colors.primary} />
                    <Text style={styles.addOrderText}>
                        {useOrderStore.getState().items.length > 0 ? 'Edit Product Order' : 'Add Product Order'}
                    </Text>
                    <Ionicons name="chevron-forward" size={18} color={Colors.primary} />
                </TouchableOpacity>
            </ScrollView>

            {/* Submit button */}
            <View style={[styles.bottomBar, { paddingBottom: insets.bottom + Spacing.md }]}>
                {!allDone ? (
                    <Button
                        title={`Uploading photos… (${successCount}/${totalPhotos})`}
                        onPress={() => {}}
                        loading={true}
                    />
                ) : failedCount > 0 ? (
                    <Button
                        title={`Submit Visit (${failedCount} photo${failedCount !== 1 ? 's' : ''} failed)`}
                        onPress={handleSubmit}
                        loading={submitting}
                        icon={!submitting ? <Ionicons name="warning-outline" size={20} color={Colors.white} /> : undefined}
                    />
                ) : (
                    <Button
                        title="Submit Visit"
                        onPress={handleSubmit}
                        loading={submitting}
                        icon={!submitting ? <Ionicons name="cloud-upload-outline" size={20} color={Colors.white} /> : undefined}
                    />
                )}
            </View>
        </View>
    );
}

function DetailRow({
    icon,
    label,
    value,
    isLast = false,
}: {
    icon: string;
    label: string;
    value: string;
    isLast?: boolean;
}) {
    return (
        <View style={[styles.detailRow, !isLast && styles.detailRowBorder]}>
            <View style={styles.detailLeft}>
                <Ionicons name={icon as any} size={16} color={Colors.textTertiary} />
                <Text style={styles.detailLabel}>{label}</Text>
            </View>
            <Text style={styles.detailValue} numberOfLines={1}>
                {value}
            </Text>
        </View>
    );
}

/** Order summary sub-component — reads from shared orderStore */
function OrderSummarySection() {
    const items = useOrderStore((s) => s.items);
    if (items.length === 0) return null;

    const totalQty = items.reduce((s, i) => s + i.qty, 0);
    const totalPrice = items.reduce((s, i) => s + i.price * i.qty, 0);

    return (
        <>
            <Text style={styles.sectionTitle}>Order Summary ({totalQty} items)</Text>
            <View style={styles.orderCard}>
                {items.map((item) => (
                    <View key={item.id} style={styles.orderRow}>
                        <Text style={styles.orderEmoji}>{item.icon}</Text>
                        <View style={styles.orderItemInfo}>
                            <Text style={styles.orderItemName} numberOfLines={1}>{item.name}</Text>
                            <Text style={styles.orderItemMeta}>{item.brand} · {item.unit}</Text>
                        </View>
                        <View style={styles.orderItemRight}>
                            <Text style={styles.orderItemQty}>×{item.qty}</Text>
                            <Text style={styles.orderItemPrice}>₹{(item.price * item.qty).toLocaleString()}</Text>
                        </View>
                    </View>
                ))}
                <View style={styles.orderTotalRow}>
                    <Text style={styles.orderTotalLabel}>Total</Text>
                    <Text style={styles.orderTotalValue}>₹{totalPrice.toLocaleString()}</Text>
                </View>
            </View>
        </>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: Colors.white },

    stepBar: {
        flexDirection: 'row',
        paddingHorizontal: Spacing.lg,
        gap: Spacing.sm,
        marginBottom: Spacing.lg,
    },
    stepSegment: { flex: 1, height: 4, borderRadius: 2 },

    scrollContent: { paddingHorizontal: Spacing.lg },

    sectionTitle: {
        ...Typography.h4,
        color: Colors.textPrimary,
        marginBottom: Spacing.md,
        marginTop: Spacing.lg,
    },

    // Photos
    photoGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: Spacing.md,
    },
    photoCard: {
        width: '47%',
        aspectRatio: 1,
        borderRadius: BorderRadius.md,
        backgroundColor: Colors.gray100,
        overflow: 'hidden',
    },
    photoThumbnail: {
        width: '100%',
        height: '100%',
        resizeMode: 'cover',
    },
    photoTypeOverlay: {
        position: 'absolute',
        top: 6,
        right: 6,
        backgroundColor: 'rgba(0,0,0,0.55)',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 4,
    },
    photoTypeLabel: {
        ...Typography.caption,
        color: Colors.white,
        fontSize: 9,
        textTransform: 'capitalize',
    },
    photoStatusSuccess: {
        position: 'absolute',
        top: 6,
        left: 6,
        backgroundColor: 'rgba(255,255,255,0.85)',
        borderRadius: 12,
    },
    photoStatusFailed: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(239,68,68,0.3)',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 2,
    },
    photoRetryText: {
        ...Typography.caption,
        color: Colors.white,
        fontSize: 9,
        fontWeight: '600',
    },
    photoStatusUploading: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0,0,0,0.3)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    photoGeoOverlay: {
        position: 'absolute',
        bottom: 6,
        left: 6,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 3,
        backgroundColor: 'rgba(0,0,0,0.5)',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 4,
    },
    photoGeoText: { ...Typography.caption, color: Colors.white, fontSize: 9 },

    // Details
    detailsCard: {
        backgroundColor: Colors.gray50,
        borderRadius: BorderRadius.lg,
        padding: Spacing.lg,
    },
    detailRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: Spacing.md,
    },
    detailRowBorder: {
        borderBottomWidth: 1,
        borderBottomColor: Colors.border,
    },
    detailLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.sm,
    },
    detailLabel: { ...Typography.bodySmall, color: Colors.textTertiary },
    detailValue: { ...Typography.label, color: Colors.textPrimary, maxWidth: '55%', textAlign: 'right' },

    // Map
    mapView: {
        height: 120,
        borderRadius: BorderRadius.lg,
        overflow: 'hidden',
    },
    mapPreview: {
        height: 120,
        backgroundColor: Colors.gray100,
        borderRadius: BorderRadius.lg,
        justifyContent: 'center',
        alignItems: 'center',
        gap: Spacing.xs,
    },
    mapText: { ...Typography.bodySmall, color: Colors.gray500 },
    mapCoords: { ...Typography.caption, color: Colors.gray400 },

    // Notes
    notesInput: {
        ...Typography.body,
        color: Colors.textPrimary,
        backgroundColor: Colors.gray50,
        borderRadius: BorderRadius.lg,
        padding: Spacing.lg,
        minHeight: 100,
        borderWidth: 1,
        borderColor: Colors.border,
    },

    // Add Order
    addOrderButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.sm,
        backgroundColor: Colors.primarySoft,
        borderRadius: BorderRadius.lg,
        padding: Spacing.lg,
        marginTop: Spacing.lg,
    },
    addOrderText: { ...Typography.label, color: Colors.primary, flex: 1 },

    // Order Summary
    orderCard: {
        backgroundColor: Colors.gray50,
        borderRadius: BorderRadius.lg,
        padding: Spacing.lg,
        borderWidth: 1,
        borderColor: Colors.border,
    },
    orderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: Spacing.sm,
        borderBottomWidth: 1,
        borderBottomColor: Colors.border,
        gap: Spacing.sm,
    },
    orderEmoji: { fontSize: 18 },
    orderItemInfo: { flex: 1 },
    orderItemName: { ...Typography.label, color: Colors.textPrimary, fontSize: 13 },
    orderItemMeta: { ...Typography.caption, color: Colors.textTertiary, fontSize: 11 },
    orderItemRight: { alignItems: 'flex-end' },
    orderItemQty: { ...Typography.caption, color: Colors.textSecondary, fontWeight: '600' },
    orderItemPrice: { ...Typography.label, color: Colors.primary, fontSize: 13 },
    orderTotalRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingTop: Spacing.md,
        marginTop: Spacing.xs,
    },
    orderTotalLabel: { ...Typography.h4, color: Colors.textPrimary },
    orderTotalValue: { ...Typography.h4, color: Colors.primary },

    // Bottom
    bottomBar: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        padding: Spacing.lg,
        backgroundColor: Colors.white,
        borderTopWidth: 1,
        borderTopColor: Colors.border,
    },
});
