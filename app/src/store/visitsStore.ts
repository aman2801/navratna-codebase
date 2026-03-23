/**
 * Navratna — Visits Store (Zustand)
 */
import { create } from 'zustand';
import type { Visit, DailyProgress, CheckInState } from '../types';
import { visitsApi, type CreateVisitPayload } from '../services/visitsApi';

interface PendingSalon {
    salonId: string;
    salonName: string;
    address: string;
    status: string;
    visitId: string | null;
}

interface VisitsStore {
    // Visits
    visits: Visit[];
    activeVisit: Visit | null;

    // Daily progress
    progress: DailyProgress;

    // Pending salons from daily plan
    pendingSalons: PendingSalon[];

    // Check-in
    checkIn: CheckInState;

    // Actions
    setVisits: (visits: Visit[]) => void;
    startVisit: (visit: Visit) => void;
    completeVisit: (visitId: string) => void;
    setProgress: (progress: DailyProgress) => void;
    setCheckIn: (state: Partial<CheckInState>) => void;

    // API actions
    startVisitOnServer: (payload: CreateVisitPayload) => Promise<string>;
    loadDailyPlan: () => Promise<void>;
    loadTodayVisits: () => Promise<void>;
}

export const useVisitsStore = create<VisitsStore>((set) => ({
    visits: [],
    activeVisit: null,

    progress: {
        date: new Date().toISOString().split('T')[0],
        target: 0,
        done: 0,
        left: 0,
    },

    pendingSalons: [],

    checkIn: {
        isCheckedIn: false,
    },

    setVisits: (visits) => set({ visits }),

    startVisit: (visit) => set({ activeVisit: visit }),

    completeVisit: (visitId) =>
        set((state) => ({
            activeVisit: null,
            visits: state.visits.map((v) =>
                v.id === visitId ? { ...v, status: 'completed' as const } : v
            ),
            progress: {
                ...state.progress,
                done: state.progress.done + 1,
                left: Math.max(0, state.progress.left - 1),
            },
        })),

    setProgress: (progress) => set({ progress }),

    setCheckIn: (checkInUpdate) =>
        set((state) => ({
            checkIn: { ...state.checkIn, ...checkInUpdate },
        })),

    startVisitOnServer: async (payload) => {
        const response = await visitsApi.createOrUpdate(payload);
        const visit = response.data;
        set({ activeVisit: visit });
        return visit.id;
    },

    loadDailyPlan: async () => {
        try {
            // Backend returns: { progress: { date, target, done, left }, pendingSalons: [...] }
            const response = await visitsApi.getDailyPlan();
            const { progress, pendingSalons } = response.data;
            set({
                progress: {
                    date: progress.date,
                    target: progress.target,
                    done: progress.done,
                    left: progress.left,
                },
                pendingSalons: pendingSalons ?? [],
            });
        } catch {
            // Ignore — offline or API not yet available
        }
    },

    loadTodayVisits: async () => {
        try {
            const response = await visitsApi.getToday();
            set({ visits: response.data });
        } catch {
            // Ignore — offline
        }
    },
}));
