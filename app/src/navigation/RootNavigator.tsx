/**
 * Navratna — Root Navigator
 * Manages Splash → Auth/Main flow + modal stacks.
 */
import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SplashScreen, LoginScreen } from '../features/auth';
import { OTPScreen } from '../features/auth/OTPScreen';
import { AddSalonScreen } from '../features/salons';
import { PlaceOrderScreen } from '../features/orders';
import { ProfileScreen } from '../features/profile';
import { VisitDetailsScreen } from '../features/visits/VisitDetailsScreen';
import { NotificationsScreen } from '../features/notifications/NotificationsScreen';
import { AttendanceScreen } from '../features/attendance/AttendanceScreen';
import { PersonalInfoScreen } from '../features/profile/PersonalInfoScreen';
import { SyncSettingsScreen } from '../features/profile/SyncSettingsScreen';
import { LanguageScreen } from '../features/profile/LanguageScreen';
import { HelpFAQScreen } from '../features/profile/HelpFAQScreen';
import { TermsPrivacyScreen } from '../features/profile/TermsPrivacyScreen';
import { TabNavigator } from './TabNavigator';
import { VisitFlowNavigator } from './VisitFlowNavigator';
import type { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

export function RootNavigator() {
    return (
        <Stack.Navigator
            initialRouteName="Splash"
            screenOptions={{
                headerShown: false,
                animation: 'fade',
            }}
        >
            <Stack.Screen name="Splash" component={SplashScreen} />
            <Stack.Screen
                name="Auth"
                component={LoginScreen}
                options={{ animation: 'slide_from_right' }}
            />
            <Stack.Screen
                name="OTP"
                component={OTPScreen}
                options={{ animation: 'slide_from_right' }}
            />
            <Stack.Screen
                name="Main"
                component={TabNavigator}
                options={{ animation: 'fade' }}
            />
            <Stack.Screen
                name="VisitFlow"
                component={VisitFlowNavigator}
                options={{ animation: 'slide_from_bottom', presentation: 'fullScreenModal' }}
            />
            <Stack.Screen
                name="AddSalon"
                component={AddSalonScreen}
                options={{ animation: 'slide_from_right' }}
            />
            <Stack.Screen
                name="PlaceOrder"
                component={PlaceOrderScreen}
                options={{ animation: 'slide_from_right' }}
            />
            <Stack.Screen
                name="Profile"
                component={ProfileScreen}
                options={{ animation: 'slide_from_right' }}
            />
            <Stack.Screen
                name="Notifications"
                component={NotificationsScreen}
                options={{ animation: 'slide_from_right' }}
            />
            <Stack.Screen
                name="VisitDetails"
                component={VisitDetailsScreen}
                options={{ animation: 'slide_from_right' }}
            />
            <Stack.Screen
                name="Attendance"
                component={AttendanceScreen}
                options={{ animation: 'slide_from_right' }}
            />
            <Stack.Screen
                name="PersonalInfo"
                component={PersonalInfoScreen}
                options={{ animation: 'slide_from_right' }}
            />
            <Stack.Screen
                name="SyncSettings"
                component={SyncSettingsScreen}
                options={{ animation: 'slide_from_right' }}
            />
            <Stack.Screen
                name="Language"
                component={LanguageScreen}
                options={{ animation: 'slide_from_right' }}
            />
            <Stack.Screen
                name="HelpFAQ"
                component={HelpFAQScreen}
                options={{ animation: 'slide_from_right' }}
            />
            <Stack.Screen
                name="TermsPrivacy"
                component={TermsPrivacyScreen}
                options={{ animation: 'slide_from_right' }}
            />
        </Stack.Navigator>
    );
}
