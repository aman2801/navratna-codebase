/**
 * Navratna — Push Notifications Service
 * Registers for push notifications and sends the Expo push token to the backend.
 * Only works on physical devices — gracefully skips on simulators and web.
 */
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { api } from './api';

// Foreground notification behavior
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: false,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

/**
 * Request permission and get the Expo push token.
 * Returns null if on web, simulator, or if user denies permission.
 */
export async function registerForPushNotifications(): Promise<string | null> {
  // Push notifications only work on physical devices
  if (Platform.OS === 'web' || !Device.isDevice) {
    return null;
  }

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;

  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  if (finalStatus !== 'granted') {
    return null; // User denied; non-blocking
  }

  const token = (await Notifications.getExpoPushTokenAsync()).data;
  return token;
}

/**
 * Register push token with the backend after login.
 * Best-effort — failure does not block login.
 */
export async function syncPushToken(): Promise<void> {
  try {
    const token = await registerForPushNotifications();
    if (token) {
      await api.post('/me/push-token', { token });
    }
  } catch {
    // Non-critical — swallow silently
  }
}
