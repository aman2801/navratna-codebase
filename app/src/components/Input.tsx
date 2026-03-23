/**
 * Navratna — Input Component
 * Text input with label, error state, password toggle, and search variant.
 */
import React, { useState } from 'react';
import {
    View,
    TextInput,
    Text,
    StyleSheet,
    TouchableOpacity,
    TextInputProps,
    ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Typography, Spacing, BorderRadius } from '../theme';

interface InputProps extends Omit<TextInputProps, 'style'> {
    label?: string;
    error?: string;
    leftIcon?: React.ReactNode;
    isPassword?: boolean;
    containerStyle?: ViewStyle;
}

export function Input({
    label,
    error,
    leftIcon,
    isPassword = false,
    containerStyle,
    onFocus: onFocusProp,
    onBlur: onBlurProp,
    ...props
}: InputProps) {
    const [isFocused, setIsFocused] = useState(false);
    const [showPassword, setShowPassword] = useState(false);

    const borderColor = error
        ? Colors.borderError
        : isFocused
            ? Colors.borderFocus
            : Colors.borderMedium;

    return (
        <View style={[styles.container, containerStyle]}>
            {label && <Text style={styles.label}>{label}</Text>}
            <View style={[styles.inputWrapper, { borderColor }]}>
                {leftIcon && <View style={styles.leftIcon}>{leftIcon}</View>}
                <TextInput
                    {...props}
                    style={[styles.input, leftIcon ? styles.inputWithIcon : undefined]}
                    secureTextEntry={isPassword && !showPassword}
                    onFocus={(e) => {
                        setIsFocused(true);
                        onFocusProp?.(e);
                    }}
                    onBlur={(e) => {
                        setIsFocused(false);
                        onBlurProp?.(e);
                    }}
                    placeholderTextColor={Colors.gray400}
                />
                {isPassword && (
                    <TouchableOpacity
                        onPress={() => setShowPassword(!showPassword)}
                        style={styles.eyeButton}
                        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                    >
                        <Ionicons
                            name={showPassword ? 'eye-outline' : 'eye-off-outline'}
                            size={20}
                            color={Colors.gray500}
                        />
                    </TouchableOpacity>
                )}
            </View>
            {error && <Text style={styles.error}>{error}</Text>}
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        marginBottom: Spacing.lg,
    },
    label: {
        ...Typography.label,
        color: Colors.textPrimary,
        marginBottom: Spacing.sm,
    },
    inputWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1,
        borderRadius: BorderRadius.md,
        backgroundColor: Colors.white,
        minHeight: 48,
    },
    input: {
        flex: 1,
        ...Typography.body,
        color: Colors.textPrimary,
        paddingHorizontal: Spacing.lg,
        paddingVertical: Spacing.md,
    },
    inputWithIcon: {
        paddingLeft: Spacing.sm,
    },
    leftIcon: {
        paddingLeft: Spacing.lg,
    },
    eyeButton: {
        paddingHorizontal: Spacing.lg,
    },
    error: {
        ...Typography.caption,
        color: Colors.error,
        marginTop: Spacing.xs,
    },
});
