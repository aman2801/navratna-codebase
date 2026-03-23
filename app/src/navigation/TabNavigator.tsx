/**
 * Navratna — Tab Navigator
 * Custom bottom tab bar: Home | Visits | Orders | History
 */
import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Typography, Spacing, Shadows } from '../theme';
import { HomeScreen } from '../features/home';
import { MyVisitsScreen } from '../features/salons';
import { HistoryScreen } from '../features/history';
import { OrdersScreen } from '../features/orders/OrdersScreen';
import type { TabParamList } from './types';

const Tab = createBottomTabNavigator<TabParamList>();

const TAB_CONFIG: Record<string, { icon: string; activeIcon: string; label: string }> = {
    Home: { icon: 'home-outline', activeIcon: 'home', label: 'Home' },
    Visits: { icon: 'document-text-outline', activeIcon: 'document-text', label: 'Visits' },
    Orders: { icon: 'cart-outline', activeIcon: 'cart', label: 'Orders' },
    History: { icon: 'time-outline', activeIcon: 'time', label: 'History' },
};

function CustomTabBar({ state, descriptors, navigation }: any) {
    const insets = useSafeAreaInsets();

    return (
        <View style={[tabStyles.container, { paddingBottom: insets.bottom || Spacing.sm }]}>
            {state.routes.map((route: any, index: number) => {
                const isFocused = state.index === index;
                const config = TAB_CONFIG[route.name];

                const onPress = () => {
                    const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                    if (!isFocused && !event.defaultPrevented) {
                        navigation.navigate(route.name);
                    }
                };

                return (
                    <TouchableOpacity
                        key={route.name}
                        onPress={onPress}
                        style={tabStyles.tab}
                        activeOpacity={0.7}
                    >
                        <Ionicons
                            name={(isFocused ? config.activeIcon : config.icon) as any}
                            size={24}
                            color={isFocused ? Colors.primary : Colors.gray500}
                        />
                        <Text
                            style={[
                                tabStyles.label,
                                { color: isFocused ? Colors.primary : Colors.gray500 },
                            ]}
                        >
                            {config.label}
                        </Text>
                    </TouchableOpacity>
                );
            })}
        </View>
    );
}

export function TabNavigator() {
    return (
        <Tab.Navigator
            tabBar={(props) => <CustomTabBar {...props} />}
            screenOptions={{ headerShown: false }}
        >
            <Tab.Screen name="Home" component={HomeScreen} />
            <Tab.Screen name="Visits" component={MyVisitsScreen} />
            <Tab.Screen name="Orders" component={OrdersScreen} />
            <Tab.Screen name="History" component={HistoryScreen} />
        </Tab.Navigator>
    );
}

const tabStyles = StyleSheet.create({
    container: {
        flexDirection: 'row',
        backgroundColor: Colors.white,
        borderTopWidth: 1,
        borderTopColor: Colors.border,
        paddingTop: Spacing.sm,
        ...Shadows.sm,
    },
    tab: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: Spacing.xs,
        gap: 2,
    },
    label: {
        ...Typography.caption,
        fontWeight: '500',
    },
});
