import { useState, useEffect, useMemo, useCallback } from "react";
import { Plus, X, Check } from "lucide-react";
import { toast } from "sonner";
import { handleApiError } from "../utils/errorHandler";
import { assignmentsService, type Assignment as ApiAssignment } from "../services/assignmentsService";
import { promotersService } from "../services/promotersService";
import { salonsService } from "../services/salonsService";

type AssignmentStatus = "Completed" | "Synced" | "Assigned" | "Failed";

interface Assignment {
  salon: string;
  status: AssignmentStatus;
  assignmentId: string;
}

interface PromoterActivity {
  userId: string;
  name: string;
  initials: string;
  color: string;
  visitsToday: number;
  assigned: number;
  done: number;
  assignments: Assignment[];
}

const AVATAR_COLORS = ["#e91e63", "#4caf50", "#ff9800", "#9c27b0", "#2196f3", "#00bcd4", "#ff5722", "#607d8b"];

const statusConfig: Record<AssignmentStatus, { color: string; bg: string; dot: string }> = {
  Completed: { color: "#4caf50", bg: "#e8f5e9", dot: "#4caf50" },
  Synced: { color: "#4caf50", bg: "#e8f5e9", dot: "#4caf50" },
  Assigned: { color: "#ff9800", bg: "#fff3e0", dot: "#ff9800" },
  Failed: { color: "#f44336", bg: "#ffebee", dot: "#f44336" },
};

function mapStatus(s: string | null): AssignmentStatus {
  if (!s) return "Assigned";
  const lower = s.toLowerCase();
  if (lower === "completed") return "Completed";
  if (lower === "synced") return "Synced";
  if (lower === "failed") return "Failed";
  return "Assigned";
}

