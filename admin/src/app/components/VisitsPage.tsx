import { useState, useEffect, useMemo, useRef } from "react";
import { toast } from "sonner";
import { handleApiError } from "../utils/errorHandler";
import { useNavigate } from "react-router";
import { api } from "../services/api";
import {
  Search, Calendar, Download, Eye, CheckCircle, Plus, X,
  ChevronDown, User, Store, FileText, Loader2, ShieldAlert,
} from "lucide-react";
import { dashboardService, type AdminVisit } from "../services/dashboardService";
import { visitsService } from "../services/visitsService";
import { promotersService, type Promoter } from "../services/promotersService";
import { salonsService, type AdminSalon } from "../services/salonsService";

const STATUS_CONFIG: Record<string, { color: string; bg: string }> = {
  completed:   { color: "#4caf50", bg: "#e8f5e9" },
  synced:      { color: "#4caf50", bg: "#e8f5e9" },
  pending:     { color: "#ff9800", bg: "#fff3e0" },
  assigned:    { color: "#ff9800", bg: "#fff3e0" },
  in_progress: { color: "#2196f3", bg: "#e3f2fd" },
  failed:      { color: "#f44336", bg: "#ffebee" },
  incomplete:  { color: "#e65100", bg: "#fff3e0" },
};

const FILTERS = ["All", "completed", "synced", "pending", "in_progress", "incomplete", "failed", "flagged"] as const;
const FILTER_LABELS: Record<string, string> = {
  All: "All", completed: "Completed", synced: "Synced",
  pending: "Pending", in_progress: "In Progress", incomplete: "Incomplete",
  failed: "Failed", flagged: "Flagged",
};

const VISIT_STATUSES = ["completed", "synced", "pending", "in_progress", "incomplete", "failed"] as const;

/* ==================== LOG VISIT MODAL ==================== */

interface LogVisitForm {
  userId: string;
  salonId: string;
  date: string;
  status: string;
  notes: string;
}

