/**
 * Navratna — Camera Capture Screen (Step 2/3)
 * Photo types are driven by server config (requiredPhotoTypes + optionalPhotoTypes).
 * Uses real expo-camera CameraView with GPS metadata per photo.
 */
import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    Image,
    Animated,
    ScrollView,
    ActivityIndicator,
    Alert,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { CameraView, type CameraType } from 'expo-camera';
import * as Location from 'expo-location';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Typography, Spacing, BorderRadius } from '../../theme';
import { requestCameraPermission } from '../../services/permissions';
import { compressPhoto } from '../../utils/imageUtils';
import { visitsApi } from '../../services/visitsApi';
import { useSyncStore } from '../../services/SyncService';
import { useConfigStore, useAuthStore } from '../../store';
import { getDeviceId } from '../../store/authStore';
import { useLocationNameFromString } from '../../hooks/useLocationName';
import type { VisitFlowParamList } from '../../navigation/types';
import type { VisitPhoto, PhotoType } from '../../types';

type Nav   = NativeStackNavigationProp<VisitFlowParamList, 'Camera'>;
type Route = RouteProp<VisitFlowParamList, 'Camera'>;

const PHOTO_TYPE_LABELS: Record<string, string> = {
    storefront:   'Storefront',
    inside_salon: 'Inside Salon',
    activity:     'Activity',
    additional:   'Additional',
};

const PHOTO_TYPE_ICONS: Record<string, string> = {
    storefront:   'business-outline',
    inside_salon: 'home-outline',
    activity:     'people-outline',
    additional:   'add-circle-outline',
};

const STEPS = ['GPS Validation', 'Camera', 'Review Visit'];

