import { useState, useMemo, useRef, useEffect, useCallback } from "react";
import { handleApiError } from "../utils/errorHandler";
import { attendanceService, type AttendanceStat, type DailyAttendanceRecord, type BulkDailyRecord, type TodaySummary } from "../services/attendanceService";
import { Download, ChevronDown, Clock, UserCheck, UserX, AlertTriangle, Users } from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

/* ==================== TYPES ==================== */

type AttendanceStatus = "Present" | "Absent" | "Late" | "Half Day" | "On Leave";

interface DailyRecord {
  date: string;
  day: string;
  status: AttendanceStatus;
  checkIn: string;
  checkOut: string;
  hours: string;
  hoursNum: number;
}

interface Promoter {
  id: string;
  name: string;
  initials: string;
  color: string;
  region: string;
  records: DailyRecord[];
}

/* ==================== HELPERS ==================== */

const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const AVATAR_COLORS_ATT = ["#e91e63", "#4caf50", "#ff9800", "#9c27b0", "#2196f3", "#00bcd4", "#ff5722", "#607d8b"];

function mapApiRecords(apiRecords: DailyAttendanceRecord[]): DailyRecord[] {
  return apiRecords.map((r) => {
    const dateObj = new Date(r.date + "T00:00:00");
    const day = dayNames[dateObj.getDay()];
    const formattedDate = dateObj.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

    let status: AttendanceStatus = "Absent";
    const s = (r.status ?? "").toLowerCase();
    if (s === "present") status = "Present";
    else if (s === "late") status = "Late";
    else if (s === "half_day" || s === "half day") status = "Half Day";
    else if (s === "on_leave" || s === "on leave") status = "On Leave";

    const checkIn = r.checkIn ?? "—";
    const checkOut = r.checkOut ?? "—";
    let hoursNum = 0;
    if (checkIn !== "—" && checkOut !== "—") {
      // Calculate real hours from check-in/check-out times (HH:MM format)
      const [inH, inM] = checkIn.split(":").map(Number);
      const [outH, outM] = checkOut.split(":").map(Number);
      if (!isNaN(inH) && !isNaN(outH)) {
        hoursNum = Math.max(0, (outH * 60 + outM - (inH * 60 + inM)) / 60);
        hoursNum = parseFloat(hoursNum.toFixed(1));
      }
    }

    return { date: formattedDate, day, status, checkIn, checkOut, hours: hoursNum > 0 ? `${hoursNum}h` : "—", hoursNum };
  });
}

function mapBulkRecords(bulkRecords: BulkDailyRecord[]): DailyRecord[] {
  return bulkRecords.map((r) => {
    const dateObj = new Date(r.date + "T00:00:00");
    const day = dayNames[dateObj.getDay()];
    const formattedDate = dateObj.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

    let status: AttendanceStatus = "Absent";
    const s = (r.status ?? "").toLowerCase();
    if (s === "present") status = "Present";
    else if (s === "late") status = "Late";
    else if (s === "half_day" || s === "half day") status = "Half Day";
    else if (s === "on_leave" || s === "on leave") status = "On Leave";

    const checkIn = r.checkIn ?? "—";
    const checkOut = r.checkOut ?? "—";
    const hoursNum = r.hours ?? 0;

    return { date: formattedDate, day, status, checkIn, checkOut, hours: hoursNum > 0 ? `${hoursNum.toFixed(1)}h` : "—", hoursNum };
  });
}

function mapStatToPromoter(s: AttendanceStat, idx: number, apiRecords?: DailyAttendanceRecord[], bulkRecords?: BulkDailyRecord[]): Promoter {
  const initials = s.repName.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  let records: DailyRecord[];
  if (apiRecords) {
    records = mapApiRecords(apiRecords);
  } else if (bulkRecords) {
    const filtered = bulkRecords.filter((r) => r.employeeId === s.employeeId);
    records = mapBulkRecords(filtered);
  } else {
    records = [];
  }
  return {
    id: s.employeeId,
    name: s.repName,
    initials,
    color: AVATAR_COLORS_ATT[idx % AVATAR_COLORS_ATT.length],
    region: "—",
    records,
  };
}

