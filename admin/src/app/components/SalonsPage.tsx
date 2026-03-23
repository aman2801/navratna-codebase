import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { handleApiError } from "../utils/errorHandler";
import { salonsService, type AdminSalon } from "../services/salonsService";
import { promotersService, type Promoter } from "../services/promotersService";
import { api } from "../services/api";
import PlacesAutocomplete, { type PlaceResult } from "./PlacesAutocomplete";
import {
  Search,
  Plus,
  ChevronDown,
  MapPin,
  Phone,
  User,
  Pencil,
  Trash2,
  X,
  ToggleLeft,
  ToggleRight,
  Store,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Download,
  List,
  BarChart2,
  PauseCircle,
  Globe,
} from "lucide-react";
import LocationMap, { type MapMarker } from "./LocationMap";
import { parseCoords } from "../utils/geo";

/* ==================== TYPES ==================== */

interface Salon {
  id: string;
  name: string;
  ownerName: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  pinCode: string;
  salonType: string;
  gpsCoords: string;
  status: "Active" | "Inactive";
  totalVisits: number;
  lastVisit: string;
  addedOn: string;
  assignedPromoter: string;
  assignedPromoterId: string;
}

interface SalonFormData {
  name: string;
  ownerName: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  pinCode: string;
  salonType: string[];
  gpsCoords: string;
  assignedPromoterId: string;
}

const EMPTY_FORM: SalonFormData = {
  name: "", ownerName: "", phone: "", email: "",
  address: "", city: "", pinCode: "", salonType: [], gpsCoords: "", assignedPromoterId: "",
};

const DEFAULT_SALON_TYPES = ['Hair Salon', 'Beauty Parlour', 'Unisex Salon', 'Spa & Salon', 'Barber Shop'];

/* ==================== API MAPPING ==================== */

function mapApiSalon(s: AdminSalon): Salon {
  return {
    id: s.id,
    name: s.name,
    ownerName: s.ownerName || "—",
    phone: s.phone || "—",
    email: s.email || "",
    address: s.address,
    city: s.city || "",
    pinCode: s.pinCode || "",
    salonType: s.salonType || "",
    gpsCoords: s.gpsCoords || "",
    status: s.isActive !== false ? "Active" : "Inactive",
    totalVisits: 0,
    lastVisit: "—",
    addedOn: new Date(s.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }),
    assignedPromoter: s.assignedPromoterName || "",
    assignedPromoterId: s.assignedPromoterId || "",
  };
}

const filterTabs = ["All", "Active", "Inactive"] as const;

/* ==================== ADD / EDIT MODAL ==================== */

type EntryMode = "search" | "manual";

