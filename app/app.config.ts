import { ExpoConfig, ConfigContext } from 'expo/config';

const GOOGLE_MAPS_API_KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_KEY ?? '';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Navratna',
  slug: 'Navratna',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/logo.png',
  userInterfaceStyle: 'light',
  newArchEnabled: true,
  splash: {
    image: './assets/logo.png',
    resizeMode: 'contain',
    backgroundColor: '#ffffff',
  },
  ios: {
    supportsTablet: true,
    config: {
      googleMapsApiKey: GOOGLE_MAPS_API_KEY,
    },
  },
  android: {
    package: 'com.navratna.fieldapp',
    adaptiveIcon: {
      foregroundImage: './assets/logo.png',
      backgroundColor: '#ffffff',
    },
    config: {
      googleMaps: {
        apiKey: GOOGLE_MAPS_API_KEY,
      },
    },
  },
  web: {
    favicon: './assets/favicon.png',
  },
  androidStatusBar: {
    translucent: true,
  },
  plugins: [
    [
      'expo-build-properties',
      {
        android: {
          usesCleartextTraffic: true,
        },
      },
    ],
    'expo-secure-store',
    [
      'expo-notifications',
      {
        color: '#E84381',
        sounds: [],
      },
    ],
    [
      'expo-camera',
      {
        cameraPermission: 'Allow Navratna to access your camera to capture visit photos.',
        microphonePermission: false,
      },
    ],
    [
      'expo-location',
      {
        locationWhenInUsePermission: 'Allow Navratna to access your location to verify visit GPS coordinates.',
      },
    ],
    [
      'expo-media-library',
      {
        photosPermission: 'Allow Navratna to save visit photos.',
        savePhotosPermission: true,
        isAccessMediaLocationEnabled: false,
      },
    ],
  ],
});
