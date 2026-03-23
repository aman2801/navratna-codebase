/**
 * Navratna — Profile & Attendance API Service
 */
import { api } from './api';

export interface UserStats {
  totalVisits: number;
  totalSalons: number;
  syncRate: number;
}

export interface AttendanceRecord {
  id: string;
  attendDate: string;
  status: 'present' | 'absent' | 'late' | 'holiday';
  checkInAt?: string;
  checkOutAt?: string;
  checkInGps?: string;
}

export const profileApi = {
  getProfile: (): Promise<{ data: any }> =>
    api.get('/me/profile'),

  getStats: (): Promise<{ data: UserStats }> =>
    api.get('/me/stats'),

  getTodayAttendance: (): Promise<{ data: { checkedIn: boolean; checkInAt?: string; checkOutAt?: string; gpsCoords?: string } }> =>
    api.get('/attendance/today'),

  checkIn: (gpsCoords: string): Promise<{ data: AttendanceRecord }> =>
    api.post('/attendance/check-in', { gpsCoords }),

  checkOut: (): Promise<{ data: AttendanceRecord }> =>
    api.post('/attendance/check-out'),

  getAttendance: (month: string): Promise<{ data: AttendanceRecord[] }> =>
    api.get('/attendance', { params: { month } }),
};
