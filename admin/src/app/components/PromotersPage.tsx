import React, { useState, useRef, useEffect, useMemo, useCallback } from "react";
import { toast } from "sonner";
import { handleApiError } from "../utils/errorHandler";
import { promotersService, type Promoter as ApiPromoter, type PromoterStats, type BulkPromoterStats } from "../services/promotersService";
import { dashboardService } from "../services/dashboardService";
import { useAuth } from "./AuthContext";
import {
  Search,
  Download,
  Plus,
  ChevronDown,
  MapPin,
  MoreHorizontal,
  User,
  Pencil,
  FileText,
  XCircle,
  X,
  Calendar,
  Clock,
  Users,
  Target,
  CheckCircle,
  Zap,
  ClipboardList,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  ResponsiveContainer,
} from "recharts";

type PromoterStatus = "On Track" | "At Risk" | "Behind";

interface Promoter {
  id: string;
  name: string;
  initials: string;
  color: string;
  status: PromoterStatus;
  lastActive: string;
  phone: string;
  email: string;
  region: string;
  todayVisits: number;
  todayTarget: number;
  mtdVisits: number;
  mtdTarget: number;
  completion: number;
  joined: string;
  salons: number;
  avgDuration: string;
  incompleteThisMonth: number;
}

const AVATAR_COLORS = ["#e91e63", "#4caf50", "#ff9800", "#9c27b0", "#2196f3", "#00bcd4", "#ff5722", "#607d8b"];

function deriveStatus(p: ApiPromoter, stats?: BulkPromoterStats): PromoterStatus {
  if (!p.isActive) return "Behind";
  const completion = stats?.completionRate ?? 0;
  if (completion >= 70) return "On Track";
  if (completion >= 40) return "At Risk";
  return "Behind";
}

