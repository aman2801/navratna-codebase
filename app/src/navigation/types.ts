/**
 * Navratna — Navigation Types
 */

export type RootStackParamList = {
    Splash: undefined;
    Auth: undefined;
    OTP: { mobile: string };
    Main: undefined;
    AddSalon: undefined;
    Profile: undefined;
    Notifications: undefined;
    Attendance: undefined;
    PersonalInfo: undefined;
    SyncSettings: undefined;
    Language: undefined;
    HelpFAQ: undefined;
    TermsPrivacy: undefined;
    VisitFlow: { salonId: string; salonName: string };
    PlaceOrder: { salonId: string; salonName: string };
    PhotoPreview: { photos: string[]; initialIndex: number };
    VisitDetails: {
        visitId: string;
        salonName: string;
        salonId: string;
        address: string;
        time: string;
        status: string;
        photoCount: number;
        date?: string;
    };
};

export type AuthStackParamList = {
    Login: undefined;
};

export type TabParamList = {
    Home: undefined;
    Visits: undefined;
    Orders: undefined;
    History: undefined;
};

export type VisitFlowParamList = {
    GPSValidation: { salonId: string; salonName: string };
    Camera: { salonId: string; salonName: string; gpsCoords: string; visitId: string; visitStartedAt: number };
    ReviewVisit: {
        salonId: string;
        salonName: string;
        gpsCoords: string;
        visitId: string;
        photos: import('../types').VisitPhoto[];
        visitStartedAt: number;
    };
    VisitDone: {
        visitId: string;
        salonName: string;
        photoCount: number;
        duration: string;
    };
};
