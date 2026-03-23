/**
 * Navratna Admin — Dashboard Service
 */
import { api } from './api';

export interface ActivePromoterInfo {
  id: string;
  name: string;
  employeeId: string;
  checkInTime: string;
}

export interface DashboardSummary {
  today: string;
  totalVisitsToday: number;
  activePromoters: number;
  activePromotersList: ActivePromoterInfo[];
  photosToday: number;
  avgGpsAccuracy: number | null;
  weeklyTrend: { day: string; count: number }[];
  attendance?: { present: number; late: number; absent: number; total: number };
}

export interface AdminVisit {
  id: string;
  salonId?: string;
  status: string;
  date: string;
  startTime: string | null;
  endTime: string | null;
  durationMin: number | null;
  gpsCoords: string | null;
  gpsAccuracy: number | null;
  notes: string | null;
  salonName: string;
  address: string;
  promoterName: string;
  employeeId: string;
  photoCount: number;
  fraudScore: number;
  validationFlags: string[] | null;
}

export interface AdminVisitPhoto {
  id: string;
  uri: string | null;
  type: string;
  gpsCoords: string | null;
  geoTagged: boolean;
  takenAt: string;
  gpsAccuracy: number | null;
  isDuplicate: boolean;
  duplicateOf: string | null;
  validationFlags: string[] | null;
  cameraMake: string | null;
  cameraModel: string | null;
  exifDatetime: string | null;
}

export interface AdminVisitDetail extends Omit<AdminVisit, 'photoCount'> {
  salonId: string;
  syncedAt: string | null;
  photos: AdminVisitPhoto[];
}

export interface GpsCompliance {
  period: string;
  photos: {
    total: number;
    geoTagged: number;
    geoTaggedPct: number;
    accurate: number;
    accuratePct: number;
    avgAccuracyM: number | null;
  };
  visits: {
    total: number;
    withGps: number;
    withGpsPct: number;
    flagged: number;
    flaggedPct: number;
  };
}

export const dashboardService = {
  getSummary: (): Promise<{ data: DashboardSummary }> =>
    api.get('/admin/dashboard/summary'),

  getVisits: (params?: {
    date?: string;
    from?: string;
    to?: string;
    status?: string;
    promoterId?: string;
    flagged?: boolean;
    limit?: number;
    offset?: number;
  }): Promise<{ data: AdminVisit[] }> =>
    api.get('/admin/dashboard/visits', { params }),

  getVisitDetail: (id: string): Promise<{ data: AdminVisitDetail }> =>
    api.get(`/admin/dashboard/visits/${id}`),

  getGpsCompliance: (days = 7): Promise<{ data: GpsCompliance }> =>
    api.get('/admin/reports/gps-compliance', { params: { days } }),
};