function formatDateShort(d: string | null): string {
  if (!d) return "—";
  const date = new Date(d + "T00:00:00");
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function mapApiPromoter(p: ApiPromoter, idx: number, todayVisits = 0, stats?: BulkPromoterStats): Promoter {
  const color = AVATAR_COLORS[idx % AVATAR_COLORS.length];
  const initials = p.initials || p.name.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  return {
    id: p.employeeId || p.id,
    name: p.name,
    initials,
    color,
    status: deriveStatus(p, stats),
    lastActive: formatDateShort(stats?.lastActiveDate ?? null),
    phone: p.phone || "—",
    email: p.email || "—",
    region: p.territory || "—",
    todayVisits,
    todayTarget: p.dailyTarget || 5,
    mtdVisits: stats?.mtdVisits ?? 0,
    mtdTarget: stats?.mtdTarget ?? (p.dailyTarget || 5) * new Date().getDate(),
    completion: stats?.completionRate ?? 0,
    joined: formatDateShort(stats?.joinDate ?? null),
    salons: stats?.totalSalons ?? 0,
    avgDuration: stats?.avgDurationMin ? `${stats.avgDurationMin} min` : "—",
    incompleteThisMonth: (p as any).incompleteThisMonth ?? 0,
  };
}

const statusConfig: Record<PromoterStatus, { color: string; bg: string; icon: React.ComponentType<{ className?: string }> }> = {
  "On Track": { color: "#4caf50", bg: "#e8f5e9", icon: TrendingUp },
  "At Risk": { color: "#ff9800", bg: "#fff3e0", icon: AlertTriangle },
  Behind: { color: "#f44336", bg: "#ffebee", icon: TrendingDown },
};

const filterTabs = ["All", "Active", "Inactive", "Behind Target"] as const;


/* ==================== CONTEXT MENU ==================== */
function ContextMenu({
  anchorEl,
  onClose,
  onViewProfile,
  onEdit,
  onDeactivate,
  onResetDevice,
}: {
  anchorEl: { top: number; left: number } | null;
  onClose: () => void;
  onViewProfile: () => void;
  onEdit: () => void;
  onDeactivate: () => void;
  onResetDevice: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [onClose]);

  if (!anchorEl) return null;

  const items = [
    { label: "View Profile", icon: <User className="size-4" />, color: "#424242", action: onViewProfile },
    { label: "Edit Details", icon: <Pencil className="size-4" />, color: "#424242", action: onEdit },
    { label: "Reset Device", icon: <FileText className="size-4" />, color: "#ff9800", action: onResetDevice },
    { label: "Deactivate", icon: <XCircle className="size-4" />, color: "#e91e63", action: onDeactivate },
  ];

  return (
    <div
      ref={ref}
      className="fixed z-[60] bg-white rounded-[10px] border border-[#f0f0f0] shadow-[0_4px_20px_rgba(0,0,0,0.1)] py-1.5 w-[180px]"
      style={{ top: anchorEl.top, left: anchorEl.left }}
    >
      {items.map((item, i) => (
        <button
          key={item.label}
          onClick={item.action}
          className={`flex items-center gap-2.5 w-full px-4 py-2 text-[13px] hover:bg-[#fafafa] cursor-pointer transition-colors ${
            i === items.length - 1 ? "border-t border-[#f5f5f5] mt-1 pt-2" : ""
          }`}
          style={{ color: item.color }}
        >
          {item.icon}
          {item.label}
        </button>
      ))}
    </div>
  );
}

/* ==================== ADD PROMOTER MODAL ==================== */
function AddPromoterModal({ onClose, onSuccess }: { onClose: () => void; onSuccess: () => void }) {
  const [form, setForm] = useState({ name: "", phone: "", email: "", region: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [onClose]);

  const handleSubmit = async () => {
    if (!form.name.trim()) { setError("Full Name is required."); return; }
    setSaving(true);
    setError("");
    try {
      await promotersService.create({
        name: form.name.trim(),
        phone: form.phone || undefined,
        email: form.email || undefined,
        territory: form.region || undefined,
        role: "sales_rep",
      });
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err?.response?.data?.error || "Failed to add promoter. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 z-[70] flex items-center justify-center p-4">
      <div className="bg-white rounded-[14px] w-[480px] max-w-full shadow-[0_8px_40px_rgba(0,0,0,0.12)]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-5 pb-4">
          <div className="flex items-center gap-3">
            <div className="size-9 rounded-[8px] bg-[#fce4ec] flex items-center justify-center">
              <Users className="size-[18px] text-[#e91e63]" />
            </div>
            <h3 className="text-[16px] text-[#212121] tracking-[-0.3px]">Add Promoter</h3>
          </div>
          <button
            onClick={onClose}
            className="text-[#bdbdbd] hover:text-[#616161] cursor-pointer"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Form */}
        <div className="px-6 pb-2 space-y-4">
          {error && (
            <div className="text-[13px] text-[#e91e63] bg-[#fce4ec] rounded-[8px] px-3.5 py-2.5">{error}</div>
          )}
          <div>
            <label className="text-[13px] text-[#424242] mb-1.5 block">
              Full Name <span className="text-[#e91e63]">*</span>
            </label>
            <input
              type="text"
              placeholder="e.g. Rajesh Kumar"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full border border-[#e0e0e0] rounded-[8px] px-3.5 py-2.5 text-[14px] text-[#212121] placeholder:text-[#bdbdbd] outline-none focus:border-[#e91e63] transition-colors"
            />
          </div>
          <div>
            <label className="text-[13px] text-[#424242] mb-1.5 block">Phone Number</label>
            <input
              type="text"
              placeholder="+91 XXXXX XXXXX"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full border border-[#e0e0e0] rounded-[8px] px-3.5 py-2.5 text-[14px] text-[#212121] placeholder:text-[#bdbdbd] outline-none focus:border-[#e91e63] transition-colors"
            />
          </div>
          <div>
            <label className="text-[13px] text-[#424242] mb-1.5 block">Email Address</label>
            <input
              type="email"
              placeholder="name@navratna.com"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full border border-[#e0e0e0] rounded-[8px] px-3.5 py-2.5 text-[14px] text-[#212121] placeholder:text-[#bdbdbd] outline-none focus:border-[#e91e63] transition-colors"
            />
          </div>
          <div>
            <label className="text-[13px] text-[#424242] mb-1.5 block">Region</label>
            <input
              type="text"
              placeholder=""
              value={form.region}
              onChange={(e) => setForm({ ...form, region: e.target.value })}
              className="w-full border border-[#e0e0e0] rounded-[8px] px-3.5 py-2.5 text-[14px] text-[#212121] placeholder:text-[#bdbdbd] outline-none focus:border-[#e91e63] transition-colors"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 px-6 py-5">
          <button
            onClick={onClose}
            disabled={saving}
            className="px-5 py-2.5 bg-white border border-[#e0e0e0] rounded-[8px] text-[13px] text-[#616161] hover:bg-[#fafafa] cursor-pointer transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            disabled={saving}
            className="flex items-center gap-2 px-5 py-2.5 bg-[#e91e63] rounded-[8px] text-[13px] text-white hover:bg-[#d81b60] cursor-pointer transition-colors shadow-[0_2px_8px_rgba(233,30,99,0.2)] disabled:opacity-60"
          >
            <Plus className="size-4" />
            {saving ? "Adding…" : "Add Promoter"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ==================== EDIT PROMOTER MODAL ==================== */
function EditPromoterModal({
  promoter,
  rawId,
  onClose,
  onSuccess,
}: {
  promoter: Promoter;
  rawId: string;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [form, setForm] = useState({ name: promoter.name, phone: promoter.phone === "—" ? "" : promoter.phone, email: promoter.email === "—" ? "" : promoter.email, region: promoter.region === "—" ? "" : promoter.region });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [onClose]);

  const handleSubmit = async () => {
    if (!form.name.trim()) { setError("Full Name is required."); return; }
    setSaving(true);
    setError("");
    try {
      await promotersService.update(rawId, {
        name: form.name.trim(),
        phone: form.phone || undefined,
        email: form.email || undefined,
        territory: form.region || undefined,
      });
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err?.response?.data?.error || "Failed to update promoter.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 z-[70] flex items-center justify-center p-4">
      <div className="bg-white rounded-[14px] w-[480px] max-w-full shadow-[0_8px_40px_rgba(0,0,0,0.12)]">
        <div className="flex items-center justify-between px-6 pt-5 pb-4">
          <div className="flex items-center gap-3">
            <div className="size-9 rounded-[8px] bg-[#fce4ec] flex items-center justify-center">
              <Pencil className="size-[18px] text-[#e91e63]" />
            </div>
            <h3 className="text-[16px] text-[#212121] tracking-[-0.3px]">Edit Promoter</h3>
          </div>
          <button onClick={onClose} className="text-[#bdbdbd] hover:text-[#616161] cursor-pointer">
            <X className="size-5" />
          </button>
        </div>
        <div className="px-6 pb-2 space-y-4">
          {error && <div className="text-[13px] text-[#e91e63] bg-[#fce4ec] rounded-[8px] px-3.5 py-2.5">{error}</div>}
          {[
            { key: "name" as const, label: "Full Name", placeholder: "e.g. Rajesh Kumar", required: true },
            { key: "phone" as const, label: "Phone Number", placeholder: "+91 XXXXX XXXXX" },
            { key: "email" as const, label: "Email Address", placeholder: "name@navratna.com" },
            { key: "region" as const, label: "Region / Territory", placeholder: "e.g. Delhi NCR" },
          ].map((f) => (
            <div key={f.key}>
              <label className="text-[13px] text-[#424242] mb-1.5 block">
                {f.label} {f.required && <span className="text-[#e91e63]">*</span>}
              </label>
              <input
                type="text"
                placeholder={f.placeholder}
                value={form[f.key]}
                onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                className="w-full border border-[#e0e0e0] rounded-[8px] px-3.5 py-2.5 text-[14px] text-[#212121] placeholder:text-[#bdbdbd] outline-none focus:border-[#e91e63] transition-colors"
              />
            </div>
          ))}
        </div>
        <div className="flex items-center justify-end gap-3 px-6 py-5">
          <button onClick={onClose} disabled={saving} className="px-5 py-2.5 bg-white border border-[#e0e0e0] rounded-[8px] text-[13px] text-[#616161] hover:bg-[#fafafa] cursor-pointer transition-colors disabled:opacity-50">
            Cancel
          </button>
          <button onClick={handleSubmit} disabled={saving} className="flex items-center gap-2 px-5 py-2.5 bg-[#e91e63] rounded-[8px] text-[13px] text-white hover:bg-[#d81b60] cursor-pointer transition-colors shadow-[0_2px_8px_rgba(233,30,99,0.2)] disabled:opacity-60">
            <CheckCircle className="size-4" />
            {saving ? "Saving…" : "Save Changes"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ==================== PROFILE DRAWER ==================== */
function ProfileDrawer({
  promoter,
  rawId,
  onClose,
  onEdit,
}: {
  promoter: Promoter;
  rawId: string;
  onClose: () => void;
  onEdit: () => void;
}) {
  const sc = statusConfig[promoter.status];
  const [stats, setStats] = useState<PromoterStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState(false);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [onClose]);

  useEffect(() => {
    setStatsLoading(true);
    setStatsError(false);
    promotersService.getStats(rawId)
      .then((r) => setStats(r.data))
      .catch((e) => { setStatsError(true); handleApiError(e, "Failed to load promoter stats"); })
      .finally(() => setStatsLoading(false));
  }, [rawId]);

  const completionPct = stats ? stats.completionRate : 0;
  const joinedLabel = stats?.joinDate
    ? new Date(stats.joinDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
    : promoter.joined;

  return (
    <div className="fixed inset-0 z-[60] flex justify-end">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} />
      <div className="relative bg-white w-[380px] max-w-full h-full shadow-[-4px_0_24px_rgba(0,0,0,0.08)] overflow-y-auto">
        {/* Close */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-[#bdbdbd] hover:text-[#616161] cursor-pointer z-10"
        >
          <X className="size-5" />
        </button>

        {/* Header */}
        <div className="p-5 pb-4">
          <div className="flex items-center gap-3">
            <div
              className="size-12 rounded-full flex items-center justify-center text-white text-[16px] shrink-0"
              style={{ backgroundColor: promoter.color }}
            >
              {promoter.initials}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[16px] text-[#212121]">{promoter.name}</span>
                <span
                  className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-full"
                  style={{ backgroundColor: sc.bg, color: sc.color }}
                >
                  <sc.icon className="size-[10px]" /> {promoter.status}
                </span>
              </div>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="text-[12px] text-[#e91e63]">{promoter.id}</span>
                {stats?.lastActiveDate && (
                  <span className="text-[11px] text-[#9e9e9e]">
                    Last active {new Date(stats.lastActiveDate).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Contact Info */}
        <div className="px-5 pb-4 space-y-3">
          {[
            { icon: <User className="size-4 text-[#4caf50]" />, bg: "#e8f5e9", label: "Phone", value: promoter.phone },
            { icon: <User className="size-4 text-[#e91e63]" />, bg: "#fce4ec", label: "Email", value: promoter.email },
            { icon: <MapPin className="size-4 text-[#ff9800]" />, bg: "#fff3e0", label: "Region", value: promoter.region },
            { icon: <Calendar className="size-4 text-[#2196f3]" />, bg: "#e3f2fd", label: "Joined", value: joinedLabel },
          ].map((item) => (
            <div key={item.label} className="flex items-center gap-3">
              <div className="size-8 rounded-[8px] flex items-center justify-center shrink-0" style={{ backgroundColor: item.bg }}>
                {item.icon}
              </div>
              <div>
                <p className="text-[10px] text-[#9e9e9e]">{item.label}</p>
                <p className="text-[13px] text-[#424242]">{item.value}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Divider */}
        <div className="border-t border-[#f0f0f0] mx-5" />

        {statsLoading ? (
          <div className="flex items-center justify-center py-12">
            <div className="size-6 border-2 border-[#e91e63] border-t-transparent rounded-full animate-spin" />
          </div>
        ) : statsError ? (
          <div className="px-5 py-8 text-center">
            <AlertTriangle className="size-8 text-[#ff9800] mx-auto mb-2" />
            <p className="text-[13px] text-[#757575]">Unable to load stats</p>
          </div>
        ) : stats ? (
          <>
            {/* Performance */}
            <div className="px-5 py-4">
              <h4 className="text-[14px] text-[#212121] tracking-[-0.2px] mb-3">Performance</h4>
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  { icon: <Target className="size-4 text-[#e91e63]" />, bg: "#fce4ec", value: `${stats.mtdVisits}/${stats.mtdTarget}`, label: "MTD Visits" },
                  { icon: <CheckCircle className="size-4 text-[#2196f3]" />, bg: "#e3f2fd", value: `${promoter.todayVisits}/${promoter.todayTarget}`, label: "Today" },
                  { icon: <CheckCircle className="size-4 text-[#4caf50]" />, bg: "#e8f5e9", value: `${stats.completionRate}%`, label: "Completion" },
                  { icon: <Clock className="size-4 text-[#ff9800]" />, bg: "#fff3e0", value: stats.avgDurationMin ? `${stats.avgDurationMin} min` : "—", label: "Avg Duration" },
                ].map((item) => (
                  <div key={item.label} className="bg-[#fafafa] rounded-[10px] p-3 flex items-center gap-2.5">
                    <div className="size-7 rounded-[6px] flex items-center justify-center shrink-0" style={{ backgroundColor: item.bg }}>
                      {item.icon}
                    </div>
                    <div>
                      <p className="text-[14px] text-[#212121] tracking-[-0.3px]">{item.value}</p>
                      <p className="text-[10px] text-[#9e9e9e]">{item.label}</p>
                    </div>
                  </div>
                ))}
                <div className="bg-[#fafafa] rounded-[10px] p-3 flex items-center gap-2.5">
                  <div className="size-7 rounded-[6px] flex items-center justify-center shrink-0 bg-[#fce4ec]">
                    <Users className="size-4 text-[#e91e63]" />
                  </div>
                  <div>
                    <p className="text-[14px] text-[#212121] tracking-[-0.3px]">{stats.totalSalons}</p>
                    <p className="text-[10px] text-[#9e9e9e]">Salons</p>
                  </div>
                </div>
              </div>

              {/* Monthly Target Progress */}
              <div className="mt-4">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[12px] text-[#757575]">Monthly Target Progress</span>
                  <span className="text-[13px] text-[#212121]">{completionPct}%</span>
                </div>
                <div className="w-full h-2 bg-[#f0f0f0] rounded-full overflow-hidden">
                  <div className="h-full bg-[#e91e63] rounded-full" style={{ width: `${Math.min(completionPct, 100)}%` }} />
                </div>
                <div className="flex items-center justify-between mt-1">
                  <span className="text-[10px] text-[#bdbdbd]">0</span>
                  <span className="text-[10px] text-[#bdbdbd]">{stats.mtdTarget}</span>
                </div>
              </div>
            </div>

            {/* This Week Chart */}
            <div className="px-5 pb-4">
              <h4 className="text-[14px] text-[#212121] tracking-[-0.2px] mb-3">This Week</h4>
              <ResponsiveContainer width="100%" height={140}>
                <BarChart data={stats.weeklyData} barCategoryGap="20%">
                  <CartesianGrid strokeDasharray="3 3" stroke="#f5f5f5" vertical={false} />
                  <XAxis dataKey="day" tick={{ fontSize: 10, fill: "#9e9e9e" }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: "#9e9e9e" }} axisLine={false} tickLine={false} />
                  <Bar dataKey="visits" fill="#e91e63" radius={[3, 3, 0, 0]} barSize={20} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Recent Visits */}
            <div className="px-5 pb-4">
              <h4 className="text-[14px] text-[#212121] tracking-[-0.2px] mb-3">Recent Visits</h4>
              {stats.recentVisits.length === 0 ? (
                <p className="text-[12px] text-[#bdbdbd] py-3">No visits yet</p>
              ) : (
                <div className="space-y-0">
                  {stats.recentVisits.map((v, i) => {
                    const statusColor = v.status === "synced" || v.status === "completed" ? "#4caf50" : "#ff9800";
                    const statusBg = v.status === "synced" || v.status === "completed" ? "#e8f5e9" : "#fff3e0";
                    const statusLabel = v.status === "synced" ? "Synced" : v.status === "completed" ? "Completed" : v.status;
                    return (
                      <div
                        key={v.id}
                        className={`flex items-center justify-between py-3 ${
                          i < stats.recentVisits.length - 1 ? "border-b border-[#f5f5f5]" : ""
                        }`}
                      >
                        <div>
                          <p className="text-[13px] text-[#424242]">{v.salonName}</p>
                          <p className="text-[11px] text-[#bdbdbd]">
                            {new Date(v.visitDate).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} · {v.photoCount} photo{v.photoCount !== 1 ? "s" : ""}
                          </p>
                        </div>
                        <span
                          className="inline-flex items-center gap-1 text-[11px] px-2 py-1 rounded-full capitalize"
                          style={{ backgroundColor: statusBg, color: statusColor }}
                        >
                          <span className="size-1.5 rounded-full" style={{ backgroundColor: statusColor }} />
                          {statusLabel}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        ) : null}

        {/* Action Buttons */}
        <div className="sticky bottom-0 bg-white border-t border-[#f0f0f0] px-5 py-4 flex items-center gap-2">
          <button
            onClick={() => { onEdit(); onClose(); }}
            className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-[#e91e63] rounded-[8px] text-white text-[13px] hover:bg-[#d81b60] cursor-pointer transition-colors"
          >
            <Pencil className="size-4" />
            Edit Details
          </button>
        </div>
      </div>
    </div>
  );
}

/* ==================== MAIN PAGE ==================== */
export default function PromotersPage() {
  const { user } = useAuth();
  const isManager = user?.role === "manager";
  const [activeFilter, setActiveFilter] = useState<string>("All");
  const [search, setSearch] = useState("");
  const [contextMenu, setContextMenu] = useState<{ position: { top: number; left: number }; promoterId: string } | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedPromoter, setSelectedPromoter] = useState<{ promoter: Promoter; rawId: string } | null>(null);
  const [editTarget, setEditTarget] = useState<{ promoter: Promoter; rawId: string } | null>(null);
  const [apiPromoters, setApiPromoters] = useState<ApiPromoter[]>([]);
  const [todayVisitCounts, setTodayVisitCounts] = useState<Map<string, number>>(new Map());
  const [statsMap, setStatsMap] = useState<Map<string, BulkPromoterStats>>(new Map());
  const [loadError, setLoadError] = useState<string | null>(null);

  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

  const fetchPromoterData = useCallback(() => {
    setLoadError(null);
    Promise.all([
      promotersService.getAll().then((r) => setApiPromoters(r.data)),
      dashboardService.getVisits({ date: today }).then((r) => {
        const counts = new Map<string, number>();
        for (const v of r.data) {
          const key = v.employeeId;
          counts.set(key, (counts.get(key) ?? 0) + 1);
        }
        setTodayVisitCounts(counts);
      }),
      promotersService.getAllStats().then((r) => {
        const map = new Map<string, BulkPromoterStats>();
        for (const s of r.data) map.set(s.userId, s);
        setStatsMap(map);
      }),
    ]).catch((e) => { handleApiError(e, "Failed to load promoters"); setLoadError("Failed to load promoter data. Click to retry."); });
  }, [today]);

  useEffect(() => {
    fetchPromoterData();
  }, [fetchPromoterData]);

  const promoters = useMemo(
    () => apiPromoters.map((p, i) => mapApiPromoter(p, i, todayVisitCounts.get(p.id) ?? 0, statsMap.get(p.id))),
    [apiPromoters, todayVisitCounts, statsMap]
  );

  const filteredPromoters = useMemo(() => promoters.filter((p) => {
    if (search && !p.name.toLowerCase().includes(search.toLowerCase()) && !p.id.toLowerCase().includes(search.toLowerCase()) && !p.email.toLowerCase().includes(search.toLowerCase()) && !p.region.toLowerCase().includes(search.toLowerCase())) return false;
    if (activeFilter === "Active") return p.status === "On Track" || p.status === "At Risk";
    if (activeFilter === "Inactive") return p.status === "Behind";
    if (activeFilter === "Behind Target") return p.status === "At Risk";
    return true;
  }), [promoters, search, activeFilter]);

  const filterCounts: Record<string, number> = {
    All: promoters.length,
    Active: promoters.filter((p) => p.status === "On Track" || p.status === "At Risk").length,
    Inactive: apiPromoters.filter((p) => !p.isActive).length,
    "Behind Target": promoters.filter((p) => p.status === "At Risk").length,
  };

  const activeCount = apiPromoters.filter((p) => p.isActive).length;
  const inactiveCount = apiPromoters.filter((p) => !p.isActive).length;
  const activePromoters = promoters.filter((p) => p.status === "On Track");
  const avgCompletion = activePromoters.length
    ? Math.round(activePromoters.reduce((a, p) => a + p.completion, 0) / activePromoters.length)
    : 0;

  const stats = [
    { label: "Total Promoters", value: String(apiPromoters.length || "…"), color: "#e91e63", icon: Users, iconBg: "#fce4ec", iconColor: "#e91e63" },
    { label: "Active", value: String(activeCount), color: "#4caf50", icon: Zap, iconBg: "#e8f5e9", iconColor: "#4caf50" },
    { label: "Inactive", value: String(inactiveCount), color: "#ff9800", icon: ClipboardList, iconBg: "#fff3e0", iconColor: "#ff9800" },
    { label: "Avg Completion", value: activePromoters.length ? `${avgCompletion}%` : "…", color: "#4caf50", icon: Target, iconBg: "#e8f5e9", iconColor: "#4caf50" },
  ];

  const handleContextMenu = (e: React.MouseEvent, promoterId: string) => {
    e.stopPropagation();
    const rect = (e.target as HTMLElement).getBoundingClientRect();
    setContextMenu({
      position: { top: rect.bottom + 4, left: rect.left - 140 },
      promoterId,
    });
  };

  const promoterForContext = useMemo(
    () => contextMenu ? promoters.find((p) => p.id === contextMenu.promoterId) ?? null : null,
    [contextMenu, promoters]
  );

  return (
    <div className="flex flex-col gap-5">
      {loadError && (
        <button
          onClick={fetchPromoterData}
          className="flex items-center justify-center gap-2 py-3 bg-red-50 text-red-600 text-[13px] rounded-[10px] hover:bg-red-100 transition-colors cursor-pointer"
        >
          {loadError}
        </button>
      )}

      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-[22px] text-[#212121] tracking-[-0.5px]">{isManager ? "My Team" : "Promoter Management"}</h1>
          <p className="text-[13px] text-[#9e9e9e] mt-0.5">{promoters.length} promoters · {promoters.filter(p => p.status !== "Behind").length} active today</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              const csvVal = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
              const headers = ['Name', 'Employee ID', 'Phone', 'Territory', 'Status', "Today's Visits"];
              const rows = filteredPromoters.map((p) => [
                csvVal(p.name), csvVal(p.id), csvVal(p.phone), csvVal(p.region), csvVal(p.status), p.todayVisits,
              ].join(','));
              const blob = new Blob([headers.join(',') + '\n' + rows.join('\n')], { type: 'text/csv' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `promoters_export_${new Date().toISOString().split('T')[0]}.csv`;
              a.click();
              URL.revokeObjectURL(url);
            }}
            className="flex items-center gap-2 px-3.5 py-2 bg-white border border-[#e0e0e0] rounded-[8px] text-[13px] text-[#424242] hover:bg-[#fafafa] cursor-pointer transition-colors"
          >
            <Download className="size-4 text-[#757575]" />
            Export
          </button>
          <button
            onClick={() => setShowAddModal(true)}
            className="flex items-center gap-2 px-3.5 py-2 bg-[#e91e63] rounded-[8px] text-[13px] text-white hover:bg-[#d81b60] cursor-pointer transition-colors shadow-[0_2px_8px_rgba(233,30,99,0.2)]"
          >
            <Plus className="size-4" />
            Add Promoter
          </button>
        </div>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((s) => (
          <div key={s.label} className="bg-white rounded-[12px] border border-[#f0f0f0] p-4">
            <div className="size-8 rounded-[8px] flex items-center justify-center mb-3" style={{ backgroundColor: s.iconBg }}>
              <s.icon className="size-[16px]" style={{ color: s.iconColor }} />
            </div>
            <p className="text-[28px] tracking-[-1px]" style={{ color: s.color }}>{s.value}</p>
            <p className="text-[12px] text-[#9e9e9e] mt-0.5">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex items-center gap-2">
        {filterTabs.map((f) => (
          <button
            key={f}
            onClick={() => setActiveFilter(f)}
            className={`px-3 py-1.5 rounded-full text-[12px] cursor-pointer transition-colors ${
              activeFilter === f
                ? "bg-[#e91e63] text-white"
                : "bg-white border border-[#e0e0e0] text-[#616161] hover:bg-[#fafafa]"
            }`}
          >
            {f} <span className={activeFilter === f ? "text-white/80" : "text-[#9e9e9e]"}>{filterCounts[f]}</span>
          </button>
        ))}
      </div>

      {/* Search */}
      <div className="flex items-center gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-[#bdbdbd]" />
          <input
            type="text"
            placeholder="Search by name, ID, email, or region..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-white border border-[#eee] rounded-[8px] pl-10 pr-4 py-2 text-[13px] text-[#424242] placeholder:text-[#bdbdbd] outline-none focus:border-[#e91e63] transition-colors"
          />
        </div>
        <button className="flex items-center gap-2 px-3.5 py-2 bg-white border border-[#e0e0e0] rounded-[8px] text-[13px] text-[#424242] hover:bg-[#fafafa] cursor-pointer transition-colors">
          All Regions
          <ChevronDown className="size-3.5 text-[#9e9e9e]" />
        </button>
      </div>

      {/* Table */}
      <div className="bg-white rounded-[12px] border border-[#f0f0f0] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="text-[12px] text-[#9e9e9e] border-b border-[#f5f5f5] bg-[#fafafa]">
                <th className="text-left py-3 px-4 w-[40px]">
                  <input type="checkbox" className="size-3.5 accent-[#e91e63] cursor-pointer" />
                </th>
                <th className="text-left py-3 px-4">Promoter ↕</th>
                <th className="text-left py-3 px-4">Contact</th>
                <th className="text-left py-3 px-4">Region</th>
                <th className="text-left py-3 px-4 w-[80px]">Today</th>
                <th className="text-left py-3 px-4 w-[100px]">MTD ↕</th>
                <th className="text-left py-3 px-4 w-[90px]">Incomplete</th>
                <th className="text-left py-3 px-4 w-[80px]"></th>
                <th className="text-center py-3 px-3 w-[40px]"></th>
              </tr>
            </thead>
            <tbody>
              {filteredPromoters.map((p) => {
                const sc = statusConfig[p.status];
                return (
                  <tr
                    key={p.id}
                    className="border-b border-[#f8f8f8] last:border-0 hover:bg-[#fafafa] transition-colors cursor-pointer"
                    onClick={() => {
                      const rawApi = apiPromoters.find((a) => a.employeeId === p.id || a.id === p.id);
                      if (rawApi) setSelectedPromoter({ promoter: p, rawId: rawApi.id });
                    }}
                  >
                    <td className="py-3.5 px-4" onClick={(e) => e.stopPropagation()}>
                      <input type="checkbox" className="size-3.5 accent-[#e91e63] cursor-pointer" />
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <div
                          className="size-8 rounded-full flex items-center justify-center text-white text-[11px] shrink-0"
                          style={{ backgroundColor: p.color }}
                        >
                          {p.initials}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-[13px] text-[#212121]">{p.name}</span>
                            <span
                              className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-full"
                              style={{ backgroundColor: sc.bg, color: sc.color }}
                            >
                              <sc.icon className="size-[10px]" /> {p.status}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <span className="text-[11px] text-[#e91e63]">{p.id}</span>
                            <span className="text-[10px] text-[#bdbdbd]">{p.lastActive}</span>
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="text-[12px] text-[#424242]">{p.phone}</p>
                      <p className="text-[11px] text-[#bdbdbd]">{p.email}</p>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1">
                        <MapPin className="size-3 text-[#ff9800]" />
                        <span className="text-[12px] text-[#616161]">{p.region}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="text-[13px]">
                        <span className="text-[#e91e63]">{p.todayVisits}</span>
                        <span className="text-[#bdbdbd]">/{p.todayTarget}</span>
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="text-[13px]">
                        <span className="text-[#e91e63]">{p.mtdVisits}</span>
                        <span className="text-[#bdbdbd]">/{p.mtdTarget}</span>
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      {p.incompleteThisMonth > 0 ? (
                        <span className="text-[12px] px-1.5 py-0.5 rounded-[4px] bg-[#fff3e0] text-[#e65100]">
                          {p.incompleteThisMonth}
                        </span>
                      ) : (
                        <span className="text-[12px] text-[#bdbdbd]">—</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className="text-[12px] px-1.5 py-0.5 rounded-[4px]"
                        style={{
                          color: p.completion >= 80 ? "#4caf50" : p.completion >= 70 ? "#ff9800" : "#f44336",
                          backgroundColor: p.completion >= 80 ? "#e8f5e9" : p.completion >= 70 ? "#fff3e0" : "#ffebee",
                        }}
                      >
                        {p.completion}%
                      </span>
                    </td>
                    <td className="py-3.5 px-3 text-center" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={(e) => handleContextMenu(e, p.id)}
                        className="text-[#bdbdbd] hover:text-[#757575] cursor-pointer p-1"
                      >
                        <MoreHorizontal className="size-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between px-4 py-3 border-t border-[#f5f5f5]">
          <p className="text-[12px] text-[#9e9e9e]">Showing {filteredPromoters.length} of {filteredPromoters.length} promoters</p>
          <div className="flex items-center gap-1">
            <button className="size-7 rounded-[6px] border border-[#e0e0e0] flex items-center justify-center text-[12px] text-[#9e9e9e] hover:bg-[#fafafa] cursor-pointer">&lt;</button>
            <button className="size-7 rounded-[6px] bg-[#e91e63] text-white flex items-center justify-center text-[12px]">1</button>
            <button className="size-7 rounded-[6px] border border-[#e0e0e0] flex items-center justify-center text-[12px] text-[#9e9e9e] hover:bg-[#fafafa] cursor-pointer">&gt;</button>
          </div>
        </div>
      </div>

      {/* Context Menu */}
      <ContextMenu
        anchorEl={contextMenu?.position ?? null}
        onClose={() => setContextMenu(null)}
        onViewProfile={() => {
          if (promoterForContext) {
            const rawApi = apiPromoters.find((a) => a.employeeId === promoterForContext.id || a.id === promoterForContext.id);
            if (rawApi) setSelectedPromoter({ promoter: promoterForContext, rawId: rawApi.id });
          }
          setContextMenu(null);
        }}
        onEdit={() => {
          if (promoterForContext) {
            const rawApi = apiPromoters.find((p) => p.employeeId === promoterForContext.id || p.id === promoterForContext.id);
            if (rawApi) setEditTarget({ promoter: promoterForContext, rawId: rawApi.id });
          }
          setContextMenu(null);
        }}
        onDeactivate={async () => {
          if (!promoterForContext) { setContextMenu(null); return; }
          const confirmed = window.confirm(
            `Are you sure you want to deactivate ${promoterForContext.name}? They will no longer be able to log in.`
          );
          if (!confirmed) { setContextMenu(null); return; }
          const rawApi = apiPromoters.find((p) => p.employeeId === promoterForContext.id || p.id === promoterForContext.id);
          if (!rawApi) { setContextMenu(null); return; }
          try {
            await promotersService.deactivate(rawApi.id);
            toast.success(`${promoterForContext.name} has been deactivated`);
            promotersService.getAll().then((r) => setApiPromoters(r.data)).catch((e) => handleApiError(e, "Failed to refresh promoters"));
          } catch (err: any) {
            toast.error(err?.response?.data?.error || "Failed to deactivate promoter");
          }
          setContextMenu(null);
        }}
        onResetDevice={() => {
          if (promoterForContext) {
            const rawApi = apiPromoters.find((p) => p.employeeId === promoterForContext.id || p.id === promoterForContext.id);
            if (rawApi && window.confirm(`This will allow ${promoterForContext.name} to login from a new device. Continue?`)) {
              promotersService.resetDevice(rawApi.id).catch((e) => handleApiError(e, "Failed to reset device"));
            }
          }
          setContextMenu(null);
        }}
      />

      {/* Edit Promoter Modal */}
      {editTarget && (
        <EditPromoterModal
          promoter={editTarget.promoter}
          rawId={editTarget.rawId}
          onClose={() => setEditTarget(null)}
          onSuccess={() => {
            promotersService.getAll().then((r) => setApiPromoters(r.data)).catch((e) => handleApiError(e, "Failed to refresh promoters"));
          }}
        />
      )}

      {/* Add Promoter Modal */}
      {showAddModal && (
        <AddPromoterModal
          onClose={() => setShowAddModal(false)}
          onSuccess={() => promotersService.getAll().then((r) => setApiPromoters(r.data)).catch((e) => handleApiError(e, "Failed to refresh promoters"))}
        />
      )}

      {/* Profile Drawer */}
      {selectedPromoter && (
        <ProfileDrawer
          promoter={selectedPromoter.promoter}
          rawId={selectedPromoter.rawId}
          onClose={() => setSelectedPromoter(null)}
          onEdit={() => setEditTarget({ promoter: selectedPromoter.promoter, rawId: selectedPromoter.rawId })}
        />
      )}
    </div>
  );
}