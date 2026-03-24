/**
 * Navratna Admin — Attendance Service
 */
import { api } from './api';

export interface AttendanceStat {
  repName: string;
  employeeId: string;
  present: number;
  late: number;
  absent: number;
}

export interface DailyAttendanceRecord {
  date: string;    // YYYY-MM-DD
  status: string;  // present | late | absent
  checkIn: string | null;
  checkOut: string | null;
}

export interface BulkDailyRecord {
  userName: string;
  employeeId: string;
  date: string;
  status: string;
  checkIn: string | null;
  checkOut: string | null;
  hours: number | null;
}

export interface TodaySummary {
  date: string;
  totalPromoters: number;
  present: number;
  late: number;
  absent: number;
  avgHours: number;
}

export const attendanceService = {
  getMonthly: async (month?: string, employeeId?: string): Promise<{ data: { month: string; data: AttendanceStat[]; records?: DailyAttendanceRecord[]; dailyRecords?: BulkDailyRecord[]; todaySummary?: TodaySummary } }> => {
    const res = await api.get('/admin/reports/attendance', { params: { ...(month ? { month } : {}), ...(employeeId ? { employeeId } : {}) } });
    // Normalize snake_case from backend to camelCase
    const data = res.data as any;
    if (Array.isArray(data.data)) {
      data.data = data.data.map((r: any) => ({
        repName:    r.repName    ?? r.rep_name    ?? '',
        employeeId: r.employeeId ?? r.employee_id ?? '',
        present:    Number(r.present ?? 0),
        late:       Number(r.late    ?? 0),
        absent:     Number(r.absent  ?? 0),
      }));
    }
    return res;
  },
};
