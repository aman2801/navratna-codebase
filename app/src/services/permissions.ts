/**
 * Navratna — Permissions Service
 * Centralized camera and location permission requests.
 */
import { Alert, Linking } from 'react-native';
import { Camera } from 'expo-camera';
import * as Location from 'expo-location';

/**
 * Requests camera permission.
 * Returns true if granted, false if denied.
 * Shows an actionable alert if previously denied (guides user to Settings).
 */
export async function requestCameraPermission(): Promise<boolean> {
  const { status } = await Camera.requestCameraPermissionsAsync();

  if (status === 'granted') return true;

  if (status === 'denied') {
    Alert.alert(
      'Camera Access Required',
      'Navratna needs camera access to capture visit photos. Please enable it in your device settings.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Open Settings', onPress: () => Linking.openSettings() },
      ]
    );
  }
  return false;
}

/**
 * Requests location (when-in-use) permission.
 * Returns true if granted, false if denied.
 * Shows an actionable alert if previously denied.
 */
export async function requestLocationPermission(): Promise<boolean> {
  const { status } = await Location.requestForegroundPermissionsAsync();

  if (status === 'granted') return true;

  if (status === 'denied') {
    Alert.alert(
      'Location Access Required',
      'Navratna needs your location to verify visit GPS coordinates. Please enable it in your device settings.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Open Settings', onPress: () => Linking.openSettings() },
      ]
    );
  }
  return false;
}

/**
 * Checks current status of both permissions without requesting.
 */
export async function checkAllPermissions(): Promise<{ camera: boolean; location: boolean }> {
  const [{ status: cameraStatus }, { status: locationStatus }] = await Promise.all([
    Camera.getCameraPermissionsAsync(),
    Location.getForegroundPermissionsAsync(),
  ]);

  return {
    camera: cameraStatus === 'granted',
    location: locationStatus === 'granted',
  };
}
