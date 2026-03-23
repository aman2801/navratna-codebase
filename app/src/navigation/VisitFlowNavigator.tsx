/**
 * Navratna — Visit Flow Navigator
 * GPS → Camera → Review → Done
 */
import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import {
    GPSValidationScreen,
    CameraScreen,
    ReviewVisitScreen,
    VisitDoneScreen,
} from '../features/visits';
import type { VisitFlowParamList, RootStackParamList } from './types';

const Stack = createNativeStackNavigator<VisitFlowParamList>();

export function VisitFlowNavigator() {
    const route = useRoute<RouteProp<RootStackParamList, 'VisitFlow'>>();
    const { salonId, salonName } = route.params;

    return (
        <Stack.Navigator
            screenOptions={{
                headerShown: false,
                animation: 'slide_from_right',
                gestureEnabled: false,
            }}
        >
            <Stack.Screen
                name="GPSValidation"
                component={GPSValidationScreen}
                initialParams={{ salonId, salonName }}
            />
            <Stack.Screen name="Camera" component={CameraScreen} />
            <Stack.Screen name="ReviewVisit" component={ReviewVisitScreen} />
            <Stack.Screen
                name="VisitDone"
                component={VisitDoneScreen}
                options={{ gestureEnabled: false }}
            />
        </Stack.Navigator>
    );
}