export default function AssignmentsPage() {
  const [showForm, setShowForm] = useState(false);
  const [selectedSalonIds, setSelectedSalonIds] = useState<string[]>([]);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [assignments, setAssignments] = useState<ApiAssignment[]>([]);
  const [promoterList, setPromoterList] = useState<{ id: string; name: string }[]>([]);
  const [salonList, setSalonList] = useState<{ id: string; name: string }[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState(() => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }));
  const [salonSearch, setSalonSearch] = useState("");

  const loadAssignments = useCallback(() => {
    setLoadError(null);
    assignmentsService.getByDate(selectedDate).then((r) => setAssignments(r.data)).catch((e) => { handleApiError(e, "Failed to load assignments"); setLoadError("Failed to load assignments. Click to retry."); });
  }, [selectedDate]);

  useEffect(() => {
    loadAssignments();
  }, [loadAssignments]);

  useEffect(() => {
    promotersService.getAll().then((r) =>
      setPromoterList(r.data.map((p) => ({ id: p.id, name: p.name })))
    ).catch((e) => handleApiError(e, "Failed to load promoters"));
    salonsService.getAll().then((r) =>
      setSalonList(r.data.map((s) => ({ id: s.id, name: s.name })))
    ).catch((e) => handleApiError(e, "Failed to load salons"));
  }, []);

  // Group assignments by promoter
  const promoterActivities = useMemo((): PromoterActivity[] => {
    const map = new Map<string, { userId: string; userName: string; items: ApiAssignment[] }>();
    for (const a of assignments) {
      if (!map.has(a.userId)) map.set(a.userId, { userId: a.userId, userName: a.userName ?? a.userId, items: [] });
      map.get(a.userId)!.items.push(a);
    }
    return Array.from(map.values()).map(({ userId, userName, items }, idx) => {
      const initials = (userName || "?").split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
      const done = items.filter((i) => i.status === "completed" || i.status === "synced").length;
      const assigned = items.filter((i) => !i.status || i.status === "assigned").length;
      return {
        userId,
        name: userName,
        initials,
        color: AVATAR_COLORS[idx % AVATAR_COLORS.length],
        visitsToday: items.length,
        assigned,
        done,
        assignments: items.map((i) => ({
          salon: i.salonName,
          status: mapStatus(i.status),
          assignmentId: i.id,
        })),
      };
    });
  }, [assignments]);

  const isToday = selectedDate === new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const dateLabel = isToday ? "Today" : new Date(selectedDate + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" });

  const stats = [
    { label: `Total Visits ${dateLabel}`, value: String(assignments.length || "0"), color: "#e91e63" },
    { label: "Assigned", value: String(assignments.filter((a) => !a.status || a.status === "assigned").length), color: "#ff9800" },
    { label: "In Progress", value: String(assignments.filter((a) => a.status === "in_progress").length), color: "#2196f3" },
    { label: "Completed", value: String(assignments.filter((a) => a.status === "completed" || a.status === "synced").length), color: "#4caf50" },
  ];

  const handleAssign = async () => {
    if (!selectedSalonIds.length || !selectedUserId || submitting) return;
    setSubmitting(true);
    try {
      const res = await assignmentsService.create({ userId: selectedUserId, salonIds: selectedSalonIds, date: selectedDate });
      const inserted = res.data?.inserted ?? selectedSalonIds.length;
      toast.success(`${inserted} salon${inserted !== 1 ? "s" : ""} assigned`);
      setSelectedSalonIds([]);
      setSalonSearch("");
      setSelectedUserId("");
      setShowForm(false);
      loadAssignments();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Failed to assign");
    } finally {
      setSubmitting(false);
    }
  };

  const toggleSalon = (id: string) => {
    setSelectedSalonIds((prev) => prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]);
  };

  const filteredSalons = useMemo(() => {
    if (!salonSearch) return salonList;
    const q = salonSearch.toLowerCase();
    return salonList.filter((s) => s.name.toLowerCase().includes(q));
  }, [salonList, salonSearch]);

  return (
    <div className="flex flex-col gap-5">
      {loadError && (
        <button
          onClick={loadAssignments}
          className="flex items-center justify-center gap-2 py-3 bg-red-50 text-red-600 text-[13px] rounded-[10px] hover:bg-red-100 transition-colors cursor-pointer"
        >
          {loadError}
        </button>
      )}

      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-[22px] text-[#212121] tracking-[-0.5px]">Visit Assignment</h1>
          <p className="text-[13px] text-[#9e9e9e] mt-0.5">Assign salon visits to promoters</p>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="px-3 py-2 bg-white border border-[#e0e0e0] rounded-[8px] text-[13px] text-[#424242] cursor-pointer"
          />
          <button
            onClick={() => setShowForm(!showForm)}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-[8px] text-[13px] cursor-pointer transition-colors ${
              showForm
                ? "bg-white border border-[#e0e0e0] text-[#424242] hover:bg-[#fafafa]"
                : "bg-[#e91e63] text-white hover:bg-[#d81b60] shadow-[0_2px_8px_rgba(233,30,99,0.2)]"
            }`}
          >
            {showForm ? <X className="size-4" /> : <Plus className="size-4" />}
            {showForm ? "Cancel" : "Assign Visit"}
          </button>
        </div>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((s) => (
          <div key={s.label} className="bg-white rounded-[12px] border border-[#f0f0f0] p-4">
            <p className="text-[28px] tracking-[-1px]" style={{ color: s.color }}>{s.value}</p>
            <p className="text-[12px] text-[#9e9e9e] mt-1">{s.label}</p>
          </div>
        ))}
      </div>

      {/* New Assignment Form */}
      {showForm && (
        <div className="bg-white rounded-[12px] border border-[#f0f0f0] p-5">
          <h3 className="text-[15px] text-[#212121] tracking-[-0.2px] mb-4">New Assignment</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
            {/* Multi-salon selector */}
            <div>
              <label className="text-[12px] text-[#757575] mb-1.5 block">
                Select Salons {selectedSalonIds.length > 0 && <span className="text-[#e91e63]">({selectedSalonIds.length} selected)</span>}
              </label>
              <input
                type="text"
                placeholder="Search salons..."
                value={salonSearch}
                onChange={(e) => setSalonSearch(e.target.value)}
                className="w-full bg-white border border-[#e0e0e0] rounded-[8px] px-3.5 py-2.5 text-[13px] text-[#424242] outline-none focus:border-[#e91e63] mb-2"
              />
              <div className="border border-[#e0e0e0] rounded-[8px] max-h-[180px] overflow-y-auto">
                {filteredSalons.length === 0 ? (
                  <p className="text-[12px] text-[#bdbdbd] text-center py-3">No salons found</p>
                ) : (
                  filteredSalons.map((s) => {
                    const checked = selectedSalonIds.includes(s.id);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => toggleSalon(s.id)}
                        className={`w-full flex items-center gap-2.5 px-3 py-2 text-left text-[13px] hover:bg-[#fafafa] cursor-pointer transition-colors border-b border-[#f8f8f8] last:border-0 ${
                          checked ? "bg-[#fce4ec]" : ""
                        }`}
                      >
                        <span className={`size-4 rounded-[4px] border flex items-center justify-center shrink-0 ${
                          checked ? "bg-[#e91e63] border-[#e91e63]" : "border-[#d0d0d0]"
                        }`}>
                          {checked && <Check className="size-3 text-white" />}
                        </span>
                        <span className="text-[#424242] truncate">{s.name}</span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
            {/* Promoter selector */}
            <div>
              <label className="text-[12px] text-[#757575] mb-1.5 block">Select Promoter</label>
              <select
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                className="w-full bg-white border border-[#e0e0e0] rounded-[8px] px-3.5 py-2.5 text-[13px] text-[#424242] outline-none focus:border-[#e91e63] cursor-pointer appearance-none"
              >
                <option value="">Choose a promoter...</option>
                {promoterList.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
              {selectedSalonIds.length > 0 && selectedUserId && (
                <p className="text-[12px] text-[#757575] mt-2">
                  Assigning <span className="text-[#e91e63]">{selectedSalonIds.length} salon{selectedSalonIds.length !== 1 ? "s" : ""}</span> to{" "}
                  <span className="text-[#212121]">{promoterList.find((p) => p.id === selectedUserId)?.name}</span> for{" "}
                  <span className="text-[#212121]">{new Date(selectedDate + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span>
                </p>
              )}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              onClick={() => setShowForm(false)}
              className="px-4 py-2 bg-white border border-[#e0e0e0] rounded-[8px] text-[13px] text-[#424242] hover:bg-[#fafafa] cursor-pointer transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleAssign}
              disabled={submitting || !selectedSalonIds.length || !selectedUserId}
              className="flex items-center gap-2 px-4 py-2 bg-[#e91e63] rounded-[8px] text-[13px] text-white hover:bg-[#d81b60] cursor-pointer transition-colors shadow-[0_2px_8px_rgba(233,30,99,0.2)] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <ClipboardIcon />
              {submitting ? "Assigning…" : `Assign${selectedSalonIds.length > 1 ? ` (${selectedSalonIds.length})` : ""}`}
            </button>
          </div>
        </div>
      )}

      {/* Promoter Activity */}
      <div>
        <h3 className="text-[15px] text-[#212121] tracking-[-0.2px] mb-3">Promoter Activity</h3>
        <div className="space-y-4">
          {promoterActivities.map((p) => (
            <div key={p.userId} className="bg-white rounded-[12px] border border-[#f0f0f0] overflow-hidden">
              {/* Promoter header */}
              <div className="flex items-center justify-between p-4 border-b border-[#f5f5f5]">
                <div className="flex items-center gap-3">
                  <div
                    className="size-8 rounded-full flex items-center justify-center text-white text-[11px]"
                    style={{ backgroundColor: p.color }}
                  >
                    {p.initials}
                  </div>
                  <div>
                    <p className="text-[14px] text-[#212121]">{p.name}</p>
                    <p className="text-[11px] text-[#9e9e9e]">{p.visitsToday} visits today</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 text-[11px] px-2 py-1 rounded-full bg-[#fff3e0] text-[#ff9800]">
                    <span className="size-1.5 rounded-full bg-[#ff9800]" />
                    {p.assigned} Assigned
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] px-2 py-1 rounded-full bg-[#e8f5e9] text-[#4caf50]">
                    <span className="size-1.5 rounded-full bg-[#4caf50]" />
                    {p.done} Done
                  </span>
                </div>
              </div>

              {/* Assignment list */}
              <div>
                {p.assignments.map((a) => {
                  const sc = statusConfig[a.status];
                  return (
                    <div
                      key={a.assignmentId}
                      className="flex items-center justify-between px-4 py-3 border-b border-[#f8f8f8] last:border-0"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="size-2 rounded-full bg-[#e0e0e0]" />
                        <span className="text-[13px] text-[#616161]">{a.salon}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className="inline-flex items-center gap-1 text-[11px] px-2 py-1 rounded-full"
                          style={{ backgroundColor: sc.bg, color: sc.color }}
                        >
                          <span className="size-1.5 rounded-full" style={{ backgroundColor: sc.dot }} />
                          {a.status}
                        </span>
                        <button
                          onClick={() => {
                            if (window.confirm('Remove this assignment?')) {
                              assignmentsService.delete(a.assignmentId)
                                .then(() => loadAssignments())
                                .catch((e) => handleApiError(e, "Failed to remove assignment"));
                            }
                          }}
                          className="text-[#bdbdbd] hover:text-[#f44336] cursor-pointer p-1 transition-colors"
                          title="Remove assignment"
                        >
                          <X className="size-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function ClipboardIcon() {
  return (
    <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <rect x="9" y="2" width="6" height="4" rx="1" />
      <path d="M9 2H7a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2h-2" />
    </svg>
  );
}