const statusStyle: Record<AttendanceStatus, { color: string; bg: string }> = {
  Present: { color: "#4caf50", bg: "#e8f5e9" },
  Absent: { color: "#f44336", bg: "#ffebee" },
  Late: { color: "#ff9800", bg: "#fff3e0" },
  "Half Day": { color: "#2196f3", bg: "#e3f2fd" },
  "On Leave": { color: "#9c27b0", bg: "#f3e5f5" },
};

/* ==================== HELPERS ==================== */

function formatMonthLabel(yyyyMM: string): string {
  const [y, m] = yyyyMM.split("-").map(Number);
  const d = new Date(y, m - 1);
  return d.toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

function formatMonthShort(yyyyMM: string): string {
  const [y, m] = yyyyMM.split("-").map(Number);
  const d = new Date(y, m - 1);
  return d.toLocaleDateString("en-US", { month: "short", year: "numeric" }).replace(" ", "");
}

/* ==================== EXPORT HELPER ==================== */

function exportCSV(promoter: Promoter, month: string) {
  const header = "Date,Day,Status,Check In,Check Out,Hours\n";
  const rows = promoter.records
    .map((r) => `${r.date},${r.day},${r.status},${r.checkIn},${r.checkOut},${r.hours}`)
    .join("\n");
  const blob = new Blob([header + rows], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `attendance_${promoter.name.replace(/\s/g, "_")}_${formatMonthShort(month)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function exportAllCSV(allPromoters: Promoter[], month: string) {
  const header = "Promoter,ID,Region,Date,Day,Status,Check In,Check Out,Hours\n";
  const rows = allPromoters
    .flatMap((p) =>
      p.records.map(
        (r) => `${p.name},${p.id},${p.region},${r.date},${r.day},${r.status},${r.checkIn},${r.checkOut},${r.hours}`
      )
    )
    .join("\n");
  const blob = new Blob([header + rows], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `attendance_All_Promoters_${formatMonthShort(month)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

const ALL_KEY = "__ALL__";

export default function AttendancePage() {
  const [selectedId, setSelectedId] = useState(ALL_KEY);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [attendanceStats, setAttendanceStats] = useState<AttendanceStat[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [perDayMap, setPerDayMap] = useState<Record<string, DailyAttendanceRecord[]>>({});
  const [allDailyRecords, setAllDailyRecords] = useState<BulkDailyRecord[]>([]);
  const [todaySummary, setTodaySummary] = useState<TodaySummary | null>(null);
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));

  useEffect(() => {
    setPerDayMap({});
    setAllDailyRecords([]);
    setLoadError(null);
    attendanceService.getMonthly(month)
      .then((r) => {
        setAttendanceStats(r.data.data);
        if (r.data.dailyRecords) setAllDailyRecords(r.data.dailyRecords);
        if (r.data.todaySummary) setTodaySummary(r.data.todaySummary);
      })
      .catch((e) => { handleApiError(e, "Failed to load attendance data"); setLoadError("Failed to load attendance. Click to retry."); });
  }, [month]);

  const fetchPerDay = useCallback((employeeId: string) => {
    if (perDayMap[employeeId]) return; // already fetched
    attendanceService.getMonthly(month, employeeId)
      .then((r) => {
        if (r.data.records) {
          setPerDayMap((prev) => ({ ...prev, [employeeId]: r.data.records! }));
        }
      })
      .catch((e) => handleApiError(e, "Failed to load daily records"));
  }, [month, perDayMap]);

  const promoters = useMemo(
    () => attendanceStats.map((s, i) => mapStatToPromoter(s, i, perDayMap[s.employeeId], allDailyRecords.length > 0 ? allDailyRecords : undefined)),
    [attendanceStats, perDayMap, allDailyRecords]
  );

  const isAll = selectedId === ALL_KEY;
  const selected = isAll ? null : promoters.find((p) => p.id === selectedId) ?? null;

  const allRecords = useMemo(() => promoters.flatMap((p) => p.records), [promoters]);

  const activeRecords = isAll ? allRecords : (selected?.records ?? []);

  const stats = useMemo(() => {
    // When viewing all promoters in current month, show today's snapshot for tiles
    const isCurrentMonth = month === new Date().toISOString().slice(0, 7);
    if (isAll && isCurrentMonth && todaySummary) {
      const totalDays = todaySummary.totalPromoters;
      const attendancePct = totalDays > 0 ? Math.round(((todaySummary.present + todaySummary.late) / totalDays) * 100) : 0;
      return {
        present: todaySummary.present,
        absent: todaySummary.absent,
        late: todaySummary.late,
        leaves: 0,
        avgHrs: todaySummary.avgHours.toFixed(1),
        totalDays: totalDays,
        attendancePct,
      };
    }

    const r = activeRecords;
    const present = r.filter((x) => x.status === "Present").length;
    const late = r.filter((x) => x.status === "Late").length;
    const leaves = r.filter((x) => x.status === "On Leave" || x.status === "Half Day").length;
    const workedDays = r.filter((x) => x.hoursNum > 0);
    const avgHrs = workedDays.length > 0 ? (workedDays.reduce((s, x) => s + x.hoursNum, 0) / workedDays.length).toFixed(1) : "0";

    // Use backend-provided absent count (working days - attendance records) for accuracy
    let absent = 0;
    if (isAll) {
      absent = attendanceStats.reduce((sum, s) => sum + (Number((s as any).absent) || 0), 0);
    } else if (selected) {
      const stat = attendanceStats.find((s) => s.employeeId === selected.id);
      absent = stat ? Number((stat as any).absent) || 0 : 0;
    }

    const totalDays = present + late + absent;
    const attendancePct = totalDays > 0 ? Math.round(((present + late) / totalDays) * 100) : 0;
    return { present, absent, late, leaves, avgHrs, totalDays, attendancePct };
  }, [activeRecords, attendanceStats, isAll, selected, month, todaySummary]);

  const chartData = useMemo(() => {
    if (!isAll && selected) {
      return selected.records.map((r) => ({
        date: r.date.replace(/,\s*\d{4}$/, ""),
        hours: r.hoursNum,
      }));
    }
    // For "All": average hours per date across promoters
    const dateMap: Record<string, { total: number; count: number }> = {};
    for (const p of promoters) {
      for (const r of p.records) {
        const key = r.date.replace(/,\s*\d{4}$/, "");
        if (!dateMap[key]) dateMap[key] = { total: 0, count: 0 };
        dateMap[key].total += r.hoursNum;
        dateMap[key].count += 1;
      }
    }
    return Object.entries(dateMap).map(([date, v]) => ({
      date,
      hours: parseFloat((v.total / v.count).toFixed(1)),
    }));
  }, [isAll, selected]);

  // Table rows for "All" mode include promoter info
  const tableRows = useMemo(() => {
    if (!isAll && selected) {
      return selected.records.map((r) => ({ ...r, promoterName: selected.name, promoterInitials: selected.initials, promoterColor: selected.color, promoterId: selected.id }));
    }
    return promoters.flatMap((p) =>
      p.records.map((r) => ({ ...r, promoterName: p.name, promoterInitials: p.initials, promoterColor: p.color, promoterId: p.id }))
    );
  }, [isAll, selected]);

  // Close dropdown on outside click
  const handleBlur = () => {
    setTimeout(() => {
      if (dropdownRef.current && !dropdownRef.current.contains(document.activeElement)) {
        setDropdownOpen(false);
      }
    }, 150);
  };

  const handleExport = () => {
    if (isAll) {
      exportAllCSV(promoters, month);
    } else {
      exportCSV(selected!, month);
    }
  };

  const tiles = [
    { label: "Present (On Time)", value: stats.present, icon: UserCheck, color: "#4caf50", bg: "#e8f5e9" },
    { label: "Late", value: stats.late, icon: AlertTriangle, color: "#ff9800", bg: "#fff3e0" },
    { label: "Absent", value: stats.absent, icon: UserX, color: "#f44336", bg: "#ffebee" },
    { label: "Avg Hours", value: `${stats.avgHrs}h`, icon: Clock, color: "#2196f3", bg: "#e3f2fd" },
  ];

  const displayLabel = isAll ? "All Promoters" : selected!.name;

  return (
    <div className="flex flex-col gap-5">
      {loadError && (
        <button
          onClick={() => { setLoadError(null); /* triggers useEffect re-run via month dep */ setPerDayMap({}); setAllDailyRecords([]); attendanceService.getMonthly(month).then((r) => { setAttendanceStats(r.data.data); if (r.data.dailyRecords) setAllDailyRecords(r.data.dailyRecords); }).catch((e) => { handleApiError(e, "Failed to load attendance data"); setLoadError("Failed to load attendance. Click to retry."); }); }}
          className="flex items-center justify-center gap-2 py-3 bg-red-50 text-red-600 text-[13px] rounded-[10px] hover:bg-red-100 transition-colors cursor-pointer"
        >
          {loadError}
        </button>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] text-[#212121] tracking-[-0.5px]">Attendance</h1>
          <p className="text-[13px] text-[#9e9e9e] mt-0.5">{formatMonthLabel(month)} · {isAll ? `${promoters.length} promoters` : `${selected!.region}`}</p>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="px-3 py-2 bg-white border border-[#e0e0e0] rounded-[8px] text-[13px] text-[#424242] cursor-pointer"
          />
          <button
            onClick={handleExport}
            className="flex items-center gap-2 px-3.5 py-2 bg-[#e91e63] rounded-[8px] text-[13px] text-white hover:bg-[#d81b60] cursor-pointer transition-colors shadow-[0_2px_8px_rgba(233,30,99,0.2)]"
          >
            <Download className="size-4" />
            {isAll ? "Export All" : "Export CSV"}
          </button>
        </div>
      </div>

      {/* Promoter Selector */}
      <div ref={dropdownRef} className="relative w-full sm:w-[340px]" onBlur={handleBlur}>
        <button
          onClick={() => setDropdownOpen(!dropdownOpen)}
          className="w-full flex items-center gap-3 bg-white border border-[#e0e0e0] rounded-[10px] px-4 py-3 hover:border-[#e91e63] transition-colors cursor-pointer"
        >
          {isAll ? (
            <div className="size-9 rounded-full bg-[#e91e63] flex items-center justify-center shrink-0">
              <Users className="size-[18px] text-white" />
            </div>
          ) : (
            <div
              className="size-9 rounded-full flex items-center justify-center text-white text-[13px] shrink-0"
              style={{ backgroundColor: selected!.color }}
            >
              {selected!.initials}
            </div>
          )}
          <div className="flex flex-col items-start min-w-0 flex-1">
            <span className="text-[14px] text-[#212121] truncate">{displayLabel}</span>
            <span className="text-[11px] text-[#9e9e9e]">{isAll ? `${promoters.length} promoters` : `${selected!.id} · ${selected!.region}`}</span>
          </div>
          <ChevronDown className={`size-4 text-[#9e9e9e] transition-transform ${dropdownOpen ? "rotate-180" : ""}`} />
        </button>

        {dropdownOpen && (
          <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-[#f0f0f0] rounded-[10px] shadow-[0_4px_20px_rgba(0,0,0,0.08)] z-20 max-h-[320px] overflow-y-auto">
            {/* All Promoters option */}
            <button
              onClick={() => { setSelectedId(ALL_KEY); setDropdownOpen(false); }}
              className={`w-full flex items-center gap-3 px-4 py-2.5 hover:bg-[#fafafa] transition-colors cursor-pointer border-b border-[#f5f5f5] ${
                isAll ? "bg-[#fce4ec]" : ""
              }`}
            >
              <div className="size-8 rounded-full bg-[#e91e63] flex items-center justify-center shrink-0">
                <Users className="size-4 text-white" />
              </div>
              <div className="flex flex-col items-start min-w-0">
                <span className="text-[13px] text-[#424242]">All Promoters</span>
                <span className="text-[10px] text-[#bdbdbd]">{promoters.length} promoters · Combined view</span>
              </div>
              {isAll && (
                <span className="ml-auto size-2 rounded-full bg-[#e91e63] shrink-0" />
              )}
            </button>
            {promoters.map((p) => (
              <button
                key={p.id}
                onClick={() => { setSelectedId(p.id); setDropdownOpen(false); fetchPerDay(p.id); }}
                className={`w-full flex items-center gap-3 px-4 py-2.5 hover:bg-[#fafafa] transition-colors cursor-pointer ${
                  p.id === selectedId ? "bg-[#fce4ec]" : ""
                }`}
              >
                <div
                  className="size-8 rounded-full flex items-center justify-center text-white text-[11px] shrink-0"
                  style={{ backgroundColor: p.color }}
                >
                  {p.initials}
                </div>
                <div className="flex flex-col items-start min-w-0">
                  <span className="text-[13px] text-[#424242] truncate">{p.name}</span>
                  <span className="text-[10px] text-[#bdbdbd]">{p.id} · {p.region}</span>
                </div>
                {p.id === selectedId && (
                  <span className="ml-auto size-2 rounded-full bg-[#e91e63] shrink-0" />
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Stat Tiles */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {tiles.map((t) => {
          const Icon = t.icon;
          return (
            <div key={t.label} className="bg-white rounded-[12px] border border-[#f0f0f0] p-4 flex items-center gap-3">
              <div
                className="size-10 rounded-[10px] flex items-center justify-center shrink-0"
                style={{ backgroundColor: t.bg }}
              >
                <Icon className="size-[18px]" style={{ color: t.color }} />
              </div>
              <div>
                <p className="text-[24px] tracking-[-0.8px]" style={{ color: t.color }}>{t.value}</p>
                <p className="text-[12px] text-[#9e9e9e]">{t.label}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Attendance Rate Banner */}
      <div className="bg-white rounded-[12px] border border-[#f0f0f0] p-4 flex flex-col sm:flex-row items-start sm:items-center gap-3">
        <div className="flex-1">
          <p className="text-[13px] text-[#757575]">
            {isAll && month === new Date().toISOString().slice(0, 7) && todaySummary
              ? <>Today's attendance (<span className="text-[#212121]">{todaySummary.date}</span>)</>
              : <>Overall attendance rate for <span className="text-[#212121]">{displayLabel}</span></>
            }
          </p>
          <div className="flex items-center gap-3 mt-2">
            <div className="flex-1 h-2.5 bg-[#f0f0f0] rounded-full overflow-hidden max-w-[300px]">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${stats.attendancePct}%`,
                  backgroundColor: stats.attendancePct >= 80 ? "#4caf50" : stats.attendancePct >= 60 ? "#ff9800" : "#f44336",
                }}
              />
            </div>
            <span
              className="text-[18px] tracking-[-0.5px]"
              style={{ color: stats.attendancePct >= 80 ? "#4caf50" : stats.attendancePct >= 60 ? "#ff9800" : "#f44336" }}
            >
              {stats.attendancePct}%
            </span>
          </div>
        </div>
        <div className="flex items-center gap-4 text-[12px] text-[#9e9e9e]">
          <span>{stats.present + stats.late} days worked</span>
          <span className="text-[#e0e0e0]">|</span>
          <span>{stats.leaves} leaves</span>
        </div>
      </div>

      {/* Daily Hours Chart */}
      <div className="bg-white rounded-[12px] border border-[#f0f0f0] p-5">
        <h3 className="text-[15px] text-[#212121] tracking-[-0.2px] mb-1">Daily Hours {isAll ? "(Avg across team)" : "Worked"}</h3>
        <p className="text-[12px] text-[#9e9e9e] mb-4">{isAll ? "Average hours logged per promoter each day" : "Hours logged each working day this month"}</p>
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={chartData} barCategoryGap="15%">
            <CartesianGrid strokeDasharray="3 3" stroke="#f5f5f5" vertical={false} />
            <XAxis
              dataKey="date"
              tick={{ fontSize: 10, fill: "#9e9e9e" }}
              axisLine={false}
              tickLine={false}
              interval={1}
            />
            <YAxis
              tick={{ fontSize: 10, fill: "#9e9e9e" }}
              axisLine={false}
              tickLine={false}
              domain={[0, 10]}
              ticks={[0, 2, 4, 6, 8, 10]}
            />
            <Tooltip
              contentStyle={{ borderRadius: 8, border: "1px solid #f0f0f0", fontSize: 12 }}
              formatter={(value: number) => [`${value.toFixed(1)}h`, "Hours"]}
            />
            <Bar
              dataKey="hours"
              radius={[4, 4, 0, 0]}
              barSize={18}
              fill="#e91e63"
            />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Attendance Table */}
      <div className="bg-white rounded-[12px] border border-[#f0f0f0] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#f5f5f5] flex items-center justify-between">
          <h3 className="text-[15px] text-[#212121] tracking-[-0.2px]">Attendance Log</h3>
          <span className="text-[12px] text-[#9e9e9e]">{tableRows.length} records</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="text-[12px] text-[#9e9e9e] border-b border-[#f5f5f5] bg-[#fafafa]">
                {isAll && <th className="text-left py-3 px-5">Promoter</th>}
                <th className="text-left py-3 px-5">Date</th>
                <th className="text-left py-3 px-5">Day</th>
                <th className="text-left py-3 px-5">Status</th>
                <th className="text-left py-3 px-5">Check In</th>
                <th className="text-left py-3 px-5">Check Out</th>
                <th className="text-left py-3 px-5">Hours</th>
              </tr>
            </thead>
            <tbody>
              {tableRows.map((r, i) => {
                const sc = statusStyle[r.status];
                return (
                  <tr
                    key={`${r.promoterId}-${i}`}
                    className="border-b border-[#f8f8f8] last:border-0 hover:bg-[#fafafa] transition-colors"
                  >
                    {isAll && (
                      <td className="py-3 px-5">
                        <div className="flex items-center gap-2">
                          <div
                            className="size-6 rounded-full flex items-center justify-center text-white text-[9px] shrink-0"
                            style={{ backgroundColor: r.promoterColor }}
                          >
                            {r.promoterInitials}
                          </div>
                          <span className="text-[13px] text-[#424242] whitespace-nowrap">{r.promoterName}</span>
                        </div>
                      </td>
                    )}
                    <td className="py-3 px-5 text-[13px] text-[#424242]">{r.date}</td>
                    <td className="py-3 px-5 text-[13px] text-[#757575]">{r.day}</td>
                    <td className="py-3 px-5">
                      <span
                        className="inline-flex items-center text-[11px] px-2.5 py-1 rounded-full"
                        style={{ backgroundColor: sc.bg, color: sc.color }}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className={`py-3 px-5 text-[13px] ${r.checkIn === "—" ? "text-[#d0d0d0]" : "text-[#424242]"}`}>
                      {r.checkIn}
                    </td>
                    <td className={`py-3 px-5 text-[13px] ${r.checkOut === "—" ? "text-[#d0d0d0]" : "text-[#424242]"}`}>
                      {r.checkOut}
                    </td>
                    <td className={`py-3 px-5 text-[13px] ${r.hours === "—" ? "text-[#d0d0d0]" : "text-[#424242]"}`}>
                      {r.hours}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}