function LogVisitModal({
  promoters,
  salons,
  onSave,
  onClose,
}: {
  promoters: { id: string; name: string }[];
  salons: { id: string; name: string }[];
  onSave: (form: LogVisitForm) => Promise<void>;
  onClose: () => void;
}) {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const [form, setForm] = useState<LogVisitForm>({
    userId: "",
    salonId: "",
    date: today,
    status: "completed",
    notes: "",
  });
  const [errors, setErrors] = useState<Partial<Record<keyof LogVisitForm, boolean>>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [onClose]);

  const set = (key: keyof LogVisitForm, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: false }));
  };

  const handleSave = async () => {
    const newErrors: typeof errors = {};
    if (!form.userId) newErrors.userId = true;
    if (!form.salonId) newErrors.salonId = true;
    if (!form.date) newErrors.date = true;
    if (Object.keys(newErrors).length) { setErrors(newErrors); return; }
    setSaving(true);
    try {
      await onSave(form);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 z-[70] flex items-center justify-center p-4">
      <div className="bg-white rounded-[14px] w-[520px] max-w-full shadow-[0_8px_40px_rgba(0,0,0,0.12)] max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-5 pb-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="size-9 rounded-[8px] bg-[#fce4ec] flex items-center justify-center">
              <FileText className="size-[18px] text-[#e91e63]" />
            </div>
            <h3 className="text-[16px] text-[#212121] tracking-[-0.3px]">Log a Visit</h3>
          </div>
          <button onClick={onClose} className="text-[#bdbdbd] hover:text-[#616161] cursor-pointer">
            <X className="size-5" />
          </button>
        </div>

        {/* Form */}
        <div className="px-6 pb-2 space-y-3.5 overflow-y-auto flex-1">
          {/* Promoter */}
          <div>
            <label className="text-[13px] text-[#424242] mb-1.5 block">
              Promoter <span className="text-[#e91e63]">*</span>
            </label>
            <div className="relative">
              <User className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-[#bdbdbd]" />
              <select
                value={form.userId}
                onChange={(e) => set("userId", e.target.value)}
                className={`w-full border rounded-[8px] pl-9 pr-9 py-2.5 text-[14px] text-[#212121] outline-none transition-colors appearance-none bg-white cursor-pointer ${
                  errors.userId ? "border-[#f44336]" : "border-[#e0e0e0] focus:border-[#e91e63]"
                }`}
              >
                <option value="">Select promoter…</option>
                {promoters.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
              <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 size-4 text-[#9e9e9e] pointer-events-none" />
            </div>
            {errors.userId && <span className="text-[11px] text-[#f44336] mt-0.5 block">Select a promoter</span>}
          </div>

          {/* Salon */}
          <div>
            <label className="text-[13px] text-[#424242] mb-1.5 block">
              Salon <span className="text-[#e91e63]">*</span>
            </label>
            <div className="relative">
              <Store className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-[#bdbdbd]" />
              <select
                value={form.salonId}
                onChange={(e) => set("salonId", e.target.value)}
                className={`w-full border rounded-[8px] pl-9 pr-9 py-2.5 text-[14px] text-[#212121] outline-none transition-colors appearance-none bg-white cursor-pointer ${
                  errors.salonId ? "border-[#f44336]" : "border-[#e0e0e0] focus:border-[#e91e63]"
                }`}
              >
                <option value="">Select salon…</option>
                {salons.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
              <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 size-4 text-[#9e9e9e] pointer-events-none" />
            </div>
            {errors.salonId && <span className="text-[11px] text-[#f44336] mt-0.5 block">Select a salon</span>}
          </div>

          {/* Date */}
          <div>
            <label className="text-[13px] text-[#424242] mb-1.5 block">
              Visit Date <span className="text-[#e91e63]">*</span>
            </label>
            <input
              type="date"
              value={form.date}
              onChange={(e) => set("date", e.target.value)}
              max={today}
              className={`w-full border rounded-[8px] px-3.5 py-2.5 text-[14px] text-[#212121] outline-none transition-colors ${
                errors.date ? "border-[#f44336]" : "border-[#e0e0e0] focus:border-[#e91e63]"
              }`}
            />
          </div>

          {/* Status */}
          <div>
            <label className="text-[13px] text-[#424242] mb-1.5 block">Status</label>
            <div className="relative">
              <select
                value={form.status}
                onChange={(e) => set("status", e.target.value)}
                className="w-full border border-[#e0e0e0] rounded-[8px] px-3.5 pr-9 py-2.5 text-[14px] text-[#212121] outline-none focus:border-[#e91e63] transition-colors appearance-none bg-white cursor-pointer"
              >
                {VISIT_STATUSES.map((s) => (
                  <option key={s} value={s}>{FILTER_LABELS[s]}</option>
                ))}
              </select>
              <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 size-4 text-[#9e9e9e] pointer-events-none" />
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="text-[13px] text-[#424242] mb-1.5 block">Notes</label>
            <textarea
              value={form.notes}
              onChange={(e) => set("notes", e.target.value)}
              placeholder="Add any notes about this visit…"
              rows={3}
              className="w-full border border-[#e0e0e0] rounded-[8px] px-3.5 py-2.5 text-[14px] text-[#212121] placeholder:text-[#bdbdbd] outline-none focus:border-[#e91e63] transition-colors resize-none"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 px-6 py-5 border-t border-[#f5f5f5] shrink-0">
          <button
            onClick={onClose}
            className="px-5 py-2.5 bg-white border border-[#e0e0e0] rounded-[8px] text-[13px] text-[#616161] hover:bg-[#fafafa] cursor-pointer transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex items-center gap-2 px-5 py-2.5 bg-[#e91e63] rounded-[8px] text-[13px] text-white hover:bg-[#d81b60] cursor-pointer transition-colors shadow-[0_2px_8px_rgba(233,30,99,0.2)] disabled:opacity-60"
          >
            {saving ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
            {saving ? "Saving…" : "Log Visit"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ==================== STATUS UPDATE MENU ==================== */

function StatusMenu({
  visitId,
  currentStatus,
  anchorEl,
  onClose,
  onChange,
}: {
  visitId: string;
  currentStatus: string;
  anchorEl: { top: number; left: number };
  onClose: () => void;
  onChange: (visitId: string, newStatus: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [onClose]);

  return (
    <div
      ref={ref}
      className="fixed z-[60] bg-white rounded-[10px] border border-[#f0f0f0] shadow-[0_4px_20px_rgba(0,0,0,0.1)] py-1.5 w-[160px]"
      style={{ top: anchorEl.top, left: anchorEl.left }}
    >
      <p className="px-4 py-1 text-[11px] text-[#9e9e9e] uppercase tracking-wider">Change Status</p>
      {VISIT_STATUSES.map((s) => {
        const sc = STATUS_CONFIG[s] ?? { color: "#9e9e9e", bg: "#f5f5f5" };
        const isActive = s === currentStatus;
        return (
          <button
            key={s}
            onClick={() => { onChange(visitId, s); onClose(); }}
            className={`flex items-center gap-2 w-full px-4 py-2 text-[13px] hover:bg-[#fafafa] cursor-pointer transition-colors ${isActive ? "opacity-50 cursor-default" : ""}`}
            disabled={isActive}
          >
            <span className="size-2 rounded-full shrink-0" style={{ backgroundColor: sc.color }} />
            {FILTER_LABELS[s]}
            {isActive && <CheckCircle className="size-3 ml-auto" style={{ color: sc.color }} />}
          </button>
        );
      })}
    </div>
  );
}

/* ==================== MAIN PAGE ==================== */

export default function VisitsPage() {
  const navigate = useNavigate();
  const [visits, setVisits] = useState<AdminVisit[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeFilter, setActiveFilter] = useState<string>("All");
  const [search, setSearch] = useState("");
  const [showLogModal, setShowLogModal] = useState(false);
  const [promoters, setPromoters] = useState<{ id: string; name: string }[]>([]);
  const [salons, setSalons] = useState<{ id: string; name: string }[]>([]);
  const [statusMenu, setStatusMenu] = useState<{
    visitId: string;
    currentStatus: string;
    position: { top: number; left: number };
  } | null>(null);
  const [dateRange, setDateRange] = useState<{ from: string; to: string }>({ from: "", to: "" });
  const [showDatePicker, setShowDatePicker] = useState(false);
  const datePickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (datePickerRef.current && !datePickerRef.current.contains(e.target as Node)) {
        setShowDatePicker(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const fetchVisits = (params?: { from?: string; to?: string }) => {
    setLoading(true);
    setLoadError(null);
    const { from, to } = params ?? dateRange;
    const apiParams: Parameters<typeof dashboardService.getVisits>[0] = { limit: 200 };
    if (from && to && from !== to) {
      apiParams.from = from;
      apiParams.to = to;
    } else if (from) {
      apiParams.date = from;
    }
    dashboardService.getVisits(apiParams)
      .then((r) => setVisits(r.data))
      .catch((e) => { handleApiError(e, "Failed to load visits"); setLoadError("Failed to load visits. Click to retry."); })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchVisits();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const applyDateRange = () => {
    setShowDatePicker(false);
    fetchVisits(dateRange);
  };

  const clearDateRange = () => {
    const cleared = { from: "", to: "" };
    setDateRange(cleared);
    setShowDatePicker(false);
    fetchVisits(cleared);
  };

  // Pre-fetch promoters and salons for the log visit modal
  useEffect(() => {
    promotersService.getAll()
      .then((r) => setPromoters(r.data.map((p: Promoter) => ({ id: p.id, name: p.name }))))
      .catch((e) => handleApiError(e, "Failed to load promoters"));
    salonsService.getAll()
      .then((r) => setSalons(r.data.map((s: AdminSalon) => ({ id: s.id, name: s.name }))))
      .catch((e) => handleApiError(e, "Failed to load salons"));
  }, []);

  const filteredVisits = useMemo(() => {
    return visits.filter((v) => {
      if (activeFilter === "flagged") return v.fraudScore > 0;
      if (activeFilter !== "All" && v.status !== activeFilter) return false;
      const q = search.toLowerCase();
      if (q && !v.salonName.toLowerCase().includes(q) && !v.promoterName.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [visits, activeFilter, search]);

  const filterCounts: Record<string, number> = useMemo(() => ({
    All: visits.length,
    completed: visits.filter((v) => v.status === "completed").length,
    synced: visits.filter((v) => v.status === "synced").length,
    pending: visits.filter((v) => v.status === "pending").length,
    in_progress: visits.filter((v) => v.status === "in_progress").length,
    incomplete: visits.filter((v) => v.status === "incomplete").length,
    failed: visits.filter((v) => v.status === "failed").length,
    flagged: visits.filter((v) => v.fraudScore > 0).length,
  }), [visits]);

  const handleLogVisit = async (form: { userId: string; salonId: string; date: string; status: string; notes: string }) => {
    const r = await visitsService.create({
      userId: form.userId,
      salonId: form.salonId,
      date: form.date,
      status: form.status,
      notes: form.notes || undefined,
    });
    setVisits((prev) => [r.data, ...prev]);
    setShowLogModal(false);
  };

  const handleStatusChange = (visitId: string, newStatus: string) => {
    // Optimistic update
    setVisits((prev) => prev.map((v) => (v.id === visitId ? { ...v, status: newStatus } : v)));
    visitsService.updateStatus(visitId, newStatus).catch((e) => {
      handleApiError(e, "Failed to update visit status");
      // Revert on failure by refetching
      dashboardService.getVisits({ limit: 100 }).then((r) => setVisits(r.data)).catch((e2) => handleApiError(e2, "Failed to reload visits"));
    });
  };

  const openStatusMenu = (e: React.MouseEvent, visit: AdminVisit) => {
    e.stopPropagation();
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setStatusMenu({
      visitId: visit.id,
      currentStatus: visit.status,
      position: { top: rect.bottom + 4, left: Math.min(rect.left, window.innerWidth - 180) },
    });
  };

  return (
    <div className="flex flex-col gap-5">
      {loadError && (
        <button
          onClick={() => fetchVisits()}
          className="flex items-center justify-center gap-2 py-3 bg-red-50 text-red-600 text-[13px] rounded-[10px] hover:bg-red-100 transition-colors cursor-pointer"
        >
          {loadError}
        </button>
      )}

      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-[22px] text-[#212121] tracking-[-0.5px]">Visit Management</h1>
          <p className="text-[13px] text-[#9e9e9e] mt-0.5">{visits.length} visits found</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative" ref={datePickerRef}>
            <button
              onClick={() => setShowDatePicker((v) => !v)}
              className={`flex items-center gap-2 px-3.5 py-2 bg-white border rounded-[8px] text-[13px] cursor-pointer transition-colors ${
                dateRange.from ? "border-[#e91e63] text-[#e91e63]" : "border-[#e0e0e0] text-[#424242] hover:bg-[#fafafa]"
              }`}
            >
              <Calendar className="size-4" />
              {dateRange.from ? `${dateRange.from}${dateRange.to && dateRange.to !== dateRange.from ? ` → ${dateRange.to}` : ""}` : "Date Range"}
            </button>
            {showDatePicker && (
              <div className="absolute right-0 top-full mt-1.5 bg-white border border-[#e0e0e0] rounded-[10px] shadow-[0_4px_20px_rgba(0,0,0,0.1)] p-4 z-50 w-[260px]">
                <p className="text-[12px] text-[#9e9e9e] mb-3">Filter by date range</p>
                <div className="space-y-2.5">
                  <div>
                    <label className="text-[11px] text-[#616161] block mb-1">From</label>
                    <input
                      type="date"
                      value={dateRange.from}
                      onChange={(e) => setDateRange((d) => ({ ...d, from: e.target.value }))}
                      className="w-full border border-[#e0e0e0] rounded-[6px] px-3 py-1.5 text-[13px] text-[#424242] outline-none focus:border-[#e91e63] transition-colors"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-[#616161] block mb-1">To</label>
                    <input
                      type="date"
                      value={dateRange.to}
                      min={dateRange.from}
                      onChange={(e) => setDateRange((d) => ({ ...d, to: e.target.value }))}
                      className="w-full border border-[#e0e0e0] rounded-[6px] px-3 py-1.5 text-[13px] text-[#424242] outline-none focus:border-[#e91e63] transition-colors"
                    />
                  </div>
                </div>
                <div className="flex gap-2 mt-3">
                  <button
                    onClick={clearDateRange}
                    className="flex-1 py-1.5 text-[12px] border border-[#e0e0e0] rounded-[6px] text-[#616161] hover:bg-[#fafafa] cursor-pointer transition-colors"
                  >
                    Clear
                  </button>
                  <button
                    onClick={applyDateRange}
                    className="flex-1 py-1.5 text-[12px] bg-[#e91e63] text-white rounded-[6px] hover:bg-[#d81b60] cursor-pointer transition-colors"
                  >
                    Apply
                  </button>
                </div>
              </div>
            )}
          </div>
          <button
            onClick={async () => {
              try {
                const qs = new URLSearchParams();
                if (dateRange.from) qs.set("from", dateRange.from);
                if (dateRange.to) qs.set("to", dateRange.to);
                if (activeFilter !== "All" && activeFilter !== "flagged") qs.set("status", activeFilter);
                const response = await api.get(`/admin/export/visits.csv?${qs}`, { responseType: "blob" });
                const url = URL.createObjectURL(response.data);
                const a = document.createElement("a");
                a.href = url;
                a.download = `visits_${dateRange.from || "all"}_${dateRange.to || "all"}.csv`;
                a.click();
                URL.revokeObjectURL(url);
                if (response.headers["x-export-truncated"]) toast.info("Export truncated — too many rows. Narrow your date range.");
                else toast.success("Export downloaded");
              } catch (err) {
                handleApiError(err, "Failed to export visits");
              }
            }}
            className="flex items-center gap-2 px-3.5 py-2 bg-white border border-[#e0e0e0] rounded-[8px] text-[13px] text-[#424242] hover:bg-[#fafafa] cursor-pointer transition-colors"
          >
            <Download className="size-4 text-[#757575]" />
            Export CSV
          </button>
          <button
            onClick={async () => {
              try {
                const qs = new URLSearchParams();
                if (dateRange.from) qs.set("from", dateRange.from);
                if (dateRange.to) qs.set("to", dateRange.to);
                if (activeFilter !== "All" && activeFilter !== "flagged") qs.set("status", activeFilter);
                const response = await api.get(`/admin/export/visits.xlsx?${qs}`, { responseType: "blob" });
                const url = URL.createObjectURL(response.data);
                const a = document.createElement("a");
                a.href = url;
                a.download = `visits_${dateRange.from || "all"}_${dateRange.to || "all"}.xlsx`;
                a.click();
                URL.revokeObjectURL(url);
                if (response.headers["x-export-truncated"]) toast.info("Export truncated — too many rows. Narrow your date range.");
                else toast.success("Export downloaded");
              } catch (err) {
                handleApiError(err, "Failed to export visits");
              }
            }}
            className="flex items-center gap-2 px-3.5 py-2 bg-white border border-[#e0e0e0] rounded-[8px] text-[13px] text-[#424242] hover:bg-[#fafafa] cursor-pointer transition-colors"
          >
            <Download className="size-4 text-[#4caf50]" />
            Export Excel
          </button>
          <button
            onClick={() => setShowLogModal(true)}
            className="flex items-center gap-2 px-3.5 py-2 bg-[#e91e63] rounded-[8px] text-[13px] text-white hover:bg-[#d81b60] cursor-pointer transition-colors shadow-[0_2px_8px_rgba(233,30,99,0.2)]"
          >
            <Plus className="size-4" />
            Log Visit
          </button>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="bg-white rounded-[12px] border border-[#f0f0f0] p-4">
        <div className="flex items-center gap-3 mb-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-[#bdbdbd]" />
            <input
              type="text"
              placeholder="Search by salon or promoter..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-white border border-[#eee] rounded-[8px] pl-10 pr-4 py-2 text-[13px] text-[#424242] placeholder:text-[#bdbdbd] outline-none focus:border-[#e91e63] transition-colors"
            />
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {FILTERS.map((f) => {
            const isFlagged = f === "flagged";
            const isActive = activeFilter === f;
            return (
              <button
                key={f}
                onClick={() => setActiveFilter(f)}
                className={`flex items-center gap-1 px-3 py-1.5 rounded-full text-[12px] cursor-pointer transition-colors ${
                  isActive
                    ? isFlagged ? "bg-[#e65100] text-white" : "bg-[#e91e63] text-white"
                    : isFlagged
                      ? "bg-[#fff3e0] border border-[#ffcc80] text-[#e65100] hover:bg-[#ffe0b2]"
                      : "bg-white border border-[#e0e0e0] text-[#616161] hover:bg-[#fafafa]"
                }`}
              >
                {isFlagged && <ShieldAlert className="size-3" />}
                {FILTER_LABELS[f]}{" "}
                <span className={isActive ? "text-white/80" : isFlagged ? "text-[#e65100]/70" : "text-[#9e9e9e]"}>
                  {filterCounts[f]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-[12px] border border-[#f0f0f0] overflow-hidden">
        {loading ? (
          <p className="text-[13px] text-[#9e9e9e] p-6">Loading visits…</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="text-[12px] text-[#9e9e9e] border-b border-[#f5f5f5] bg-[#fafafa]">
                  <th className="text-left py-3 px-4 w-[70px]">ID</th>
                  <th className="text-left py-3 px-4">Salon Name</th>
                  <th className="text-left py-3 px-4">Promoter</th>
                  <th className="text-left py-3 px-4">Date</th>
                  <th className="text-left py-3 px-4 w-[80px]">Photos</th>
                  <th className="text-center py-3 px-4 w-[60px]">GPS</th>
                  <th className="text-left py-3 px-4 w-[100px]">Fraud</th>
                  <th className="text-left py-3 px-4 w-[130px]">Status</th>
                  <th className="text-center py-3 px-4 w-[50px]"></th>
                </tr>
              </thead>
              <tbody>
                {filteredVisits.map((v) => {
                  const sc = STATUS_CONFIG[v.status] ?? { color: "#9e9e9e", bg: "#f5f5f5" };
                  return (
                    <tr
                      key={v.id}
                      className="border-b border-[#f8f8f8] last:border-0 hover:bg-[#fafafa] transition-colors cursor-pointer"
                      onClick={() => navigate(`/visits/${v.id}`)}
                    >
                      <td className="py-3.5 px-4 text-[12px] text-[#e91e63] font-mono">{v.id.slice(0, 8)}</td>
                      <td className="py-3.5 px-4 text-[13px] text-[#424242]">{v.salonName}</td>
                      <td className="py-3.5 px-4 text-[13px] text-[#757575]">{v.promoterName}</td>
                      <td className="py-3.5 px-4">
                        <p className="text-[13px] text-[#424242]">{v.date}</p>
                        {v.startTime && <p className="text-[11px] text-[#bdbdbd]">{v.startTime}</p>}
                      </td>
                      <td className="py-3.5 px-4 text-[13px] text-[#424242] text-center">{v.photoCount}</td>
                      <td className="py-3.5 px-4 text-center">
                        {v.gpsCoords ? (
                          <CheckCircle className="size-4 text-[#4caf50] mx-auto" />
                        ) : (
                          <div className="size-4 rounded-full bg-[#ffcdd2] mx-auto" />
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex flex-col gap-0.5">
                          {v.fraudScore > 0 && (
                            <span className="inline-flex items-center gap-1 text-[10px] bg-[#fff3e0] text-[#e65100] px-1.5 py-0.5 rounded-full w-fit">
                              <ShieldAlert className="size-3" />
                              Score {v.fraudScore}
                            </span>
                          )}
                          {(v.validationFlags ?? []).includes("no_camera_exif") && (
                            <span
                              className="inline-flex items-center gap-1 text-[10px] bg-[#fff8e1] text-[#f57f17] px-1.5 py-0.5 rounded-full w-fit"
                              title="No camera EXIF detected — photo may not have been taken with device camera"
                            >
                              <ShieldAlert className="size-3" />
                              No EXIF
                            </span>
                          )}
                          {v.fraudScore === 0 && !(v.validationFlags ?? []).includes("no_camera_exif") && (
                            <span className="text-[11px] text-[#bdbdbd]">—</span>
                          )}
                          {(v.validationFlags ?? []).filter((f: string) => f !== "no_camera_exif").slice(0, 1).map((flag: string) => (
                            <span key={flag} className="text-[9px] text-[#e65100] bg-[#fff8e1] px-1.5 py-0.5 rounded-full w-fit">
                              {flag.replace(/_/g, " ")}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <button
                          onClick={(e) => openStatusMenu(e, v)}
                          className="inline-flex items-center gap-1 text-[11px] px-2 py-1 rounded-full capitalize cursor-pointer hover:opacity-80 transition-opacity"
                          style={{ backgroundColor: sc.bg, color: sc.color }}
                          title="Click to change status"
                        >
                          <span className="size-1.5 rounded-full" style={{ backgroundColor: sc.color }} />
                          {v.status.replace("_", " ")}
                          <ChevronDown className="size-3 ml-0.5" />
                        </button>
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <button
                          className="text-[#bdbdbd] hover:text-[#757575] cursor-pointer"
                          onClick={(e) => { e.stopPropagation(); navigate(`/visits/${v.id}`); }}
                        >
                          <Eye className="size-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {filteredVisits.length === 0 && !loading && (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-[13px] text-[#9e9e9e]">
                      No visits found
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex items-center justify-between px-4 py-3 border-t border-[#f5f5f5]">
          <p className="text-[12px] text-[#9e9e9e]">Showing {filteredVisits.length} of {visits.length} visits</p>
        </div>
      </div>

      {/* Log Visit Modal */}
      {showLogModal && (
        <LogVisitModal
          promoters={promoters}
          salons={salons}
          onSave={handleLogVisit}
          onClose={() => setShowLogModal(false)}
        />
      )}

      {/* Status Change Menu */}
      {statusMenu && (
        <StatusMenu
          visitId={statusMenu.visitId}
          currentStatus={statusMenu.currentStatus}
          anchorEl={statusMenu.position}
          onClose={() => setStatusMenu(null)}
          onChange={handleStatusChange}
        />
      )}
    </div>
  );
}
