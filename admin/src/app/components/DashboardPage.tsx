import { useEffect, useState, useCallback } from "react";
import { handleApiError } from "../utils/errorHandler";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { Camera, Navigation, Users, CalendarCheck, RefreshCw, UserCheck, AlertTriangle, UserX } from "lucide-react";
import { useNavigate } from "react-router";
import { dashboardService, type DashboardSummary, type GpsCompliance, type AdminVisit } from "../services/dashboardService";
import { promotersService, type Promoter } from "../services/promotersService";
import { useAuth } from "./AuthContext";
import LocationMap, { type MapMarker } from "./LocationMap";
import { parseCoords } from "../utils/geo";

// TODO: Add visit status pie chart

const getTodayDate = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

export default function DashboardPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const isManager = user?.role === "manager";
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [promoters, setPromoters] = useState<Promoter[]>([]);
  const [gpsCompliance, setGpsCompliance] = useState<GpsCompliance | null>(null);
  const [todayVisitsByRep, setTodayVisitsByRep] = useState<Map<string, number>>(new Map());
  const [todayVisits, setTodayVisits] = useState<AdminVisit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showActiveList, setShowActiveList] = useState(false);

  const fetchData = useCallback(() => {
    const todayDate = getTodayDate();
    setError(null);
    return Promise.all([
      dashboardService.getSummary().then((r) => setSummary(r.data)).catch((e) => handleApiError(e, "Failed to load dashboard summary")),
      promotersService.getAll().then((r) => setPromoters(r.data)).catch((e) => handleApiError(e, "Failed to load promoters")),
      dashboardService.getGpsCompliance(7).then((r) => setGpsCompliance(r.data)).catch((e) => handleApiError(e, "Failed to load GPS compliance")),
      dashboardService.getVisits({ date: todayDate, limit: 200 }).then((r) => {
        setTodayVisits(r.data);
        const counts = new Map<string, number>();
        for (const v of r.data) {
          counts.set(v.employeeId, (counts.get(v.employeeId) ?? 0) + 1);
        }
        setTodayVisitsByRep(counts);
      }).catch((e) => handleApiError(e, "Failed to load visits")),
    ]).catch(() => setError("Failed to load dashboard data. Click to retry."));
  }, []);

  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    fetchData().finally(() => setLoading(false));
  }, [fetchData]);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    fetchData().finally(() => setRefreshing(false));
  }, [fetchData]);

  const today = new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });

  const statCards = [
    {
      label: "Total Visits Today",
      value: loading ? "…" : String(summary?.totalVisitsToday ?? 0),
      icon: CalendarCheck,
      iconBg: "#fce4ec",
      iconColor: "#e91e63",
    },
    {
      label: "Active Promoters",
      value: loading ? "…" : String(summary?.activePromoters ?? 0),
      icon: Users,
      iconBg: "#fff3e0",
      iconColor: "#ff9800",
    },
    {
      label: "Photos Today",
      value: loading ? "…" : String(summary?.photosToday ?? 0),
      icon: Camera,
      iconBg: "#e8f5e9",
      iconColor: "#4caf50",
    },
    {
      label: "Avg GPS Accuracy",
      value: loading ? "…" : summary?.avgGpsAccuracy != null ? `${summary.avgGpsAccuracy} m` : "—",
      icon: Navigation,
      iconBg: "#f3e5f5",
      iconColor: "#9c27b0",
    },
  ];

  const weeklyVisitsData = summary?.weeklyTrend ?? [];

  // Top 5 promoters sorted by today's visit count
  const topPromoters = promoters
    .map((p) => ({
      name: p.name,
      initials: p.initials,
      territory: p.territory ?? "—",
      dailyTarget: p.dailyTarget,
      visitsToday: todayVisitsByRep.get(p.employeeId) ?? 0,
    }))
    .sort((a, b) => b.visitsToday - a.visitsToday)
    .slice(0, 5)
    .map((p, i) => ({ ...p, rank: i + 1 }));

  return (
    <div className="flex flex-col gap-5">
      {/* Error retry banner */}
      {error && (
        <button
          onClick={() => { setLoading(true); fetchData().finally(() => setLoading(false)); }}
          className="flex items-center justify-center gap-2 py-3 bg-red-50 text-red-600 text-[13px] rounded-[10px] hover:bg-red-100 transition-colors cursor-pointer"
        >
          {error}
        </button>
      )}

      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-[22px] text-[#212121] tracking-[-0.5px]">
            {isManager ? "My Team Dashboard" : "Dashboard"}
          </h1>
          <p className="text-[13px] text-[#9e9e9e] mt-0.5">
            Welcome back! Here's your overview for {today}.
          </p>
        </div>
        <button
          onClick={handleRefresh}
          disabled={refreshing}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-[#f5f5f5] rounded-full hover:bg-[#e0e0e0] transition-colors cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`size-3.5 text-[#757575] ${refreshing ? 'animate-spin' : ''}`} />
          <span className="text-[11px] text-[#757575]">{refreshing ? 'Refreshing...' : 'Refresh'}</span>
        </button>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((card) => {
          const isActive = card.label === "Active Promoters";
          return (
          <div
            key={card.label}
            className={`bg-white rounded-[12px] border border-[#f0f0f0] p-4 flex flex-col gap-3 ${isActive ? 'cursor-pointer hover:border-[#ff9800] transition-colors' : ''}`}
            onClick={isActive ? () => setShowActiveList(!showActiveList) : undefined}
          >
            <div className="flex items-center justify-between">
              <div
                className="size-9 rounded-[8px] flex items-center justify-center"
                style={{ backgroundColor: card.iconBg }}
              >
                <card.icon className="size-[18px]" style={{ color: card.iconColor }} />
              </div>
              {isActive && <span className="text-[10px] text-[#9e9e9e]">Click to view</span>}
            </div>
            <div>
              <p className="text-[26px] text-[#212121] tracking-[-1px]">{card.value}</p>
              <p className="text-[12px] text-[#9e9e9e] mt-0.5">{card.label}</p>
            </div>
          </div>
          );
        })}
      </div>

      {/* Active Promoters Drill-Down */}
      {showActiveList && summary?.activePromotersList && (
        <div className="bg-white rounded-[12px] border border-[#f0f0f0] p-4">
          <h3 className="text-[14px] font-medium text-[#212121] mb-3">Active Promoters Today</h3>
          {summary.activePromotersList.length === 0 ? (
            <p className="text-[13px] text-[#9e9e9e]">No promoters have checked in today.</p>
          ) : (
            <div className="divide-y divide-[#f5f5f5]">
              {summary.activePromotersList.map((p) => (
                <div key={p.id} className="flex items-center justify-between py-2">
                  <div>
                    <span className="text-[13px] text-[#212121] font-medium">{p.name}</span>
                    <span className="text-[11px] text-[#9e9e9e] ml-2">{p.employeeId}</span>
                  </div>
                  <span className="text-[12px] text-[#4caf50]">Checked in at {p.checkInTime}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Today's Attendance Breakdown */}
      {summary?.attendance && (
        <div className="grid grid-cols-3 gap-4">
          {[
            { label: "Present (On Time)", value: summary.attendance.present, icon: UserCheck, color: "#4caf50", bg: "#e8f5e9" },
            { label: "Late", value: summary.attendance.late, icon: AlertTriangle, color: "#ff9800", bg: "#fff3e0" },
            { label: "Absent", value: summary.attendance.absent, icon: UserX, color: "#f44336", bg: "#ffebee" },
          ].map((card) => (
            <div key={card.label} className="bg-white rounded-[12px] border border-[#f0f0f0] p-4 flex items-center gap-3">
              <div className="size-10 rounded-[8px] flex items-center justify-center" style={{ backgroundColor: card.bg }}>
                <card.icon className="size-5" style={{ color: card.color }} />
              </div>
              <div>
                <p className="text-[22px] tracking-[-0.5px]" style={{ color: card.color }}>{card.value}</p>
                <p className="text-[11px] text-[#9e9e9e]">{card.label}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Weekly Visits Chart */}
      {weeklyVisitsData.length > 0 && (
        <div className="bg-white rounded-[12px] border border-[#f0f0f0] p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-[15px] text-[#212121] tracking-[-0.2px]">Weekly Visits</h3>
              <p className="text-[12px] text-[#9e9e9e]">Daily completed visits this week</p>
            </div>
            <button onClick={() => navigate("/visits")} className="text-[12px] text-[#e91e63] hover:underline cursor-pointer flex items-center gap-1">
              View Report <span className="text-[10px]">↗</span>
            </button>
          </div>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={weeklyVisitsData} barGap={3}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f5f5f5" vertical={false} />
              <XAxis dataKey="day" tick={{ fontSize: 11, fill: "#9e9e9e" }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: "#9e9e9e" }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ borderRadius: 8, border: "1px solid #f0f0f0", fontSize: 12 }} />
              <Bar dataKey="count" fill="#e91e63" radius={[3, 3, 0, 0]} barSize={20} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Today's Visit Locations Map */}
      {(() => {
        const visitMapMarkers: MapMarker[] = todayVisits
          .map(v => {
            const coords = parseCoords(v.gpsCoords);
            if (!coords) return null;
            let color: MapMarker['color'] = 'grey';
            if (v.fraudScore > 0) color = 'red';
            else if (v.status === 'completed' || v.status === 'synced') color = 'green';
            else if (v.status === 'in_progress') color = 'orange';
            return {
              position: coords,
              color,
              title: v.salonName,
              infoContent: `<strong>${v.salonName}</strong><br/>${v.promoterName}<br/>Status: ${v.status}${v.fraudScore > 0 ? '<br/><span style="color:#ef4444">⚠ Fraud flagged</span>' : ''}`,
            } satisfies MapMarker;
          })
          .filter((m): m is MapMarker => m !== null);

        return (
          <div className="bg-white rounded-[12px] border border-[#f0f0f0] p-5">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-[15px] text-[#212121] tracking-[-0.2px]">Today's Visit Locations</h3>
                <p className="text-[12px] text-[#9e9e9e]">
                  {visitMapMarkers.length} of {todayVisits.length} visits with GPS data
                </p>
              </div>
              <div className="flex items-center gap-3 text-[11px] text-[#757575]">
                <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-[#4caf50] inline-block" /> Completed</span>
                <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-[#ff9800] inline-block" /> In Progress</span>
                <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-[#ef4444] inline-block" /> Fraud</span>
              </div>
            </div>
            <LocationMap markers={visitMapMarkers} height={320} />
          </div>
        );
      })()}

      {/* GPS Compliance Widget */}
      {gpsCompliance && (
        <div className="bg-white rounded-[12px] border border-[#f0f0f0] p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-[15px] text-[#212121] tracking-[-0.2px]">GPS Compliance</h3>
              <p className="text-[12px] text-[#9e9e9e]">{gpsCompliance.period}</p>
            </div>
            <Navigation className="size-4 text-[#9c27b0]" />
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { label: "Geo-tagged Photos", value: `${gpsCompliance.photos.geoTaggedPct}%`, sub: `${gpsCompliance.photos.geoTagged} / ${gpsCompliance.photos.total}`, ok: gpsCompliance.photos.geoTaggedPct >= 80 },
              { label: "GPS Accurate (≤30m)", value: `${gpsCompliance.photos.accuratePct}%`, sub: `${gpsCompliance.photos.accurate} accurate`, ok: gpsCompliance.photos.accuratePct >= 70 },
              { label: "Visits with GPS", value: `${gpsCompliance.visits.withGpsPct}%`, sub: `${gpsCompliance.visits.withGps} / ${gpsCompliance.visits.total}`, ok: gpsCompliance.visits.withGpsPct >= 80 },
              { label: "Flagged Visits", value: `${gpsCompliance.visits.flaggedPct}%`, sub: `${gpsCompliance.visits.flagged} flagged`, ok: gpsCompliance.visits.flaggedPct < 10 },
            ].map((m) => (
              <div key={m.label} className={`rounded-[10px] p-3.5 ${m.ok ? "bg-[#f1f8e9]" : "bg-[#fff3e0]"}`}>
                <p className={`text-[22px] tracking-[-0.5px] ${m.ok ? "text-[#4caf50]" : "text-[#e65100]"}`}>{m.value}</p>
                <p className="text-[11px] text-[#424242] mt-0.5">{m.label}</p>
                <p className="text-[10px] text-[#9e9e9e] mt-0.5">{m.sub}</p>
              </div>
            ))}
          </div>
          {gpsCompliance.photos.avgAccuracyM != null && (
            <p className="text-[11px] text-[#9e9e9e] mt-3">
              Average GPS accuracy: {gpsCompliance.photos.avgAccuracyM} m
            </p>
          )}
        </div>
      )}

      {/* Top Promoters */}
      <div className="bg-white rounded-[12px] border border-[#f0f0f0] p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-[15px] text-[#212121] tracking-[-0.2px]">Promoters</h3>
          <button onClick={() => navigate("/promoters")} className="text-[12px] text-[#e91e63] hover:underline cursor-pointer flex items-center gap-1">
            View All <span className="text-[10px]">↗</span>
          </button>
        </div>
        {loading ? (
          <p className="text-[13px] text-[#9e9e9e]">Loading…</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="text-[12px] text-[#9e9e9e] border-b border-[#f5f5f5]">
                  <th className="text-left py-2.5 px-3 w-[60px]">#</th>
                  <th className="text-left py-2.5 px-3">Name</th>
                  <th className="text-left py-2.5 px-3">Territory</th>
                  <th className="text-left py-2.5 px-3 w-[100px]">Today</th>
                  <th className="text-left py-2.5 px-3 w-[100px]">Target</th>
                </tr>
              </thead>
              <tbody>
                {topPromoters.map((p) => (
                  <tr key={p.rank} className="border-b border-[#f8f8f8] last:border-0">
                    <td className="py-3 px-3">
                      <span className="inline-flex items-center justify-center size-6 rounded-full text-[11px] bg-[#f5f5f5] text-[#9e9e9e]">
                        {p.rank}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2.5">
                        <div className="size-7 rounded-full flex items-center justify-center text-white text-[10px] bg-[#e91e63]">
                          {p.initials}
                        </div>
                        <span className="text-[13px] text-[#424242]">{p.name}</span>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-[13px] text-[#757575]">{p.territory}</td>
                    <td className="py-3 px-3 text-[13px] text-[#e91e63] text-center">{p.visitsToday}</td>
                    <td className="py-3 px-3 text-[13px] text-[#424242] text-center">{p.dailyTarget}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
