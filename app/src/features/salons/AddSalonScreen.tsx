/**
 * Navratna — Add New Salon Screen
 * Form: salon name, owner, phone, address, PIN code, type, with validation.
 */
import React, { useState, useCallback, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    Alert,
    ActivityIndicator,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import { Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme';
import { Header, Button, Input } from '../../components';
import { useConfigStore } from '../../store';
import { salonsApi } from '../../services/salonsApi';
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

export function AddSalonScreen() {
    const navigation = useNavigation();
    const insets = useSafeAreaInsets();
    const { salonTypes } = useConfigStore();

    const [form, setForm] = useState({
        name: '',
        ownerName: '',
        phone: '',
        address: '',
        pinCode: '',
        salonType: '',
    });
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [submitting, setSubmitting] = useState(false);
    const [gpsCoords, setGpsCoords] = useState<{ latitude: number; longitude: number } | null>(null);
    const [mapAvailable] = useState(MapView !== null);
    const [manualLat, setManualLat] = useState('');
    const [manualLng, setManualLng] = useState('');
    const [fetchingLocation, setFetchingLocation] = useState(false);
    const pickedLocationName = useLocationName(gpsCoords?.latitude ?? null, gpsCoords?.longitude ?? null);

    // Auto-fetch GPS location on screen load
    useEffect(() => {
        (async () => {
            setFetchingLocation(true);
            try {
                const { status } = await Location.requestForegroundPermissionsAsync();
                if (status !== 'granted') return;
                const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
                const coords = { latitude: loc.coords.latitude, longitude: loc.coords.longitude };
                setGpsCoords(coords);
                setManualLat(coords.latitude.toString());
                setManualLng(coords.longitude.toString());

                // Reverse-geocode to auto-fill address & pincode
                try {
                    const [geo] = await Location.reverseGeocodeAsync(coords);
                    if (geo) {
                        const parts = [geo.street, geo.city, geo.region].filter(Boolean);
                        if (parts.length && !form.address) {
                            setForm((f) => ({ ...f, address: parts.join(', ') }));
                        }
                        if (geo.postalCode && !form.pinCode) {
                            setForm((f) => ({ ...f, pinCode: geo.postalCode }));
                        }
                    }
                } catch { /* reverse geocode can fail silently */ }
            } catch { /* location fetch failed — user can still enter manually */ }
            finally { setFetchingLocation(false); }
        })();
    }, []);

    const updateField = (key: string, value: string) => {
        setForm((f) => ({ ...f, [key]: value }));
        if (errors[key]) setErrors((e) => ({ ...e, [key]: '' }));
    };

    const validate = useCallback(() => {
        const newErrors: Record<string, string> = {};
        if (!form.name.trim()) newErrors.name = 'Salon name is required';
        if (!form.ownerName.trim()) newErrors.ownerName = 'Owner name is required';
        if (!form.phone.trim()) newErrors.phone = 'Phone number is required';
        else if (form.phone.length < 10) newErrors.phone = 'Enter a valid 10-digit number';
        if (!form.address.trim()) newErrors.address = 'Address is required';
        if (!form.pinCode.trim()) newErrors.pinCode = 'PIN code is required';
        else if (form.pinCode.length !== 6) newErrors.pinCode = 'Enter a valid 6-digit PIN';
        if (!form.salonType) newErrors.salonType = 'Please select a salon type';
        setErrors(newErrors);
        const errorKeys = Object.keys(newErrors);
        if (errorKeys.length > 0) {
            Alert.alert('Missing Fields', `Please fill in: ${errorKeys.map(k => newErrors[k]).join(', ')}`);
        }
        return errorKeys.length === 0;
    }, [form]);

    const handleUseCurrentLocation = async () => {
        setFetchingLocation(true);
        try {
            const { status } = await Location.requestForegroundPermissionsAsync();
            if (status !== 'granted') {
                Alert.alert('Permission denied', 'Location permission is required to use this feature.');
                return;
            }
            const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
            const coords = { latitude: loc.coords.latitude, longitude: loc.coords.longitude };
            setGpsCoords(coords);
            setManualLat(coords.latitude.toString());
            setManualLng(coords.longitude.toString());

            // Reverse-geocode to update address & pincode
            try {
                const [geo] = await Location.reverseGeocodeAsync(coords);
                if (geo) {
                    const parts = [geo.street, geo.city, geo.region].filter(Boolean);
                    if (parts.length) setForm((f) => ({ ...f, address: parts.join(', ') }));
                    if (geo.postalCode) setForm((f) => ({ ...f, pinCode: geo.postalCode }));
                }
            } catch { /* reverse geocode can fail silently */ }
        } catch {
            Alert.alert('Error', 'Could not get current location. Please try again.');
        } finally {
            setFetchingLocation(false);
        }
    };

    const handleSubmit = async () => {
        if (!validate()) return;
        setSubmitting(true);

        // Resolve GPS coords from map or manual inputs
        let resolvedCoords = gpsCoords;
        if (!resolvedCoords && !mapAvailable) {
            const lat = parseFloat(manualLat);
            const lng = parseFloat(manualLng);
            if (!isNaN(lat) && !isNaN(lng)) {
                resolvedCoords = { latitude: lat, longitude: lng };
            }
        }

        try {
            await salonsApi.create({
                name: form.name,
                ownerName: form.ownerName,
                phone: form.phone,
                address: form.address,
                pinCode: form.pinCode,
                salonType: form.salonType,
                ...(resolvedCoords ? { gpsCoords: `${resolvedCoords.latitude},${resolvedCoords.longitude}` } : {}),
            });
            Alert.alert('Success', `${form.name} has been added successfully!`, [
                { text: 'OK', onPress: () => navigation.goBack() },
            ]);
        } catch (err: any) {
            Alert.alert('Error', err?.response?.data?.error ?? 'Failed to add salon. Please try again.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <View style={styles.container}>
            <Header title="Add New Salon" onBack={() => navigation.goBack()} />

            <ScrollView
                contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 100 }]}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
            >
                {/* Salon Info */}
                <Text style={styles.sectionTitle}>Salon Information</Text>
                <View style={styles.card}>
                    <Input
                        label="Salon Name"
                        placeholder="e.g., Radha Beauty Salon"
                        value={form.name}
                        onChangeText={(v) => updateField('name', v)}
                        error={errors.name}
                        leftIcon={<Ionicons name="business-outline" size={18} color={Colors.gray400} />}
                    />
                    <Input
                        label="Owner Name"
                        placeholder="e.g., Rajesh Kumar"
                        value={form.ownerName}
                        onChangeText={(v) => updateField('ownerName', v)}
                        error={errors.ownerName}
                        leftIcon={<Ionicons name="person-outline" size={18} color={Colors.gray400} />}
                    />
                    <Input
                        label="Phone Number"
                        placeholder="10-digit mobile number"
                        value={form.phone}
                        onChangeText={(v) => updateField('phone', v)}
                        error={errors.phone}
                        keyboardType="phone-pad"
                        maxLength={10}
                        leftIcon={<Ionicons name="call-outline" size={18} color={Colors.gray400} />}
                    />
                </View>

                {/* Address */}
                <Text style={styles.sectionTitle}>Location</Text>
                <View style={styles.card}>
                    <Input
                        label="Address"
                        placeholder="Full street address"
                        value={form.address}
                        onChangeText={(v) => updateField('address', v)}
                        error={errors.address}
                        multiline
                        leftIcon={<Ionicons name="location-outline" size={18} color={Colors.gray400} />}
                    />
                    <Input
                        label="PIN Code"
                        placeholder="6-digit PIN"
                        value={form.pinCode}
                        onChangeText={(v) => updateField('pinCode', v)}
                        error={errors.pinCode}
                        keyboardType="number-pad"
                        maxLength={6}
                        leftIcon={<Ionicons name="map-outline" size={18} color={Colors.gray400} />}
                    />
                </View>

                {/* Map location picker */}
                <Text style={styles.sectionTitle}>GPS Location (Optional)</Text>
                <View style={styles.card}>
                    {mapAvailable && MapView && Marker ? (
                        <>
                            <MapView
                                style={styles.mapPicker}
                                initialRegion={
                                    gpsCoords
                                        ? { latitude: gpsCoords.latitude, longitude: gpsCoords.longitude, latitudeDelta: 0.005, longitudeDelta: 0.005 }
                                        : { latitude: 20.5937, longitude: 78.9629, latitudeDelta: 20, longitudeDelta: 20 }
                                }
                                onPress={(e: any) => setGpsCoords(e.nativeEvent.coordinate)}
                            >
                                {gpsCoords && (
                                    <Marker coordinate={gpsCoords} pinColor={Colors.primary} />
                                )}
                            </MapView>
                            {gpsCoords && (
                                <Text style={styles.coordsDisplay}>
                                    {pickedLocationName ?? 'Resolving location…'}
                                </Text>
                            )}
                        </>
                    ) : (
                        <>
                            <Input
                                label="Latitude"
                                placeholder="e.g. 28.6139"
                                value={manualLat}
                                onChangeText={setManualLat}
                                keyboardType="decimal-pad"
                                leftIcon={<Ionicons name="location-outline" size={18} color={Colors.gray400} />}
                            />
                            <Input
                                label="Longitude"
                                placeholder="e.g. 77.2090"
                                value={manualLng}
                                onChangeText={setManualLng}
                                keyboardType="decimal-pad"
                                leftIcon={<Ionicons name="location-outline" size={18} color={Colors.gray400} />}
                            />
                        </>
                    )}
                    <TouchableOpacity style={styles.gpsButton} onPress={handleUseCurrentLocation} disabled={fetchingLocation}>
                        {fetchingLocation ? (
                            <ActivityIndicator size="small" color={Colors.primary} />
                        ) : (
                            <Ionicons name="navigate-outline" size={18} color={Colors.primary} />
                        )}
                        <Text style={styles.gpsButtonText}>
                            {fetchingLocation ? 'Fetching Location...' : 'Use Current Location'}
                        </Text>
                    </TouchableOpacity>
                </View>

                {/* Salon Type */}
                <Text style={styles.sectionTitle}>Salon Type</Text>
                {errors.salonType ? <Text style={styles.typeError}>{errors.salonType}</Text> : null}
                <View style={styles.typeGrid}>
                    {salonTypes.map((type) => {
                        const isSelected = form.salonType === type;
                        return (
                            <TouchableOpacity
                                key={type}
                                style={[styles.typeChip, isSelected && styles.typeChipActive]}
                                onPress={() => updateField('salonType', type)}
                            >
                                <Text style={[styles.typeChipText, isSelected && styles.typeChipTextActive]}>
                                    {type}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </View>
            </ScrollView>

            {/* Submit */}
            <View style={[styles.bottomBar, { paddingBottom: insets.bottom + Spacing.md }]}>
                <Button
                    title="Add Salon"
                    onPress={handleSubmit}
                    loading={submitting}
                    icon={!submitting ? <Ionicons name="add" size={20} color={Colors.white} /> : undefined}
                />
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: Colors.backgroundSecondary },
    scrollContent: { paddingHorizontal: Spacing.lg },

    sectionTitle: {
        ...Typography.h4,
        color: Colors.textPrimary,
        marginTop: Spacing.xl,
        marginBottom: Spacing.md,
    },

    card: {
        backgroundColor: Colors.white,
        borderRadius: BorderRadius.xl,
        padding: Spacing.xl,
        ...Shadows.sm,
    },

    gpsButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: Spacing.sm,
        paddingVertical: Spacing.md,
        borderRadius: BorderRadius.lg,
        borderWidth: 1,
        borderColor: Colors.primary,
        borderStyle: 'dashed',
        marginTop: -Spacing.sm,
    },
    gpsButtonText: { ...Typography.label, color: Colors.primary },

    typeGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: Spacing.sm,
    },
    typeChip: {
        paddingHorizontal: Spacing.lg,
        paddingVertical: Spacing.md,
        borderRadius: BorderRadius.full,
        backgroundColor: Colors.white,
        borderWidth: 1,
        borderColor: Colors.border,
    },
    typeChipActive: {
        backgroundColor: Colors.primarySoft,
        borderColor: Colors.primary,
    },
    typeChipText: { ...Typography.labelSmall, color: Colors.textSecondary },
    typeChipTextActive: { color: Colors.primary },
    typeError: {
        ...Typography.caption,
        color: Colors.error,
        marginBottom: Spacing.sm,
        marginTop: -Spacing.xs,
    },

    bottomBar: {
        padding: Spacing.lg,
        backgroundColor: Colors.white,
        borderTopWidth: 1,
        borderTopColor: Colors.border,
    },

    mapPicker: {
        height: 200,
        width: '100%',
        borderRadius: BorderRadius.lg,
        marginBottom: Spacing.sm,
        overflow: 'hidden',
    },
    coordsDisplay: {
        ...Typography.caption,
        color: Colors.textSecondary,
        textAlign: 'center',
        marginBottom: Spacing.md,
        fontFamily: 'monospace',
    },
});
