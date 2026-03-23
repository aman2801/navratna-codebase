/**
 * Navratna Design System — Colors
 * Pink/red gradient brand with green success accents.
 */
export const Colors = {
    // Brand
    primary: '#E84381',
    primaryDark: '#D94466',
    primaryLight: '#F06292',
    primaryGradient: ['#E84381', '#D94466'] as readonly [string, string],
    primarySoft: 'rgba(232, 67, 129, 0.08)',
    primarySoft2: 'rgba(232, 67, 129, 0.15)',

    // Success / Synced
    success: '#2E7D32',
    successLight: '#E8F5E9',
    successSoft: 'rgba(46, 125, 50, 0.08)',

    // Status
    completed: '#2E7D32',
    synced: '#2E7D32',
    assigned: '#F57C00',
    assignedLight: '#FFF3E0',
    inProgress: '#1976D2',
    inProgressLight: '#E3F2FD',
    failed: '#D32F2F',
    failedLight: '#FFEBEE',

    // Semantic
    warning: '#F57C00',
    warningLight: '#FFF3E0',
    error: '#D32F2F',
    errorLight: '#FFEBEE',
    info: '#1976D2',
    infoLight: '#E3F2FD',

    // Neutrals
    white: '#FFFFFF',
    black: '#000000',
    gray50: '#FAFAFA',
    gray100: '#F5F5F5',
    gray200: '#EEEEEE',
    gray300: '#E0E0E0',
    gray400: '#BDBDBD',
    gray500: '#9E9E9E',
    gray600: '#757575',
    gray700: '#616161',
    gray800: '#424242',
    gray900: '#212121',

    // Surfaces
    background: '#FFFFFF',
    backgroundSecondary: '#F8F9FA',
    surface: '#FFFFFF',
    card: '#FFFFFF',
    cardBorder: '#F0F0F0',

    // Text
    textPrimary: '#212529',
    textSecondary: '#6B7280',
    textTertiary: '#9E9E9E',
    textInverse: '#FFFFFF',

    // Borders
    border: '#F0F0F0',
    borderMedium: '#E0E0E0',
    borderError: '#D32F2F',
    borderFocus: '#E84381',

    // Camera
    cameraBg: '#1A1A1A',
    cameraOverlay: 'rgba(0, 0, 0, 0.6)',

    // Misc
    overlay: 'rgba(0, 0, 0, 0.5)',
    ripple: 'rgba(232, 67, 129, 0.12)',
    checkinBg: '#E8F5E9',
    checkinText: '#2E7D32',
} as const;
