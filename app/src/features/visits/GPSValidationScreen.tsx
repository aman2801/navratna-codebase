/**
 * Navratna — GPS Validation Screen (Step 1/3)
 * Acquires real device GPS location before starting a salon visit.
 * Auto-advances when location accuracy reaches the threshold.
 */
import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    Animated,
    Easing,
    ActivityIndicator,
    Alert,
    ScrollView,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import * as Location from 'expo-location';
import Svg, { Circle } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Typography, Spacing, BorderRadius } from '../../theme';
import { Header, Button } from '../../components';
import { requestLocationPermission } from '../../services/permissions';
import { useVisitsStore } from '../../store/visitsStore';
import { useConfigStore } from '../../store/configStore';
import type { VisitFlowParamList } from '../../navigation/types';
import { salonsApi } from '../../services/salonsApi';
import { parseCoords, distanceMeters, formatDistance } from '../../utils/geo';
import { useLocationName } from '../../hooks/useLocationName';

let MapView: React.ComponentType<any> | null = null;
let Marker: React.ComponentType<any> | null = null;
try {
    const rnMaps = require('react-native-maps');
    MapView = rnMaps.default;
    Marker = rnMaps.Marker;
} catch {
    // Expo Go — maps not available
}

type Nav   = NativeStackNavigationProp<VisitFlowParamList, 'GPSValidation'>;
type Route = RouteProp<VisitFlowParamList, 'GPSValidation'>;

// Default GPS accuracy threshold (overridden by server config)
const DEFAULT_ACCURACY_THRESHOLD = 30;
// Timeout after 60 seconds if accuracy never reaches threshold
const GPS_TIMEOUT_MS = 60_000;
// Worst accuracy we display for the gauge (beyond this = 0% shown)
const WORST_ACCURACY_M = 200;

const STEPS = ['GPS Validation', 'Camera', 'Review Visit'];

type GpsState = 'requesting' | 'acquiring' | 'ready' | 'timeout' | 'denied';

interface GpsCoords {
    latitude: number;
    longitude: number;
    accuracy: number;
}

/** Maps real accuracy (meters) to a 0-100 gauge percentage. */
function accuracyToPercent(accuracy: number, threshold: number): number {
    if (accuracy <= threshold) return 100;
    if (accuracy >= WORST_ACCURACY_M) return 0;
    return Math.round(
        ((WORST_ACCURACY_M - accuracy) / (WORST_ACCURACY_M - threshold)) * 100
    );
}

/** Maps distance from salon (meters) to a 0-100 gauge percentage. */
const WORST_DISTANCE_M = 5000; // 5 km = 0% on gauge
function distanceToPercent(distance: number, threshold: number): number {
    if (distance <= threshold) return 100;
    if (distance >= WORST_DISTANCE_M) return 0;
    return Math.round(
        ((WORST_DISTANCE_M - distance) / (WORST_DISTANCE_M - threshold)) * 100
    );
}

