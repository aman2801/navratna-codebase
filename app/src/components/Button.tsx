/**
 * Navratna — Button Component
 * Variants: primary (gradient), secondary, outline, ghost
 */
import React from 'react';
import {
    TouchableOpacity,
    Text,
    StyleSheet,
    ActivityIndicator,
    ViewStyle,
    TextStyle,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, Typography, Spacing, BorderRadius } from '../theme';

interface ButtonProps {
    title: string;
    onPress: () => void;
    variant?: 'primary' | 'secondary' | 'outline' | 'ghost';
    size?: 'sm' | 'md' | 'lg';
    loading?: boolean;
    disabled?: boolean;
    icon?: React.ReactNode;
    fullWidth?: boolean;
    style?: ViewStyle;
}

export function Button({
    title,
    onPress,
    variant = 'primary',
    size = 'md',
    loading = false,
    disabled = false,
    icon,
    fullWidth = true,
    style,
}: ButtonProps) {
    const isDisabled = disabled || loading;
    const sizeStyles = sizeMap[size];

    if (variant === 'primary') {
        return (
            <TouchableOpacity
                onPress={onPress}
                disabled={isDisabled}
                activeOpacity={0.8}
                style={[fullWidth && styles.fullWidth, style]}
            >
                <LinearGradient
                    colors={isDisabled ? [Colors.gray400, Colors.gray500] : [...Colors.primaryGradient]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={[styles.base, sizeStyles.container, styles.primaryContainer]}
                >
                    {loading ? (
                        <ActivityIndicator color={Colors.white} size="small" />
                    ) : (
                        <>
                            {icon}
                            <Text style={[styles.primaryText, sizeStyles.text]}>{title}</Text>
                        </>
                    )}
                </LinearGradient>
            </TouchableOpacity>
        );
    }

    const variantStyle = variantMap[variant];

    return (
        <TouchableOpacity
            onPress={onPress}
            disabled={isDisabled}
            activeOpacity={0.7}
            style={[
                styles.base,
                sizeStyles.container,
                variantStyle.container,
                isDisabled && styles.disabled,
                fullWidth && styles.fullWidth,
                style,
            ]}
        >
            {loading ? (
                <ActivityIndicator color={variantStyle.loaderColor} size="small" />
            ) : (
                <>
                    {icon}
                    <Text style={[variantStyle.text, sizeStyles.text]}>{title}</Text>
                </>
            )}
        </TouchableOpacity>
    );
}

const styles = StyleSheet.create({
    base: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: Spacing.sm,
    },
    fullWidth: { width: '100%' },
    primaryContainer: { borderRadius: BorderRadius.xl },
    primaryText: { ...Typography.button, color: Colors.white },
    disabled: { opacity: 0.5 },
});

const sizeMap = {
    sm: {
        container: { paddingVertical: Spacing.sm, paddingHorizontal: Spacing.lg } as ViewStyle,
        text: { fontSize: 13 } as TextStyle,
    },
    md: {
        container: { paddingVertical: Spacing.md + 2, paddingHorizontal: Spacing.xl } as ViewStyle,
        text: { fontSize: 16 } as TextStyle,
    },
    lg: {
        container: { paddingVertical: Spacing.lg, paddingHorizontal: Spacing['2xl'] } as ViewStyle,
        text: { fontSize: 17 } as TextStyle,
    },
};

const variantMap = {
    secondary: {
        container: {
            backgroundColor: Colors.primarySoft,
            borderRadius: BorderRadius.xl,
        } as ViewStyle,
        text: { ...Typography.button, color: Colors.primary } as TextStyle,
        loaderColor: Colors.primary,
    },
    outline: {
        container: {
            backgroundColor: 'transparent',
            borderRadius: BorderRadius.xl,
            borderWidth: 1.5,
            borderColor: Colors.primary,
        } as ViewStyle,
        text: { ...Typography.button, color: Colors.primary } as TextStyle,
        loaderColor: Colors.primary,
    },
    ghost: {
        container: {
            backgroundColor: 'transparent',
            borderRadius: BorderRadius.xl,
        } as ViewStyle,
        text: { ...Typography.button, color: Colors.primary } as TextStyle,
        loaderColor: Colors.primary,
    },
};
