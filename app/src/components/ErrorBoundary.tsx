/**
 * Navratna — Error Boundary
 * Global error boundary with crash recovery UI.
 */
import React, { Component, ErrorInfo, ReactNode } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Typography, Spacing, BorderRadius } from '../theme';

interface Props {
    children: ReactNode;
    fallback?: ReactNode;
}

interface State {
    hasError: boolean;
    error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
    constructor(props: Props) {
        super(props);
        this.state = { hasError: false, error: null };
    }

    static getDerivedStateFromError(error: Error): State {
        return { hasError: true, error };
    }

    componentDidCatch(error: Error, errorInfo: ErrorInfo) {
        // TODO: Send to crash reporting service (Sentry, Crashlytics)
        console.error('ErrorBoundary caught:', error, errorInfo);
    }

    handleRecover = () => {
        this.setState({ hasError: false, error: null });
    };

    render() {
        if (this.state.hasError) {
            if (this.props.fallback) {
                return this.props.fallback;
            }

            return (
                <View style={styles.container}>
                    <View style={styles.iconCircle}>
                        <Ionicons name="warning-outline" size={48} color={Colors.error} />
                    </View>
                    <Text style={styles.title}>Something went wrong</Text>
                    <Text style={styles.subtitle}>
                        The app encountered an unexpected error.{'\n'}
                        Please try again.
                    </Text>
                    {__DEV__ && this.state.error && (
                        <View style={styles.errorBox}>
                            <Text style={styles.errorText} numberOfLines={5}>
                                {this.state.error.message}
                            </Text>
                        </View>
                    )}
                    <TouchableOpacity style={styles.retryButton} onPress={this.handleRecover}>
                        <Ionicons name="refresh-outline" size={18} color={Colors.white} />
                        <Text style={styles.retryText}>Try Again</Text>
                    </TouchableOpacity>
                </View>
            );
        }

        return this.props.children;
    }
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: Colors.white,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: Spacing['2xl'],
    },
    iconCircle: {
        width: 80,
        height: 80,
        borderRadius: 40,
        backgroundColor: '#FFEBEE',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: Spacing['2xl'],
    },
    title: {
        ...Typography.h2,
        color: Colors.textPrimary,
        marginBottom: Spacing.sm,
    },
    subtitle: {
        ...Typography.body,
        color: Colors.textTertiary,
        textAlign: 'center',
        lineHeight: 22,
    },
    errorBox: {
        backgroundColor: Colors.gray100,
        borderRadius: BorderRadius.md,
        padding: Spacing.lg,
        marginTop: Spacing.xl,
        width: '100%',
    },
    errorText: {
        ...Typography.caption,
        color: Colors.error,
        fontFamily: 'monospace',
    },
    retryButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.sm,
        backgroundColor: Colors.primary,
        paddingHorizontal: Spacing['2xl'],
        paddingVertical: Spacing.md,
        borderRadius: BorderRadius.full,
        marginTop: Spacing['2xl'],
    },
    retryText: {
        ...Typography.label,
        color: Colors.white,
    },
});