export function CameraScreen() {
    const navigation = useNavigation<Nav>();
    const route      = useRoute<Route>();
    const { salonId, salonName, gpsCoords, visitId, visitStartedAt } = route.params;
    const insets = useSafeAreaInsets();
    const geoLocationName = useLocationNameFromString(gpsCoords);

    const { requiredPhotoTypes, optionalPhotoTypes } = useConfigStore();

    // Build the dynamic photo type list from config (required first, then optional)
    const PHOTO_TYPES = useMemo(() => {
        return [...requiredPhotoTypes, ...optionalPhotoTypes].map((key) => ({
            key: key as PhotoType,
            label: PHOTO_TYPE_LABELS[key] ?? key,
            icon: PHOTO_TYPE_ICONS[key] ?? 'camera-outline',
        }));
    }, [requiredPhotoTypes, optionalPhotoTypes]);

    const REQUIRED_COUNT = requiredPhotoTypes.length;
    const OPTIONAL_TYPES = new Set(optionalPhotoTypes);

    const cameraRef    = useRef<CameraView>(null);
    const flashAnim    = useRef(new Animated.Value(0)).current;
    const deviceIdRef  = useRef<string>('unknown');

    // Refs to avoid stale closures in the async capturePhoto callback
    const capturedPhotosRef = useRef<(VisitPhoto | null)[]>([]);
    const currentIndexRef   = useRef(0);

    const [cameraGranted, setCameraGranted]     = useState(false);
    const [checkingPermission, setCheckingPermission] = useState(true);
    const [cameraReady, setCameraReady]         = useState(false);
    const [currentIndex, setCurrentIndex]       = useState(0);
    const [capturing, setCapturing]             = useState(false);
    const [facing]                              = useState<CameraType>('back');
    const [timer, setTimer]                     = useState(0);

    // Each slot holds a VisitPhoto or null (resized when PHOTO_TYPES changes)
    const [capturedPhotos, setCapturedPhotos] = useState<(VisitPhoto | null)[]>([]);
    // Optional types (e.g. "additional") can have multiple photos beyond the one slot
    const [additionalPhotos, setAdditionalPhotos] = useState<VisitPhoto[]>([]);

    // Keep refs in sync with state
    useEffect(() => { capturedPhotosRef.current = capturedPhotos; }, [capturedPhotos]);
    useEffect(() => { currentIndexRef.current = currentIndex; }, [currentIndex]);

    // Resize capturedPhotos array when config loads (PHOTO_TYPES changes)
    useEffect(() => {
        setCapturedPhotos(new Array(PHOTO_TYPES.length).fill(null));
    }, [PHOTO_TYPES.length]);

    // Load hardware device ID and request camera permission on mount
    useEffect(() => {
        (async () => {
            const [granted, devId] = await Promise.all([
                requestCameraPermission(),
                getDeviceId(),
            ]);
            deviceIdRef.current = devId;
            setCameraGranted(granted);
            setCheckingPermission(false);
        })();
    }, []);

    // Timer
    useEffect(() => {
        const interval = setInterval(() => setTimer((t) => t + 1), 1000);
        return () => clearInterval(interval);
    }, []);

    const formatTime = (seconds: number) => {
        const m = Math.floor(seconds / 60);
        const s = seconds % 60;
        return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    };

    const triggerFlash = useCallback(() => {
        Animated.sequence([
            Animated.timing(flashAnim, { toValue: 1, duration: 80,  useNativeDriver: true }),
            Animated.timing(flashAnim, { toValue: 0, duration: 200, useNativeDriver: true }),
        ]).start();
    }, [flashAnim]);

    const capturePhoto = useCallback(async () => {
        if (!cameraRef.current || !cameraReady || capturing) return;

        setCapturing(true);
        try {
            const photo = await cameraRef.current.takePictureAsync({
                quality: 0.8,
                base64: false,
                exif: false,
                skipProcessing: false,
            });

            if (!photo?.uri) return;

            await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            triggerFlash();

            const compressedUri = await compressPhoto(photo.uri);

            // GPS at moment of capture (best-effort)
            let gpsLat = 0;
            let gpsLng = 0;
            let gpsAcc = 999;
            try {
                const loc = await Location.getCurrentPositionAsync({
                    accuracy: Location.Accuracy.High,
                });
                gpsLat = loc.coords.latitude;
                gpsLng = loc.coords.longitude;
                gpsAcc = loc.coords.accuracy ?? 999;
            } catch {
                // Fallback to visit GPS coords
                const parts = gpsCoords.split(',');
                gpsLat = parseFloat(parts[0] ?? '0');
                gpsLng = parseFloat(parts[1] ?? '0');
            }

            // Read current values from refs to avoid stale closures
            const idx = currentIndexRef.current;
            const deviceId = deviceIdRef.current;
            const photoType = PHOTO_TYPES[idx].key;

            const visitPhoto: VisitPhoto = {
                uri:         compressedUri,
                photoType,
                gpsLat,
                gpsLng,
                gpsAccuracy: gpsAcc,
                capturedAt:  new Date().toISOString(),
                deviceId,
                uploaded:    false,
            };

            const isCurrentOptional = OPTIONAL_TYPES.has(PHOTO_TYPES[idx]?.key ?? '');
            if (isCurrentOptional) {
                // Optional tab — allow multiple photos
                setAdditionalPhotos((prev) => [...prev, visitPhoto]);
                setCapturedPhotos((prev) => {
                    const next = [...prev];
                    next[idx] = visitPhoto; // mark slot as at least one taken
                    return next;
                });
            } else {
                setCapturedPhotos((prev) => {
                    const next = [...prev];
                    next[idx] = visitPhoto;
                    return next;
                });
                // Auto-advance to next empty required slot using ref for latest state
                const latestPhotos = capturedPhotosRef.current;
                const nextRequiredEmpty = latestPhotos.findIndex((p, i) => p === null && i > idx && i < REQUIRED_COUNT);
                if (nextRequiredEmpty !== -1) {
                    setCurrentIndex(nextRequiredEmpty);
                } else if (idx < PHOTO_TYPES.length - 1) {
                    setCurrentIndex(idx + 1);
                }
            }

            // Upload photo to server in background; queue for retry on failure
            visitsApi.uploadPhoto(visitId, visitPhoto).then((res) => {
                setCapturedPhotos((prev) => {
                    const next = [...prev];
                    const existing = next[idx];
                    if (existing) next[idx] = { ...existing, uploaded: true, serverUri: res.data.uri };
                    return next;
                });
            }).catch((err) => {
                console.warn('Photo upload failed, queuing for retry:', err?.response?.status, err?.response?.data, err?.message);
                if (err?.response?.status === 422 && err?.response?.data?.error === 'GALLERY_UPLOAD_REJECTED') {
                    Alert.alert('Upload Rejected', 'Photos must be taken with the device camera. Gallery uploads are not allowed.');
                    return;
                }
                const user = useAuthStore.getState().user;
                useSyncStore.getState().addToQueue('photo', {
                    localUri: compressedUri,
                    visitId,
                    photoType,
                    gpsCoords: `${gpsLat},${gpsLng}`,
                    gpsAccuracy: gpsAcc,
                    timestamp: visitPhoto.capturedAt,
                    deviceId,
                    userId: user?.id ?? '',
                });
            });
        } finally {
            setCapturing(false);
        }
    }, [cameraReady, capturing, gpsCoords, triggerFlash, PHOTO_TYPES, OPTIONAL_TYPES, REQUIRED_COUNT, visitId]);

    const handleRetake = useCallback((index: number) => {
        const type = PHOTO_TYPES[index];
        if (type && OPTIONAL_TYPES.has(type.key)) {
            // Clear all additional photos for this optional type
            setAdditionalPhotos([]);
        }
        setCapturedPhotos((prev) => {
            const next = [...prev];
            next[index] = null;
            return next;
        });
        setCurrentIndex(index);
    }, [PHOTO_TYPES, OPTIONAL_TYPES]);

    const removeAdditional = useCallback((idx: number) => {
        setAdditionalPhotos((prev) => {
            const next = prev.filter((_, i) => i !== idx);
            if (next.length === 0) {
                // Find the optional slot and mark it empty
                const optionalIndex = PHOTO_TYPES.findIndex((t) => OPTIONAL_TYPES.has(t.key));
                if (optionalIndex !== -1) {
                    setCapturedPhotos((cp) => {
                        const newCp = [...cp];
                        newCp[optionalIndex] = null;
                        return newCp;
                    });
                }
            }
            return next;
        });
    }, [PHOTO_TYPES, OPTIONAL_TYPES]);

    const allMandatoryDone = capturedPhotos.slice(0, REQUIRED_COUNT).every((p) => p !== null);
    // "Done" is enabled when all required types have photos (optional types are optional)
    const allCaptured      = allMandatoryDone;

    const handleDone = useCallback(() => {
        if (!allMandatoryDone) return;
        const mandatory = capturedPhotos.slice(0, REQUIRED_COUNT).filter((p): p is VisitPhoto => p !== null);
        const photos: VisitPhoto[] = [...mandatory, ...additionalPhotos];
        navigation.navigate('ReviewVisit', {
            salonId,
            salonName,
            gpsCoords,
            visitId,
            photos,
            visitStartedAt,
        });
    }, [allMandatoryDone, capturedPhotos, additionalPhotos, navigation, salonId, salonName, gpsCoords, visitId, visitStartedAt, REQUIRED_COUNT]);

    const capturedCount = capturedPhotos.slice(0, REQUIRED_COUNT).filter(Boolean).length + additionalPhotos.length;
    const totalPhotos   = REQUIRED_COUNT + Math.max(1, additionalPhotos.length);
    const currentType   = PHOTO_TYPES[currentIndex];

    // Permission loading / denied states
    if (checkingPermission) {
        return (
            <View style={styles.centered}>
                <ActivityIndicator color={Colors.primary} size="large" />
                <Text style={styles.permText}>Checking camera access…</Text>
            </View>
        );
    }

    if (!cameraGranted) {
        return (
            <View style={styles.centered}>
                <Ionicons name="camera-off-outline" size={64} color={Colors.gray400} />
                <Text style={styles.permTitle}>Camera Access Required</Text>
                <Text style={styles.permHint}>
                    Please enable camera access in your device Settings to capture visit photos.
                </Text>
            </View>
        );
    }

    const isAdditionalTab = currentType ? OPTIONAL_TYPES.has(currentType.key) : false;
    const currentPhoto    = capturedPhotos[currentIndex];

    return (
        <View style={[styles.container, { paddingTop: insets.top }]}>
            {/* Top bar */}
            <View style={styles.topBar}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.topButton}>
                    <Ionicons name="chevron-back" size={24} color={Colors.white} />
                </TouchableOpacity>
                <View style={styles.topCenter}>
                    <Text style={styles.topTitle}>Camera</Text>
                    <Text style={styles.topSubtitle}>Step 2 of 3</Text>
                </View>
                <View style={styles.timerBadge}>
                    <Ionicons name="time-outline" size={14} color={Colors.white} />
                    <Text style={styles.timerText}>{formatTime(timer)}</Text>
                </View>
            </View>

            {/* Step progress bar */}
            <View style={styles.stepBar}>
                {STEPS.map((_, i) => (
                    <View
                        key={i}
                        style={[
                            styles.stepSegment,
                            { backgroundColor: i <= 1 ? Colors.primary : Colors.gray600 },
                        ]}
                    />
                ))}
            </View>

            {/* Photo type tabs */}
            <View style={styles.typeTabsRow}>
                {PHOTO_TYPES.map((type, i) => {
                    const isOptional = OPTIONAL_TYPES.has(type.key);
                    const isCaptured = isOptional
                        ? additionalPhotos.length > 0
                        : capturedPhotos[i] !== null;
                    const isActive = currentIndex === i;
                    return (
                        <TouchableOpacity
                            key={type.key}
                            onPress={() => setCurrentIndex(i)}
                            style={[
                                styles.typeTab,
                                isActive && styles.typeTabActive,
                                isCaptured && styles.typeTabDone,
                            ]}
                        >
                            {isCaptured ? (
                                <Ionicons name="checkmark-circle" size={14} color={Colors.success} />
                            ) : (
                                <Ionicons
                                    name={type.icon as any}
                                    size={14}
                                    color={isActive ? Colors.white : Colors.gray400}
                                />
                            )}
                            <Text
                                style={[
                                    styles.typeTabText,
                                    isActive && styles.typeTabTextActive,
                                    isCaptured && styles.typeTabTextDone,
                                ]}
                                numberOfLines={1}
                            >
                                {type.label}
                            </Text>
                        </TouchableOpacity>
                    );
                })}
            </View>

            {/* Camera viewfinder */}
            <View style={styles.viewfinder}>
                {isAdditionalTab ? (
                    /* Additional photos — multi-capture view */
                    <View style={styles.additionalView}>
                        {additionalPhotos.length > 0 ? (
                            <>
                                <ScrollView
                                    horizontal
                                    showsHorizontalScrollIndicator={false}
                                    contentContainerStyle={styles.additionalStrip}
                                >
                                    {additionalPhotos.map((p, idx) => (
                                        <View key={idx} style={styles.additionalThumb}>
                                            <Image source={{ uri: p.uri }} style={styles.additionalThumbImg} />
                                            <TouchableOpacity
                                                style={styles.additionalRemove}
                                                onPress={() => removeAdditional(idx)}
                                            >
                                                <Ionicons name="close" size={12} color={Colors.white} />
                                            </TouchableOpacity>
                                        </View>
                                    ))}
                                </ScrollView>
                                <Text style={styles.additionalCount}>
                                    {additionalPhotos.length} additional photo{additionalPhotos.length !== 1 ? 's' : ''} captured
                                </Text>
                                <Text style={styles.guideHint}>Tap the capture button to add more</Text>
                            </>
                        ) : (
                            <>
                                <Ionicons name="add-circle-outline" size={48} color="rgba(255,255,255,0.3)" />
                                <Text style={styles.guideText}>Capture Additional Photos</Text>
                                <Text style={styles.guideHint}>Take one or more extra photos of the salon</Text>
                            </>
                        )}
                    </View>
                ) : currentPhoto ? (
                    /* Captured preview for this slot */
                    <View style={styles.capturedPreview}>
                        <Image source={{ uri: currentPhoto.uri }} style={styles.capturedImage} />
                        <TouchableOpacity
                            style={styles.retakeButton}
                            onPress={() => handleRetake(currentIndex)}
                        >
                            <Ionicons name="refresh-outline" size={18} color={Colors.white} />
                            <Text style={styles.retakeText}>Retake</Text>
                        </TouchableOpacity>
                    </View>
                ) : (
                    /* Live camera viewfinder */
                    <CameraView
                        ref={cameraRef}
                        style={styles.camera}
                        facing={facing}
                        onCameraReady={() => setCameraReady(true)}
                    >
                        {/* Guide overlay */}
                        <View style={styles.guideOverlay}>
                            <Ionicons name={currentType.icon as any} size={36} color="rgba(255,255,255,0.4)" />
                            <Text style={styles.guideText}>{currentType.label} Photo</Text>
                        </View>
                    </CameraView>
                )}

                {/* Flash overlay */}
                <Animated.View
                    style={[styles.flashOverlay, { opacity: flashAnim }]}
                    pointerEvents="none"
                />

                {/* GPS watermark */}
                <View style={styles.geoTag}>
                    <Ionicons name="location" size={10} color={Colors.white} />
                    <Text style={styles.geoTagText}>GEO • {geoLocationName ?? salonName}</Text>
                </View>
            </View>

            {/* Bottom controls */}
            <View style={[styles.bottomControls, { paddingBottom: insets.bottom + Spacing.md }]}>
                {/* Photo counter */}
                <Text style={styles.photoCounter}>
                    {capturedCount}/{totalPhotos} Photos
                </Text>

                {/* Thumbnail strip */}
                <View style={styles.thumbnailStrip}>
                    {PHOTO_TYPES.map((type, i) => {
                        const isOptional = OPTIONAL_TYPES.has(type.key);
                        const isCaptured = isOptional
                            ? additionalPhotos.length > 0
                            : capturedPhotos[i] !== null;
                        return (
                            <TouchableOpacity
                                key={type.key}
                                onPress={() => setCurrentIndex(i)}
                                style={[
                                    styles.thumbnail,
                                    currentIndex === i && styles.thumbnailActive,
                                ]}
                            >
                                {isOptional && additionalPhotos.length > 0 ? (
                                    <View style={styles.thumbnailCaptured}>
                                        <Text style={styles.thumbnailCountText}>{additionalPhotos.length}</Text>
                                    </View>
                                ) : isCaptured ? (
                                    <View style={styles.thumbnailCaptured}>
                                        <Ionicons name="checkmark" size={16} color={Colors.white} />
                                    </View>
                                ) : (
                                    <Ionicons name={type.icon as any} size={16} color={Colors.gray500} />
                                )}
                                <Text style={styles.thumbnailLabel}>
                                    {isOptional ? 'Add+' : type.label.substring(0, 3)}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </View>

                {/* Capture / Done button */}
                <View style={styles.captureRow}>
                    {isAdditionalTab ? (
                        <View style={styles.additionalCaptureRow}>
                            <TouchableOpacity
                                style={[styles.captureButton, (!cameraReady || capturing) && styles.captureButtonDisabled]}
                                onPress={capturePhoto}
                                disabled={!cameraReady || capturing}
                            >
                                {capturing ? (
                                    <ActivityIndicator color={Colors.primary} />
                                ) : additionalPhotos.length > 0 ? (
                                    <Ionicons name="add" size={36} color={Colors.primary} />
                                ) : (
                                    <View style={styles.captureInner} />
                                )}
                            </TouchableOpacity>
                            {allMandatoryDone && (
                                <TouchableOpacity style={styles.doneButtonSmall} onPress={handleDone}>
                                    <Ionicons name="checkmark" size={22} color={Colors.white} />
                                    <Text style={styles.doneButtonText}>Done</Text>
                                </TouchableOpacity>
                            )}
                        </View>
                    ) : !currentPhoto ? (
                        <TouchableOpacity
                            style={[styles.captureButton, (!cameraReady || capturing) && styles.captureButtonDisabled]}
                            onPress={capturePhoto}
                            disabled={!cameraReady || capturing}
                        >
                            {capturing
                                ? <ActivityIndicator color={Colors.primary} />
                                : <View style={styles.captureInner} />
                            }
                        </TouchableOpacity>
                    ) : allCaptured ? (
                        <TouchableOpacity style={styles.doneButton} onPress={handleDone}>
                            <Ionicons name="checkmark" size={28} color={Colors.white} />
                        </TouchableOpacity>
                    ) : (
                        <TouchableOpacity
                            style={styles.nextButton}
                            onPress={() => {
                                const nextEmpty = capturedPhotos.findIndex((p, idx) => p === null && idx > currentIndex);
                                if (nextEmpty !== -1) setCurrentIndex(nextEmpty);
                                else {
                                    const firstEmpty = capturedPhotos.findIndex((p) => p === null);
                                    if (firstEmpty !== -1) setCurrentIndex(firstEmpty);
                                }
                            }}
                        >
                            <Ionicons name="arrow-forward" size={24} color={Colors.white} />
                        </TouchableOpacity>
                    )}
                </View>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: Colors.cameraBg },

    centered: {
        flex: 1, justifyContent: 'center', alignItems: 'center',
        backgroundColor: Colors.cameraBg, padding: Spacing.xl,
    },
    permText:  { ...Typography.body, color: Colors.gray400, marginTop: Spacing.lg },
    permTitle: { ...Typography.h2, color: Colors.white, textAlign: 'center', marginTop: Spacing.xl },
    permHint:  { ...Typography.body, color: Colors.gray400, textAlign: 'center', marginTop: Spacing.md, lineHeight: 22 },

    // Top
    topBar: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: Spacing.lg,
        paddingVertical: Spacing.sm,
    },
    topButton: { padding: Spacing.xs },
    topCenter: { flex: 1, marginLeft: Spacing.md },
    topTitle:   { ...Typography.h4, color: Colors.white },
    topSubtitle:{ ...Typography.caption, color: Colors.gray400 },
    timerBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: 'rgba(255,255,255,0.15)',
        paddingHorizontal: Spacing.sm,
        paddingVertical: Spacing.xs,
        borderRadius: BorderRadius.full,
    },
    timerText: { ...Typography.caption, color: Colors.white, fontWeight: '600' },

    // Steps
    stepBar: {
        flexDirection: 'row',
        paddingHorizontal: Spacing.lg,
        gap: Spacing.sm,
        marginVertical: Spacing.sm,
    },
    stepSegment: { flex: 1, height: 3, borderRadius: 2 },

    // Type tabs
    typeTabsRow: {
        flexDirection: 'row',
        paddingHorizontal: Spacing.lg,
        gap: Spacing.sm,
        paddingVertical: Spacing.sm,
        alignItems: 'center',
    },
    typeTab: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 4,
        height: 36,
        paddingHorizontal: Spacing.sm,
        borderRadius: BorderRadius.full,
        backgroundColor: 'rgba(255,255,255,0.08)',
    },
    typeTabActive:    { backgroundColor: Colors.primary },
    typeTabDone:      { backgroundColor: 'rgba(46,125,50,0.15)' },
    typeTabText:      { ...Typography.caption, color: Colors.gray400, fontSize: 11 },
    typeTabTextActive:{ color: Colors.white },
    typeTabTextDone:  { color: Colors.success },

    // Viewfinder
    viewfinder: {
        flex: 1,
        margin: Spacing.lg,
        borderRadius: BorderRadius.lg,
        backgroundColor: 'rgba(255,255,255,0.05)',
        overflow: 'hidden',
        justifyContent: 'center',
        alignItems: 'center',
    },
    camera:       { flex: 1, width: '100%' },
    guideOverlay: {
        position: 'absolute',
        bottom: Spacing.xl,
        left: 0, right: 0,
        alignItems: 'center',
        gap: Spacing.sm,
    },
    guideText:    { ...Typography.h4, color: 'rgba(255,255,255,0.5)' },
    guideHint:    { ...Typography.bodySmall, color: 'rgba(255,255,255,0.3)', textAlign: 'center' },

    capturedPreview: { flex: 1, width: '100%', position: 'relative' },
    capturedImage:   { flex: 1, resizeMode: 'cover' },
    retakeButton: {
        position: 'absolute',
        bottom: Spacing.lg,
        alignSelf: 'center',
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.xs,
        paddingHorizontal: Spacing.lg,
        paddingVertical: Spacing.sm,
        backgroundColor: 'rgba(0,0,0,0.6)',
        borderRadius: BorderRadius.full,
    },
    retakeText: { ...Typography.labelSmall, color: Colors.white },

    flashOverlay: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: Colors.white,
    },
    geoTag: {
        position: 'absolute',
        bottom: Spacing.md,
        left: Spacing.md,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: 'rgba(0,0,0,0.5)',
        paddingHorizontal: Spacing.sm,
        paddingVertical: 3,
        borderRadius: BorderRadius.sm,
    },
    geoTagText: { ...Typography.caption, color: Colors.white, fontSize: 9 },

    // Additional photos
    additionalView: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        gap: Spacing.md,
        width: '100%',
        paddingHorizontal: Spacing.md,
    },
    additionalStrip: {
        flexDirection: 'row',
        gap: Spacing.md,
        paddingHorizontal: Spacing.sm,
        paddingVertical: Spacing.sm,
    },
    additionalThumb: {
        width: 70, height: 70,
        borderRadius: BorderRadius.md,
        overflow: 'hidden',
        position: 'relative',
    },
    additionalThumbImg: { width: '100%', height: '100%', resizeMode: 'cover' },
    additionalRemove: {
        position: 'absolute',
        top: -4, right: -4,
        width: 20, height: 20,
        borderRadius: 10,
        backgroundColor: 'rgba(239,68,68,0.9)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    additionalCount: {
        ...Typography.label,
        color: Colors.white,
        textAlign: 'center',
    },

    // Bottom controls
    bottomControls: {
        paddingHorizontal: Spacing.lg,
        paddingTop: Spacing.md,
    },
    photoCounter: {
        ...Typography.labelSmall,
        color: Colors.gray400,
        textAlign: 'center',
        marginBottom: Spacing.sm,
    },
    thumbnailStrip: {
        flexDirection: 'row',
        justifyContent: 'center',
        gap: Spacing.md,
        marginBottom: Spacing.md,
    },
    thumbnail: {
        alignItems: 'center',
        justifyContent: 'center',
        gap: 4,
        paddingVertical: Spacing.sm,
        paddingHorizontal: Spacing.md,
        borderRadius: BorderRadius.md,
        backgroundColor: 'rgba(255,255,255,0.08)',
        minWidth: 60,
    },
    thumbnailActive: {
        backgroundColor: 'rgba(232,67,129,0.2)',
        borderWidth: 1,
        borderColor: Colors.primary,
    },
    thumbnailCaptured: {
        width: 24, height: 24,
        borderRadius: 12,
        backgroundColor: Colors.success,
        justifyContent: 'center',
        alignItems: 'center',
    },
    thumbnailCountText: { ...Typography.caption, color: Colors.white, fontSize: 11, fontWeight: '700' },
    thumbnailLabel:     { ...Typography.caption, color: Colors.gray500, fontSize: 10 },

    captureRow: {
        alignItems: 'center',
        paddingBottom: Spacing.sm,
    },
    captureButton: {
        width: 72, height: 72,
        borderRadius: 36,
        borderWidth: 4,
        borderColor: Colors.white,
        justifyContent: 'center',
        alignItems: 'center',
    },
    captureButtonDisabled: { opacity: 0.5 },
    captureInner: {
        width: 56, height: 56,
        borderRadius: 28,
        backgroundColor: Colors.white,
    },
    doneButton: {
        width: 64, height: 64,
        borderRadius: 32,
        backgroundColor: Colors.success,
        justifyContent: 'center',
        alignItems: 'center',
    },
    nextButton: {
        width: 64, height: 64,
        borderRadius: 32,
        backgroundColor: Colors.primary,
        justifyContent: 'center',
        alignItems: 'center',
    },
    additionalCaptureRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.xl,
    },
    doneButtonSmall: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.xs,
        backgroundColor: Colors.success,
        paddingHorizontal: Spacing.lg,
        paddingVertical: Spacing.md,
        borderRadius: BorderRadius.full,
    },
    doneButtonText: { ...Typography.label, color: Colors.white },
});