function SalonModal({
  mode,
  initial,
  initialEntryMode = "search",
  promoters,
  salonTypes,
  onSave,
  onClose,
}: {
  mode: "add" | "edit";
  initial?: SalonFormData;
  initialEntryMode?: EntryMode;
  promoters: { id: string; name: string }[];
  salonTypes: string[];
  onSave: (data: SalonFormData) => void;
  onClose: () => void;
}) {
  const [entryMode, setEntryMode] = useState<EntryMode>(initialEntryMode);
  const [form, setForm] = useState<SalonFormData>(initial ?? EMPTY_FORM);
  const [errors, setErrors] = useState<Partial<Record<keyof SalonFormData, boolean>>>({});

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [onClose]);

  const handleSave = () => {
    const newErrors: Partial<Record<keyof SalonFormData, boolean>> = {};
    if (!form.name.trim()) newErrors.name = true;
    if (!form.ownerName.trim()) newErrors.ownerName = true;
    if (!form.phone.trim() || form.phone.length !== 10) newErrors.phone = true;
    if (!form.address.trim()) newErrors.address = true;
    if (form.pinCode && form.pinCode.length !== 6) newErrors.pinCode = true;
    if (Object.keys(newErrors).length) { setErrors(newErrors); return; }
    onSave(form);
  };

  const set = (key: Exclude<keyof SalonFormData, "salonType">, value: string) => {
    if (key === "phone" || key === "pinCode") value = value.replace(/\D/g, "");
    if (key === "phone") value = value.slice(0, 10);
    if (key === "pinCode") value = value.slice(0, 6);
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: false }));
  };

  const toggleSalonType = (type: string) => {
    setForm((prev) => ({
      ...prev,
      salonType: prev.salonType.includes(type)
        ? prev.salonType.filter((t) => t !== type)
        : [...prev.salonType, type],
    }));
  };

  const handlePlaceSelect = (place: PlaceResult) => {
    setForm((prev) => ({
      ...prev,
      name: place.name || prev.name,
      address: place.address || prev.address,
      city: place.city || prev.city,
      gpsCoords: place.gpsCoords || prev.gpsCoords,
      pinCode: place.pinCode || prev.pinCode,
      phone: place.phone ? place.phone.replace(/\D/g, "").slice(0, 10) : prev.phone,
    }));
  };

  const textFields: { key: Exclude<keyof SalonFormData, "salonType">; label: string; placeholder: string; required?: boolean; hint?: string }[] = [
    { key: "name",      label: "Salon Name",       placeholder: "e.g. Radha Beauty Salon",  required: true },
    { key: "ownerName", label: "Owner Name",        placeholder: "e.g. Radha Devi",          required: true },
    { key: "phone",     label: "Phone Number",      placeholder: "10-digit mobile number",   required: true, hint: "10 digits" },
    { key: "email",     label: "Email",             placeholder: "owner@example.com" },
    { key: "address",   label: "Address",           placeholder: "Shop / Building address",  required: true },
    { key: "city",      label: "City",              placeholder: "e.g. Delhi" },
    { key: "pinCode",   label: "PIN Code",          placeholder: "6-digit PIN",              hint: "6 digits" },
    { key: "gpsCoords", label: "GPS Coordinates",   placeholder: "e.g. 28.6139, 77.2090" },
  ];

  return (
    <div className="fixed inset-0 bg-black/40 z-[70] flex items-center justify-center p-4">
      <div className="bg-white rounded-[14px] w-[560px] max-w-full shadow-[0_8px_40px_rgba(0,0,0,0.12)] max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-5 pb-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="size-9 rounded-[8px] bg-[#fce4ec] flex items-center justify-center">
              <Store className="size-[18px] text-[#e91e63]" />
            </div>
            <h3 className="text-[16px] text-[#212121] tracking-[-0.3px]">
              {mode === "add" ? "Add Salon" : "Edit Salon"}
            </h3>
          </div>
          <button onClick={onClose} className="text-[#bdbdbd] hover:text-[#616161] cursor-pointer">
            <X className="size-5" />
          </button>
        </div>

        {/* Mode Toggle */}
        <div className="px-6 pb-3 shrink-0">
          <div className="flex items-center gap-1 p-1 bg-[#f5f5f5] rounded-[8px]">
            <button
              type="button"
              onClick={() => setEntryMode("search")}
              className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-[6px] text-[12px] font-medium transition-all cursor-pointer ${
                entryMode === "search"
                  ? "bg-white text-[#e91e63] shadow-sm"
                  : "text-[#9e9e9e] hover:text-[#424242]"
              }`}
            >
              <Globe className="size-3.5" />
              Search Google Maps
            </button>
            <button
              type="button"
              onClick={() => setEntryMode("manual")}
              className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-[6px] text-[12px] font-medium transition-all cursor-pointer ${
                entryMode === "manual"
                  ? "bg-white text-[#e91e63] shadow-sm"
                  : "text-[#9e9e9e] hover:text-[#424242]"
              }`}
            >
              <Pencil className="size-3.5" />
              Enter Manually
            </button>
          </div>
        </div>

        {/* Form */}
        <div className="px-6 pb-2 space-y-3.5 overflow-y-auto flex-1">
          {/* Google Places Search (search mode only) */}
          {entryMode === "search" && (
            <div>
              <label className="text-[13px] text-[#424242] mb-1.5 block">
                Search Salon <span className="text-[#e91e63]">*</span>
              </label>
              <PlacesAutocomplete onPlaceSelect={handlePlaceSelect} />
              <p className="text-[11px] text-[#9e9e9e] mt-1">
                Select a business to auto-fill the fields below. You can edit any field after.
              </p>
            </div>
          )}

          {/* All editable fields (always shown) */}
          {textFields.map((f) => (
            <div key={f.key}>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[13px] text-[#424242]">
                  {f.label} {f.required && <span className="text-[#e91e63]">*</span>}
                </label>
                {f.hint && <span className="text-[11px] text-[#9e9e9e]">{f.hint}</span>}
              </div>
              <input
                type="text"
                inputMode={(f.key === "phone" || f.key === "pinCode") ? "numeric" : "text"}
                placeholder={f.placeholder}
                value={form[f.key]}
                onChange={(e) => set(f.key, e.target.value)}
                className={`w-full border rounded-[8px] px-3.5 py-2.5 text-[14px] text-[#212121] placeholder:text-[#bdbdbd] outline-none transition-colors ${
                  errors[f.key] ? "border-[#f44336] focus:border-[#f44336]" : "border-[#e0e0e0] focus:border-[#e91e63]"
                }`}
              />
              {errors[f.key] && (
                <span className="text-[11px] text-[#f44336] mt-0.5 block">
                  {f.key === "phone" ? "Enter a valid 10-digit number" : f.key === "pinCode" ? "PIN code must be exactly 6 digits" : "This field is required"}
                </span>
              )}
            </div>
          ))}

          {/* Salon Type (multi-select) */}
          <div>
            <label className="text-[13px] text-[#424242] mb-2 block">Salon Type</label>
            <div className="grid grid-cols-2 gap-2">
              {salonTypes.map((t) => {
                const checked = form.salonType.includes(t);
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => toggleSalonType(t)}
                    className={`flex items-center gap-2 px-3 py-2 rounded-[8px] border text-[13px] text-left transition-colors cursor-pointer ${
                      checked
                        ? "border-[#e91e63] bg-[#fce4ec] text-[#e91e63]"
                        : "border-[#e0e0e0] bg-white text-[#424242] hover:bg-[#fafafa]"
                    }`}
                  >
                    <span className={`size-4 rounded shrink-0 border flex items-center justify-center transition-colors ${checked ? "bg-[#e91e63] border-[#e91e63]" : "border-[#d0d0d0]"}`}>
                      {checked && <svg className="size-2.5 text-white" viewBox="0 0 12 12" fill="none"><path d="M2 6l3 3 5-5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>}
                    </span>
                    {t}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Assigned Promoter */}
          <div>
            <label className="text-[13px] text-[#424242] mb-1.5 block">Assigned Promoter</label>
            <div className="relative">
              <select
                value={form.assignedPromoterId}
                onChange={(e) => set("assignedPromoterId", e.target.value)}
                className="w-full border border-[#e0e0e0] rounded-[8px] px-3.5 py-2.5 text-[14px] text-[#212121] outline-none focus:border-[#e91e63] transition-colors appearance-none bg-white cursor-pointer"
              >
                <option value="">Unassigned</option>
                {promoters.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
              <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 size-4 text-[#9e9e9e] pointer-events-none" />
            </div>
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
            className="flex items-center gap-2 px-5 py-2.5 bg-[#e91e63] rounded-[8px] text-[13px] text-white hover:bg-[#d81b60] cursor-pointer transition-colors shadow-[0_2px_8px_rgba(233,30,99,0.2)]"
          >
            {mode === "add" ? <><Plus className="size-4" /> Add Salon</> : <><CheckCircle className="size-4" /> Save Changes</>}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ==================== DELETE CONFIRM ==================== */

function DeleteConfirm({ salonName, onConfirm, onCancel }: { salonName: string; onConfirm: () => void; onCancel: () => void }) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onCancel(); };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [onCancel]);

  return (
    <div className="fixed inset-0 bg-black/40 z-[70] flex items-center justify-center p-4">
      <div className="bg-white rounded-[14px] w-[400px] max-w-full shadow-[0_8px_40px_rgba(0,0,0,0.12)] p-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="size-10 rounded-full bg-[#ffebee] flex items-center justify-center">
            <AlertTriangle className="size-5 text-[#f44336]" />
          </div>
          <div>
            <h3 className="text-[16px] text-[#212121] tracking-[-0.3px]">Delete Salon</h3>
            <p className="text-[12px] text-[#9e9e9e]">This action cannot be undone</p>
          </div>
        </div>
        <p className="text-[14px] text-[#424242] mb-6">
          Are you sure you want to delete <span className="text-[#212121]">"{salonName}"</span>? All associated data will be permanently removed.
        </p>
        <div className="flex items-center justify-end gap-3">
          <button onClick={onCancel} className="px-5 py-2.5 bg-white border border-[#e0e0e0] rounded-[8px] text-[13px] text-[#616161] hover:bg-[#fafafa] cursor-pointer transition-colors">
            Cancel
          </button>
          <button onClick={onConfirm} className="flex items-center gap-2 px-5 py-2.5 bg-[#f44336] rounded-[8px] text-[13px] text-white hover:bg-[#e53935] cursor-pointer transition-colors">
            <Trash2 className="size-4" />
            Delete
          </button>
        </div>
      </div>
    </div>
  );
}

/* ==================== ACTION MENU ==================== */

function ActionMenu({
  salon, anchorEl, onClose, onEdit, onToggleStatus, onDelete,
}: {
  salon: Salon; anchorEl: { top: number; left: number };
  onClose: () => void; onEdit: () => void; onToggleStatus: () => void; onDelete: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [onClose]);

  const isActive = salon.status === "Active";

  return (
    <div
      ref={ref}
      className="fixed z-[60] bg-white rounded-[10px] border border-[#f0f0f0] shadow-[0_4px_20px_rgba(0,0,0,0.1)] py-1.5 w-[190px]"
      style={{ top: anchorEl.top, left: anchorEl.left }}
    >
      <button onClick={onEdit} className="flex items-center gap-2.5 w-full px-4 py-2 text-[13px] text-[#424242] hover:bg-[#fafafa] cursor-pointer transition-colors">
        <Pencil className="size-4" /> Edit Details
      </button>
      <button onClick={onToggleStatus} className="flex items-center gap-2.5 w-full px-4 py-2 text-[13px] hover:bg-[#fafafa] cursor-pointer transition-colors" style={{ color: isActive ? "#ff9800" : "#4caf50" }}>
        {isActive ? <ToggleLeft className="size-4" /> : <ToggleRight className="size-4" />}
        {isActive ? "Deactivate" : "Activate"}
      </button>
      <div className="border-t border-[#f5f5f5] my-1" />
      <button onClick={onDelete} className="flex items-center gap-2.5 w-full px-4 py-2 text-[13px] text-[#f44336] hover:bg-[#fff5f5] cursor-pointer transition-colors">
        <Trash2 className="size-4" /> Delete Salon
      </button>
    </div>
  );
}

/* ==================== MAIN PAGE ==================== */

export default function SalonsPage() {
  const [salons, setSalons] = useState<Salon[]>([]);
  const [promoters, setPromoters] = useState<{ id: string; name: string }[]>([]);
  const [salonTypes, setSalonTypes] = useState<string[]>(DEFAULT_SALON_TYPES);
  const [visitStats, setVisitStats] = useState<Map<string, { count: number; lastDate: string }>>(new Map());
  const [loadError, setLoadError] = useState<string | null>(null);

  const fetchSalons = useCallback((q?: string) => {
    setLoadError(null);
    salonsService.getAll(q).then((r) => setSalons(r.data.map(mapApiSalon))).catch((e) => { handleApiError(e, "Failed to load salons"); setLoadError("Failed to load salons. Click to retry."); });
  }, []);

  useEffect(() => { fetchSalons(); }, [fetchSalons]);

  useEffect(() => {
    promotersService.getAll().then((r) => setPromoters(r.data.map((p: Promoter) => ({ id: p.id, name: p.name })))).catch((e) => handleApiError(e, "Failed to load promoters"));
    salonsService.getStats().then((r) => {
      const map = new Map<string, { count: number; lastDate: string }>();
      for (const s of r.data) {
        map.set(s.salonId, { count: s.totalVisits, lastDate: s.lastVisitDate ?? "" });
      }
      setVisitStats(map);
    }).catch((e) => handleApiError(e, "Failed to load salon stats"));
    // Fetch salon types from config
    api.get('/admin/config').then((r: any) => {
      const val = r.data?.salon_types?.value;
      if (val) {
        try { setSalonTypes(JSON.parse(val)); } catch { /* keep defaults */ }
      }
    }).catch((e) => handleApiError(e, "Failed to load salon types"));
  }, []);

  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState<string>("All");
  const [viewMode, setViewMode] = useState<"list" | "map">("list");
  const [modal, setModal] = useState<{ mode: "add" | "edit"; salon?: Salon } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Salon | null>(null);
  const [actionMenu, setActionMenu] = useState<{ salon: Salon; position: { top: number; left: number } } | null>(null);

  const enrichedSalons = useMemo(() => salons.map((s) => {
    const vs = visitStats.get(s.id);
    if (!vs) return s;
    const lastVisitFormatted = vs.lastDate
      ? new Date(vs.lastDate + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
      : "—";
    return { ...s, totalVisits: vs.count, lastVisit: lastVisitFormatted };
  }), [salons, visitStats]);

  const filtered = enrichedSalons.filter((s) => {
    if (activeFilter !== "All" && s.status !== activeFilter) return false;
    if (search) {
      const q = search.toLowerCase();
      return (
        s.name.toLowerCase().includes(q) ||
        s.ownerName.toLowerCase().includes(q) ||
        s.pinCode.toLowerCase().includes(q) ||
        s.city.toLowerCase().includes(q) ||
        s.salonType.toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const filterCounts: Record<string, number> = {
    All: enrichedSalons.length,
    Active: enrichedSalons.filter((s) => s.status === "Active").length,
    Inactive: enrichedSalons.filter((s) => s.status === "Inactive").length,
  };

  const stats = [
    { label: "Total Salons", value: String(enrichedSalons.length), color: "#e91e63", icon: Store, iconBg: "#fce4ec", iconColor: "#e91e63" },
    { label: "Active", value: String(filterCounts.Active), color: "#4caf50", icon: CheckCircle, iconBg: "#e8f5e9", iconColor: "#4caf50" },
    { label: "Inactive", value: String(filterCounts.Inactive), color: "#ff9800", icon: PauseCircle, iconBg: "#fff3e0", iconColor: "#ff9800" },
    { label: "Total Visits", value: String(enrichedSalons.reduce((s, x) => s + x.totalVisits, 0) || "…"), color: "#2196f3", icon: BarChart2, iconBg: "#e3f2fd", iconColor: "#2196f3" },
  ];

  /* ---------- handlers ---------- */

  const buildPayload = (data: SalonFormData) => ({
    name: data.name,
    address: data.address,
    ownerName: data.ownerName || undefined,
    phone: data.phone || undefined,
    email: data.email || undefined,
    city: data.city || undefined,
    pinCode: data.pinCode || undefined,
    salonType: data.salonType.length ? data.salonType.join(',') : undefined,
    gpsCoords: data.gpsCoords || undefined,
    assignedPromoterId: data.assignedPromoterId || null,
  });

  const handleAdd = (data: SalonFormData) => {
    salonsService.create(buildPayload(data))
      .then((r) => { setSalons((prev) => [mapApiSalon(r.data), ...prev]); setModal(null); })
      .catch((e) => handleApiError(e, "Failed to add salon"));
  };

  const handleEdit = (data: SalonFormData) => {
    if (!modal?.salon) return;
    const id = modal.salon.id;
    salonsService.update(id, buildPayload(data))
      .then((r) => {
        setSalons((prev) => prev.map((s) => (s.id === id ? { ...s, ...mapApiSalon(r.data) } : s)));
        setModal(null);
      })
      .catch((e) => handleApiError(e, "Failed to update salon"));
  };

  const handleToggleStatus = (id: string) => {
    const salon = salons.find((s) => s.id === id);
    if (!salon) return;
    const newActive = salon.status !== "Active";
    salonsService.setStatus(id, newActive)
      .then(() => { setSalons((prev) => prev.map((s) => (s.id === id ? { ...s, status: newActive ? "Active" : "Inactive" } : s))); })
      .catch((e) => handleApiError(e, "Failed to update salon status"));
    setActionMenu(null);
  };

  const handleDelete = () => {
    if (!deleteTarget) return;
    const id = deleteTarget.id;
    salonsService.delete(id)
      .then(() => setSalons((prev) => prev.filter((s) => s.id !== id)))
      .catch((e) => handleApiError(e, "Failed to delete salon"));
    setDeleteTarget(null);
    setActionMenu(null);
  };

  const openAction = (e: React.MouseEvent, salon: Salon) => {
    e.stopPropagation();
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setActionMenu({ salon, position: { top: rect.bottom + 4, left: Math.min(rect.left, window.innerWidth - 210) } });
  };

  const editInitial = (salon: Salon): SalonFormData => ({
    name: salon.name === "—" ? "" : salon.name,
    ownerName: salon.ownerName === "—" ? "" : salon.ownerName,
    phone: salon.phone === "—" ? "" : salon.phone,
    email: salon.email,
    address: salon.address,
    city: salon.city,
    pinCode: salon.pinCode,
    salonType: salon.salonType ? salon.salonType.split(",").map((s) => s.trim()).filter(Boolean) : [],
    gpsCoords: salon.gpsCoords,
    assignedPromoterId: salon.assignedPromoterId,
  });

  return (
    <div className="flex flex-col gap-5">
      {loadError && (
        <button
          onClick={() => fetchSalons()}
          className="flex items-center justify-center gap-2 py-3 bg-red-50 text-red-600 text-[13px] rounded-[10px] hover:bg-red-100 transition-colors cursor-pointer"
        >
          {loadError}
        </button>
      )}

      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-[22px] text-[#212121] tracking-[-0.5px]">Salons</h1>
          <p className="text-[13px] text-[#9e9e9e] mt-0.5">
            {salons.length} salons · {filterCounts.Active} active
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              const csvVal = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
              const headers = ['Name', 'Owner Name', 'Phone', 'Address', 'Pin Code', 'Salon Type', 'Status'];
              const rows = filtered.map((s) => [
                csvVal(s.name), csvVal(s.ownerName), csvVal(s.phone), csvVal(s.address), csvVal(s.pinCode), csvVal(s.salonType), csvVal(s.status),
              ].join(','));
              const blob = new Blob([headers.join(',') + '\n' + rows.join('\n')], { type: 'text/csv' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `salons_export_${new Date().toISOString().split('T')[0]}.csv`;
              a.click();
              URL.revokeObjectURL(url);
            }}
            className="flex items-center gap-2 px-3.5 py-2 bg-white border border-[#e0e0e0] rounded-[8px] text-[13px] text-[#424242] hover:bg-[#fafafa] cursor-pointer transition-colors"
          >
            <Download className="size-4 text-[#757575]" />
            Export
          </button>
          <button
            onClick={() => setModal({ mode: "add" })}
            className="flex items-center gap-2 px-3.5 py-2 bg-[#e91e63] rounded-[8px] text-[13px] text-white hover:bg-[#d81b60] cursor-pointer transition-colors shadow-[0_2px_8px_rgba(233,30,99,0.2)]"
          >
            <Plus className="size-4" />
            Add Salon
          </button>
        </div>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((s) => (
          <div key={s.label} className="bg-white rounded-[12px] border border-[#f0f0f0] p-4 flex items-start justify-between">
            <div>
              <div className="size-8 rounded-[8px] flex items-center justify-center mb-3" style={{ backgroundColor: s.iconBg }}>
                <s.icon className="size-[16px]" style={{ color: s.iconColor }} />
              </div>
              <p className="text-[28px] tracking-[-1px]" style={{ color: s.color }}>{s.value}</p>
              <p className="text-[12px] text-[#9e9e9e] mt-0.5">{s.label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Filters + View Toggle */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          {filterTabs.map((f) => (
            <button
              key={f}
              onClick={() => setActiveFilter(f)}
              className={`px-3 py-1.5 rounded-full text-[12px] cursor-pointer transition-colors ${
                activeFilter === f ? "bg-[#e91e63] text-white" : "bg-white border border-[#e0e0e0] text-[#616161] hover:bg-[#fafafa]"
              }`}
            >
              {f} <span className={activeFilter === f ? "text-white/80" : "text-[#9e9e9e]"}>{filterCounts[f]}</span>
            </button>
          ))}
        </div>
        <button
          onClick={() => setViewMode(v => v === "list" ? "map" : "list")}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-[#e0e0e0] rounded-full text-[12px] text-[#616161] hover:bg-[#fafafa] cursor-pointer transition-colors"
        >
          {viewMode === "list" ? <><MapPin className="size-3.5 text-[#9e9e9e]" /> Map View</> : <><List className="size-3.5 text-[#9e9e9e]" /> List View</>}
        </button>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-[#bdbdbd]" />
        <input
          type="text"
          placeholder="Search by name, owner, city, PIN, or type..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full bg-white border border-[#eee] rounded-[8px] pl-10 pr-4 py-2 text-[13px] text-[#424242] placeholder:text-[#bdbdbd] outline-none focus:border-[#e91e63] transition-colors"
        />
      </div>

      {/* Map View */}
      {viewMode === "map" && (() => {
        const salonMapMarkers: MapMarker[] = filtered
          .map((s): MapMarker | null => {
            const coords = parseCoords(s.gpsCoords);
            if (!coords) return null;
            return {
              position: coords,
              color: s.status === "Active" ? "green" : "grey",
              title: s.name,
              infoContent: `<strong>${s.name}</strong><br/>Owner: ${s.ownerName}<br/>${s.city ? s.city + '<br/>' : ''}Address: ${s.address || '—'}<br/><span style="color:${s.status === 'Active' ? '#4caf50' : '#9e9e9e'}">${s.status}</span>`,
            };
          })
          .filter((m): m is MapMarker => m !== null);
        return (
          <div className="bg-white rounded-[12px] border border-[#f0f0f0] p-5">
            <div className="flex items-center justify-between mb-3">
              <p className="text-[13px] text-[#9e9e9e]">
                {salonMapMarkers.length} of {filtered.length} salons with GPS coordinates
              </p>
              <div className="flex items-center gap-3 text-[11px] text-[#757575]">
                <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-[#4caf50] inline-block" /> Active</span>
                <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-[#9e9e9e] inline-block" /> Inactive</span>
              </div>
            </div>
            <LocationMap markers={salonMapMarkers} height={500} />
          </div>
        );
      })()}

      {/* Table */}
      {viewMode === "list" && <div className="bg-white rounded-[12px] border border-[#f0f0f0] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="text-[12px] text-[#9e9e9e] border-b border-[#f5f5f5] bg-[#fafafa]">
                <th className="text-left py-3 px-4">Salon</th>
                <th className="text-left py-3 px-4">Owner</th>
                <th className="text-left py-3 px-4">Location</th>
                <th className="text-left py-3 px-4">Contact</th>
                <th className="text-left py-3 px-4">Promoter</th>
                <th className="text-left py-3 px-4">Visits</th>
                <th className="text-left py-3 px-4">Status</th>
                <th className="text-left py-3 px-4 w-[60px]">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-12 text-[13px] text-[#bdbdbd]">
                    No salons found
                  </td>
                </tr>
              ) : (
                filtered.map((s) => (
                  <tr key={s.id} className="border-b border-[#f8f8f8] last:border-0 hover:bg-[#fafafa] transition-colors">
                    {/* Salon */}
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <div className="size-8 rounded-[8px] bg-[#fce4ec] flex items-center justify-center shrink-0">
                          <Store className="size-4 text-[#e91e63]" />
                        </div>
                        <div>
                          <p className="text-[13px] text-[#424242] whitespace-nowrap">{s.name}</p>
                          <p className="text-[11px] text-[#bdbdbd]">{s.addedOn}</p>
                        </div>
                      </div>
                    </td>
                    {/* Owner */}
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1.5">
                        <User className="size-3 text-[#bdbdbd]" />
                        <span className="text-[13px] text-[#424242] whitespace-nowrap">{s.ownerName}</span>
                      </div>
                    </td>
                    {/* Location */}
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1.5">
                        <MapPin className="size-3 text-[#bdbdbd]" />
                        <div>
                          <span className="text-[13px] text-[#424242] whitespace-nowrap">{s.city || s.pinCode || "—"}</span>
                          <p className="text-[10px] text-[#bdbdbd]">{s.salonType || ""}</p>
                        </div>
                      </div>
                    </td>
                    {/* Contact */}
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1.5">
                        <Phone className="size-3 text-[#bdbdbd]" />
                        <span className="text-[12px] text-[#757575] whitespace-nowrap">{s.phone}</span>
                      </div>
                    </td>
                    {/* Promoter */}
                    <td className="py-3 px-4 text-[13px] text-[#757575] whitespace-nowrap">
                      {s.assignedPromoter || <span className="text-[#d0d0d0]">Unassigned</span>}
                    </td>
                    {/* Visits */}
                    <td className="py-3 px-4">
                      <div>
                        <span className="text-[13px] text-[#424242]">{s.totalVisits}</span>
                        <p className="text-[10px] text-[#bdbdbd]">{s.lastVisit}</p>
                      </div>
                    </td>
                    {/* Status */}
                    <td className="py-3 px-4">
                      <span
                        className="inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-full"
                        style={{
                          backgroundColor: s.status === "Active" ? "#e8f5e9" : "#fff3e0",
                          color: s.status === "Active" ? "#4caf50" : "#ff9800",
                        }}
                      >
                        {s.status === "Active" ? <CheckCircle className="size-3" /> : <XCircle className="size-3" />}
                        {s.status}
                      </span>
                    </td>
                    {/* Actions */}
                    <td className="py-3 px-4">
                      <button
                        onClick={(e) => openAction(e, s)}
                        className="size-8 flex items-center justify-center rounded-[6px] border border-[#e0e0e0] text-[#757575] hover:bg-[#fafafa] cursor-pointer transition-colors"
                      >
                        <svg className="size-4" viewBox="0 0 16 16" fill="currentColor">
                          <circle cx="8" cy="3" r="1.5" />
                          <circle cx="8" cy="8" r="1.5" />
                          <circle cx="8" cy="13" r="1.5" />
                        </svg>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between px-4 py-3 border-t border-[#f5f5f5] bg-[#fafafa]">
          <span className="text-[12px] text-[#9e9e9e]">
            Showing {filtered.length} of {salons.length} salons
          </span>
        </div>
      </div>}

      {/* ---- Overlays ---- */}

      {actionMenu && (
        <ActionMenu
          salon={actionMenu.salon}
          anchorEl={actionMenu.position}
          onClose={() => setActionMenu(null)}
          onEdit={() => { setModal({ mode: "edit", salon: actionMenu.salon }); setActionMenu(null); }}
          onToggleStatus={() => handleToggleStatus(actionMenu.salon.id)}
          onDelete={() => { setDeleteTarget(actionMenu.salon); setActionMenu(null); }}
        />
      )}

      {modal && (
        <SalonModal
          mode={modal.mode}
          initial={modal.salon ? editInitial(modal.salon) : undefined}
          initialEntryMode={modal.mode === "edit" ? "manual" : "search"}
          promoters={promoters}
          salonTypes={salonTypes}
          onSave={modal.mode === "add" ? handleAdd : handleEdit}
          onClose={() => setModal(null)}
        />
      )}

      {deleteTarget && (
        <DeleteConfirm
          salonName={deleteTarget.name}
          onConfirm={handleDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}
