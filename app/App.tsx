/**
 * Navratna — App Entry Point
 * With ErrorBoundary, OfflineIndicator, Toast system, and push notification handling.
 */
import React, { useEffect, useRef } from 'react';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer, NavigationContainerRef } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as Notifications from 'expo-notifications';
import { RootNavigator } from './src/navigation';
import { ErrorBoundary, OfflineIndicator, ToastContainer } from './src/components';
import { initSyncService } from './src/services/SyncService';
import type { RootStackParamList } from './src/navigation/types';

export default function App() {
  const navigationRef = useRef<NavigationContainerRef<RootStackParamList>>(null);

  useEffect(() => {
    const unsubscribe = initSyncService();
    return unsubscribe;
  }, []);

  useEffect(() => {
    // Handle notification tap when app is backgrounded or killed
    const sub = Notifications.addNotificationResponseReceivedListener((response: Notifications.NotificationResponse) => {
      const data = response.notification.request.content.data ?? {};
      const nav = navigationRef.current;
      if (!nav) return;

      if (data.type === 'reminder' || data.type === 'sync') {
        nav.navigate('Notifications');
      }
    });

    return () => sub.remove();
  }, []);

  return (
    <ErrorBoundary>
      <SafeAreaProvider>
        <NavigationContainer ref={navigationRef}>
          <StatusBar style="auto" />
          <OfflineIndicator />
          <RootNavigator />
          <ToastContainer />
        </NavigationContainer>
      </SafeAreaProvider>
    </ErrorBoundary>
  );
}