export function GPSValidationScreen() {
    const navigation = useNavigation<Nav>();
    const route      = useRoute<Route>();
    const { salonId, salonName } = route.params;
    const ACCURACY_THRESHOLD = useConfigStore((s) => s.gpsAccuracyThresholdM) || DEFAULT_ACCURACY_THRESHOLD;

    const [gpsState, setGpsState] = useState<GpsState>('requesting');
    const [coords, setCoords]     = useState<GpsCoords | null>(null);
    const [gaugePercent, setGaugePercent] = useState(0);
    const [mapAvailable, setMapAvailable] = useState(MapView !== null);
    const [salonCoords, setSalonCoords] = useState<{ latitude: number; longitude: number } | null>(null);
    const mapRef = useRef<any>(null);
    const PROXIMITY_THRESHOLD = useConfigStore((s) => s.gpsMismatchThresholdM) || 100;
    const thresholdRef = useRef(ACCURACY_THRESHOLD);
    thresholdRef.current = ACCURACY_THRESHOLD;
    const proximityRef = useRef(PROXIMITY_THRESHOLD);
    proximityRef.current = PROXIMITY_THRESHOLD;

    const animatedAccuracy = useRef(new Animated.Value(0)).current;
    const pulseAnim        = useRef(new Animated.Value(1)).current;
    const iconRotation     = useRef(new Animated.Value(0)).current;
    const subscriptionRef  = useRef<Location.LocationSubscription | null>(null);
    const timeoutRef       = useRef<ReturnType<typeof setTimeout> | null>(null);
    const pulseRef         = useRef<Animated.CompositeAnimation | null>(null);
    const rotationRef      = useRef<Animated.CompositeAnimation | null>(null);
    const salonCoordsRef   = useRef<{ latitude: number; longitude: number } | null>(null);

    // Start pulse + rotation animations
    const startAnimations = useCallback(() => {
        pulseRef.current = Animated.loop(
            Animated.sequence([
                Animated.timing(pulseAnim, { toValue: 1.15, duration: 1000, useNativeDriver: true }),
                Animated.timing(pulseAnim, { toValue: 1,    duration: 1000, useNativeDriver: true }),
            ])
        );
        rotationRef.current = Animated.loop(
            Animated.timing(iconRotation, {
                toValue: 1,
                duration: 3000,
                easing: Easing.linear,
                useNativeDriver: true,
            })
        );
        pulseRef.current.start();
        rotationRef.current.start();
    }, [pulseAnim, iconRotation]);

    const stopAnimations = useCallback(() => {
        pulseRef.current?.stop();
        rotationRef.current?.stop();
    }, []);

    const stopWatching = useCallback(() => {
        subscriptionRef.current?.remove();
        subscriptionRef.current = null;
        if (timeoutRef.current) {
            clearTimeout(timeoutRef.current);
            timeoutRef.current = null;
        }
    }, []);

    const startWatching = useCallback(async () => {
        setGpsState('acquiring');
        setGaugePercent(0);
        animatedAccuracy.setValue(0);

        // 60-second timeout
        timeoutRef.current = setTimeout(() => {
            stopWatching();
            stopAnimations();
            setGpsState('timeout');
        }, GPS_TIMEOUT_MS);

        subscriptionRef.current = await Location.watchPositionAsync(
            {
                accuracy: Location.Accuracy.High,
                timeInterval: 1000,
                distanceInterval: 0,
            },
            (loc) => {
                const acc = loc.coords.accuracy ?? WORST_ACCURACY_M;
                const threshold = thresholdRef.current;

                setCoords({
                    latitude:  loc.coords.latitude,
                    longitude: loc.coords.longitude,
                    accuracy:  acc,
                });

                // Gauge shows distance from salon (if salon coords known), else accuracy
                const sc = salonCoordsRef.current;
                const pct = sc
                    ? distanceToPercent(
                          distanceMeters(loc.coords.latitude, loc.coords.longitude, sc.latitude, sc.longitude),
                          proximityRef.current
                      )
                    : accuracyToPercent(acc, threshold);

                setGaugePercent(pct);

                Animated.timing(animatedAccuracy, {
                    toValue: pct,
                    duration: 400,
                    useNativeDriver: false,
                }).start();

                if (acc <= threshold) {
                    stopWatching();
                    stopAnimations();
                    setGpsState('ready');
                }
            }
        );
    }, [animatedAccuracy, stopAnimations, stopWatching]);

    // Request permission and start watching on mount
    useEffect(() => {
        let mounted = true;

        (async () => {
            startAnimations();
            const granted = await requestLocationPermission();
            if (!mounted) return;
            if (!granted) {
                stopAnimations();
                setGpsState('denied');
                return;
            }
            await startWatching();
        })();

        return () => {
            mounted = false;
            stopWatching();
            stopAnimations();
        };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Fetch salon GPS coords for map
    useEffect(() => {
        salonsApi.getById(salonId).then(r => {
            const parsed = parseCoords(r.data.gpsCoords);
            if (parsed) {
                setSalonCoords(parsed);
                salonCoordsRef.current = parsed;
            }
        }).catch(() => {});
    }, [salonId]);

    // Fit map to both markers when coords update
    useEffect(() => {
        if (mapRef.current && coords && salonCoords) {
            mapRef.current.fitToCoordinates(
                [{ latitude: coords.latitude, longitude: coords.longitude }, salonCoords],
                { edgePadding: { top: 40, right: 40, bottom: 40, left: 40 }, animated: true }
            );
        }
    }, [coords, salonCoords]);

    const [creating, setCreating] = useState(false);
    const locationName = useLocationName(coords?.latitude ?? null, coords?.longitude ?? null);

    const proceedToCamera = useCallback(async () => {
        if (!coords) return;
        setCreating(true);
        try {
            const today = new Date().toISOString().split('T')[0];
            const { startVisitOnServer } = useVisitsStore.getState();
            const visitId = await startVisitOnServer({
                salonId,
                status: 'in_progress',
                gpsCoords: `${coords.latitude},${coords.longitude}`,
                gpsAccuracy: coords.accuracy,
                startTime: new Date().toISOString(),
                date: today,
            });
            navigation.navigate('Camera', {
                salonId,
                salonName,
                gpsCoords: `${coords.latitude},${coords.longitude}`,
                visitId,
                visitStartedAt: Date.now(),
            });
        } catch {
            Alert.alert('Error', 'Could not start visit. Please check your connection and try again.');
        } finally {
            setCreating(false);
        }
    }, [coords, navigation, salonId, salonName]);

    const handleContinue = useCallback(async () => {
        if (!coords || creating) return;

        // GPS proximity check — use same distance as displayed on screen
        if (salonCoords) {
            const dist = distanceMeters(
                coords.latitude, coords.longitude,
                salonCoords.latitude, salonCoords.longitude
            );
            const distStr = formatDistance(dist);
            if (dist > PROXIMITY_THRESHOLD) {
                Alert.alert(
                    'Too Far from Salon',
                    `You are ${distStr} away from ${salonName}. You must be within ${PROXIMITY_THRESHOLD}m of the salon to start a visit.\n\nPlease move closer and try again.`,
                    [{ text: 'OK' }]
                );
                return;
            }
        }

        await proceedToCamera();
    }, [coords, creating, salonCoords, PROXIMITY_THRESHOLD, salonName, proceedToCamera]);

    const handleRetry = useCallback(async () => {
        startAnimations();
        const granted = await requestLocationPermission();
        if (granted) await startWatching();
        else {
            stopAnimations();
            setGpsState('denied');
        }
    }, [startAnimations, startWatching, stopAnimations]);

    // SVG ring gauge
    const ringSize        = 180;
    const strokeWidth     = 10;
    const radius          = (ringSize - strokeWidth) / 2;
    const circumference   = 2 * Math.PI * radius;
    const strokeDashoffset = circumference * (1 - gaugePercent / 100);

    const iconRotate = iconRotation.interpolate({
        inputRange:  [0, 1],
        outputRange: ['0deg', '360deg'],
    });

    const distanceM = coords && salonCoords
        ? distanceMeters(coords.latitude, coords.longitude, salonCoords.latitude, salonCoords.longitude)
        : null;
    const distanceText = distanceM !== null ? formatDistance(distanceM) : null;
    const isTooFar = distanceM !== null && distanceM > PROXIMITY_THRESHOLD;

    // GPS is "complete" only when accuracy is good AND user is near the salon
    // If salon coords aren't available yet, allow proceeding (handleContinue will recheck)
    const accuracyReady = gpsState === 'ready';
    const isComplete = accuracyReady && !isTooFar;

    return (
        <View style={styles.container}>
            <Header
                title="GPS Validation"
                subtitle="Step 1 of 3"
                onBack={() => navigation.goBack()}
            />

            {/* Step progress bar */}
            <View style={styles.stepBar}>
                {STEPS.map((_, i) => (
                    <View
                        key={i}
                        style={[
                            styles.stepSegment,
                            { backgroundColor: i === 0 ? Colors.primary : Colors.gray200 },
                        ]}
                    />
                ))}
            </View>

            {/* Location Map */}
            {mapAvailable && MapView && Marker ? (
                <View style={styles.mapContainer}>
                    <MapView
                        ref={mapRef}
                        style={styles.map}
                        initialRegion={
                            salonCoords
                                ? { latitude: salonCoords.latitude, longitude: salonCoords.longitude, latitudeDelta: 0.01, longitudeDelta: 0.01 }
                                : { latitude: 20.5937, longitude: 78.9629, latitudeDelta: 20, longitudeDelta: 20 }
                        }
                        onError={() => setMapAvailable(false)}
                    >
                        {coords && (
                            <Marker
                                coordinate={{ latitude: coords.latitude, longitude: coords.longitude }}
                                pinColor="blue"
                                title="Your location"
                            />
                        )}
                        {salonCoords && (
                            <Marker
                                coordinate={salonCoords}
                                pinColor="#e91e63"
                                title={salonName}
                            />
                        )}
                    </MapView>
                    {distanceText && (
                        <Text style={[styles.distanceText, isTooFar && styles.distanceWarning]}>
                            {isTooFar ? `⚠ You are ${distanceText} away (must be within ${PROXIMITY_THRESHOLD}m)` : `You are ${distanceText} from this salon`}
                        </Text>
                    )}
                </View>
            ) : (
                <View style={styles.mapFallback}>
                    {coords && <Text style={styles.mapFallbackText}>Your Location: {locationName ?? 'Locating…'}</Text>}
                    {salonCoords && <Text style={styles.mapFallbackText}>Salon: {salonName}</Text>}
                    {distanceText && <Text style={[styles.mapFallbackText, isTooFar && styles.distanceWarning]}>
                        {isTooFar ? `⚠ Distance: ${distanceText} (must be within ${PROXIMITY_THRESHOLD}m)` : `Distance: ${distanceText} from salon`}
                    </Text>}
                </View>
            )}

            {/* GPS Gauge */}
            <View style={styles.gaugeContainer}>
                <Animated.View style={{ transform: [{ scale: isComplete ? 1 : pulseAnim }] }}>
                    <View style={styles.gaugeOuter}>
                        <Svg width={ringSize} height={ringSize}>
                            <Circle
                                cx={ringSize / 2}
                                cy={ringSize / 2}
                                r={radius}
                                stroke={Colors.gray200}
                                strokeWidth={strokeWidth}
                                fill="none"
                            />
                            <Circle
                                cx={ringSize / 2}
                                cy={ringSize / 2}
                                r={radius}
                                stroke={isComplete ? Colors.success : (accuracyReady && isTooFar) ? Colors.error : Colors.primary}
                                strokeWidth={strokeWidth}
                                fill="none"
                                strokeDasharray={circumference}
                                strokeDashoffset={strokeDashoffset}
                                strokeLinecap="round"
                                rotation="-90"
                                origin={`${ringSize / 2}, ${ringSize / 2}`}
                            />
                        </Svg>
                        <View style={styles.gaugeCenter}>
                            {isComplete ? (
                                <View style={styles.successIcon}>
                                    <Ionicons name="checkmark" size={40} color={Colors.success} />
                                </View>
                            ) : accuracyReady && isTooFar ? (
                                <View style={[styles.successIcon, { backgroundColor: '#FFEBEE' }]}>
                                    <Ionicons name="warning" size={40} color={Colors.error} />
                                </View>
                            ) : gpsState === 'requesting' ? (
                                <ActivityIndicator color={Colors.primary} size="large" />
                            ) : (
                                <Animated.View style={{ transform: [{ rotate: iconRotate }] }}>
                                    <Ionicons name="navigate" size={40} color="#1565C0" />
                                </Animated.View>
                            )}
                        </View>
                    </View>
                </Animated.View>

                {/* Distance from salon display */}
                <Text style={[styles.percentage, isComplete ? styles.percentageSuccess : isTooFar ? styles.percentageError : undefined]}>
                    {gpsState === 'requesting'
                        ? '—'
                        : distanceText
                        ? distanceText
                        : coords
                        ? 'Calculating…'
                        : '—'}
                </Text>
                <Text style={styles.gpsLabel}>
                    {gpsState === 'requesting' ? 'Requesting permission…' : 'Distance from Salon'}
                </Text>

                {/* Progress bar */}
                <View style={styles.accuracyBar}>
                    <View
                        style={[
                            styles.accuracyFill,
                            {
                                width: `${gaugePercent}%`,
                                backgroundColor: isComplete ? Colors.success : Colors.primary,
                            },
                        ]}
                    />
                </View>

                {/* State-specific messages */}
                {isComplete && coords && (
                    <>
                        <View style={styles.verifiedRow}>
                            <Ionicons name="shield-checkmark-outline" size={18} color={Colors.success} />
                            <Text style={styles.verifiedText}>Location verified successfully</Text>
                        </View>
                        <View style={styles.coordsCard}>
                            <Ionicons name="location" size={18} color={Colors.primary} />
                            <View>
                                <Text style={styles.coordsText}>
                                    {locationName ?? 'Resolving location…'}
                                </Text>
                                <Text style={styles.coordsAccuracy}>
                                    Accuracy: ±{Math.round(coords.accuracy)} m
                                </Text>
                            </View>
                        </View>
                    </>
                )}

                {accuracyReady && isTooFar && coords && (
                    <>
                        <View style={styles.verifiedRow}>
                            <Ionicons name="warning-outline" size={18} color={Colors.error} />
                            <Text style={[styles.verifiedText, { color: Colors.error }]}>Too far from salon</Text>
                        </View>
                        <Text style={styles.statusHint}>
                            You are {distanceText} away. Move within {PROXIMITY_THRESHOLD}m of the salon to continue.
                        </Text>
                    </>
                )}

                {(gpsState === 'requesting' || gpsState === 'acquiring') && (
                    <>
                        <Text style={styles.statusText}>
                            {gpsState === 'requesting'
                                ? 'Please grant location access…'
                                : 'Acquiring your location…'}
                        </Text>
                        <Text style={styles.statusHint}>
                            Stand near the salon entrance for{'\n'}better accuracy. Keep GPS enabled.
                        </Text>
                    </>
                )}

                {gpsState === 'timeout' && (
                    <>
                        <Text style={styles.statusText}>GPS Signal Weak</Text>
                        <Text style={styles.statusHint}>
                            Could not get accurate GPS after 60 seconds.{'\n'}
                            Move to an open area and try again.
                        </Text>
                    </>
                )}

                {gpsState === 'denied' && (
                    <>
                        <Text style={styles.statusText}>Location Disabled</Text>
                        <Text style={styles.statusHint}>
                            Location access is required to verify your visit GPS coordinates.{'\n'}
                            Please enable it in Settings.
                        </Text>
                    </>
                )}
            </View>

            {/* Bottom button */}
            <View style={styles.bottomBar}>
                {isComplete ? (
                    <Button
                        title={creating ? 'Starting visit…' : 'Continue to Camera'}
                        onPress={handleContinue}
                        loading={creating}
                        disabled={creating}
                    />
                ) : accuracyReady && isTooFar ? (
                    <Button
                        title={`Too far from salon (${distanceText})`}
                        onPress={() => {}}
                        disabled
                    />
                ) : gpsState === 'timeout' || gpsState === 'denied' ? (
                    <Button title="Retry" onPress={handleRetry} />
                ) : (
                    <Button
                        title="Validating Location…"
                        onPress={() => {}}
                        disabled
                        loading
                    />
                )}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: Colors.white },

    stepBar: {
        flexDirection: 'row',
        paddingHorizontal: Spacing.lg,
        gap: Spacing.sm,
        marginBottom: Spacing['2xl'],
    },
    stepSegment: {
        flex: 1,
        height: 4,
        borderRadius: 2,
    },

    gaugeContainer: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: Spacing['2xl'],
    },
    gaugeOuter: {
        width: 180,
        height: 180,
        justifyContent: 'center',
        alignItems: 'center',
    },
    gaugeCenter: {
        position: 'absolute',
        width: 80,
        height: 80,
        borderRadius: 40,
        backgroundColor: '#E3F2FD',
        justifyContent: 'center',
        alignItems: 'center',
    },
    successIcon: {
        width: 80,
        height: 80,
        borderRadius: 40,
        backgroundColor: Colors.successLight,
        justifyContent: 'center',
        alignItems: 'center',
    },

    percentage: {
        ...Typography.displayMedium,
        color: Colors.primary,
        marginTop: Spacing.lg,
    },
    percentageSuccess: { color: Colors.success },
    percentageError: { color: Colors.error },
    gpsLabel: {
        ...Typography.body,
        color: Colors.textTertiary,
        marginTop: Spacing.xs,
    },
    accuracyBar: {
        width: '80%',
        height: 6,
        backgroundColor: Colors.gray200,
        borderRadius: 3,
        marginTop: Spacing.lg,
        overflow: 'hidden',
    },
    accuracyFill: {
        height: '100%',
        borderRadius: 3,
    },

    statusText: {
        ...Typography.h4,
        color: Colors.textPrimary,
        marginTop: Spacing['2xl'],
        textAlign: 'center',
    },
    statusHint: {
        ...Typography.body,
        color: Colors.textTertiary,
        marginTop: Spacing.sm,
        textAlign: 'center',
        lineHeight: 22,
    },

    verifiedRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.sm,
        marginTop: Spacing['2xl'],
    },
    verifiedText: {
        ...Typography.label,
        color: Colors.success,
    },
    coordsCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.md,
        backgroundColor: Colors.gray50,
        borderRadius: BorderRadius.lg,
        padding: Spacing.lg,
        marginTop: Spacing.lg,
        width: '80%',
    },
    coordsText: {
        ...Typography.label,
        color: Colors.textPrimary,
    },
    coordsAccuracy: {
        ...Typography.caption,
        color: Colors.textTertiary,
        marginTop: 2,
    },

    bottomBar: {
        padding: Spacing.lg,
        paddingBottom: Spacing['3xl'],
    },

    mapContainer: {
        marginHorizontal: Spacing.lg,
        marginBottom: Spacing.lg,
        borderRadius: BorderRadius.lg,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: Colors.gray200,
    },
    map: {
        height: 200,
        width: '100%',
    },
    distanceText: {
        ...Typography.caption,
        color: Colors.textSecondary,
        textAlign: 'center',
        paddingVertical: Spacing.sm,
        backgroundColor: Colors.gray50,
    },
    distanceWarning: {
        color: Colors.error,
        fontWeight: '600',
    },
    mapFallback: {
        marginHorizontal: Spacing.lg,
        marginBottom: Spacing.lg,
        backgroundColor: Colors.gray50,
        borderRadius: BorderRadius.lg,
        padding: Spacing.lg,
        borderWidth: 1,
        borderColor: Colors.gray200,
        gap: Spacing.xs,
    },
    mapFallbackText: {
        ...Typography.caption,
        color: Colors.textTertiary,
    },
});
