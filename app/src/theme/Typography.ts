/**
 * Navratna Design System — Typography
 */
import { TextStyle } from 'react-native';

export const FontFamily = {
    regular: 'System',
    medium: 'System',
    semiBold: 'System',
    bold: 'System',
} as const;

export const FontSize = {
    xs: 11,
    sm: 13,
    base: 15,
    md: 16,
    lg: 18,
    xl: 20,
    '2xl': 24,
    '3xl': 30,
    '4xl': 36,
    '5xl': 48,
} as const;

export const Typography: Record<string, TextStyle> = {
    displayLarge: { fontSize: FontSize['5xl'], fontWeight: '700', lineHeight: 56 },
    displayMedium: { fontSize: FontSize['4xl'], fontWeight: '700', lineHeight: 44 },
    h1: { fontSize: FontSize['3xl'], fontWeight: '700', lineHeight: 38 },
    h2: { fontSize: FontSize['2xl'], fontWeight: '600', lineHeight: 32 },
    h3: { fontSize: FontSize.xl, fontWeight: '600', lineHeight: 28 },
    h4: { fontSize: FontSize.lg, fontWeight: '600', lineHeight: 24 },
    bodyLarge: { fontSize: FontSize.md, fontWeight: '400', lineHeight: 24 },
    body: { fontSize: FontSize.base, fontWeight: '400', lineHeight: 22 },
    bodySmall: { fontSize: FontSize.sm, fontWeight: '400', lineHeight: 18 },
    label: { fontSize: FontSize.base, fontWeight: '500', lineHeight: 20 },
    labelSmall: { fontSize: FontSize.sm, fontWeight: '500', lineHeight: 18 },
    caption: { fontSize: FontSize.xs, fontWeight: '400', lineHeight: 16 },
    button: { fontSize: FontSize.md, fontWeight: '600', lineHeight: 20 },
    buttonSmall: { fontSize: FontSize.sm, fontWeight: '600', lineHeight: 18 },
};
