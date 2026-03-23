import { useState, useEffect, useRef, useCallback } from "react";
import { handleApiError } from "../utils/errorHandler";
import { promotersService, type Promoter } from "../services/promotersService";
import {
  Search,
  Plus,
  ChevronDown,
  Phone,
  Mail,
  Pencil,
  Trash2,
  X,
  ToggleLeft,
  ToggleRight,
  CheckCircle,
  XCircle,
  AlertTriangle,
  KeyRound,
  UserCog,
  MapPin,
  ShieldCheck,
  Eye,
  EyeOff,
  Copy,
  Check,
  PauseCircle,
  Users,
} from "lucide-react";

/* ==================== TYPES ==================== */

interface PromoterAdmin {
  id: string;        // employee_id (display)
  _uuid: string;     // real DB id (for API calls)
  name: string;
  email: string;
  phone: string;
  region: string;
  assignedPromoters: number;
  status: "Active" | "Inactive";
  lastLogin: string;
  addedOn: string;
}

type AdminFormData = Pick<PromoterAdmin, "name" | "email" | "phone" | "region"> & { password: string };

/* ==================== API MAPPING ==================== */

function mapApiAdmin(p: Promoter): PromoterAdmin {
  return {
    id: p.employeeId || p.id,
    _uuid: p.id,
    name: p.name,
    email: p.email || "—",
    phone: p.phone || "—",
    region: p.territory || "—",
    assignedPromoters: 0,
    status: p.isActive ? "Active" : "Inactive",
    lastLogin: "—",
    addedOn: p.createdAt
      ? new Date(p.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
      : "—",
  };
}

const regionOptions = [
  "North Delhi", "South Delhi", "East Delhi & Ghaziabad", "West Delhi",
  "Noida & Greater Noida", "Gurgaon & Faridabad", "Meerut & Agra",
];

const filterTabs = ["All", "Active", "Inactive"] as const;

/* ==================== ADD / EDIT MODAL ==================== */

function AdminModal({
  mode,
  initial,
  onSave,
  onClose,
}: {
  mode: "add" | "edit";
  initial?: AdminFormData;
  onSave: (data: AdminFormData) => void;
  onClose: () => void;
}) {
  const [form, setForm] = useState<AdminFormData>(
    initial ?? { name: "", email: "", phone: "", region: "", password: "" }
  );
  const [errors, setErrors] = useState<Partial<Record<keyof AdminFormData, boolean>>>({});
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [onClose]);

  const handleSave = () => {
    const newErrors: typeof errors = {};
    if (!form.name.trim()) newErrors.name = true;
    if (!form.email.trim()) newErrors.email = true;
    if (!form.phone.trim()) newErrors.phone = true;
    if (!form.region.trim()) newErrors.region = true;
    if (mode === "add" && !form.password.trim()) newErrors.password = true;
    if (Object.keys(newErrors).length) { setErrors(newErrors); return; }
    onSave(form);
  };

  const set = (key: keyof AdminFormData, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: false }));
  };

  const fields: { key: keyof AdminFormData; label: string; placeholder: string; type?: string }[] = [
    { key: "name", label: "Full Name", placeholder: "e.g. Deepak Verma" },
    { key: "email", label: "Email Address", placeholder: "name@navratna.com", type: "email" },
    { key: "phone", label: "Phone Number", placeholder: "+91 XXXXX XXXXX" },
  ];

  return (
    <div className="fixed inset-0 bg-black/40 z-[70] flex items-center justify-center p-4">
      <div className="bg-white rounded-[14px] w-[480px] max-w-full shadow-[0_8px_40px_rgba(0,0,0,0.12)] max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-5 pb-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="size-9 rounded-[8px] bg-[#fce4ec] flex items-center justify-center">
              <UserCog className="size-[18px] text-[#e91e63]" />
            </div>
            <h3 className="text-[16px] text-[#212121] tracking-[-0.3px]">
              {mode === "add" ? "Add Promoter Admin" : "Edit Promoter Admin"}
            </h3>
          </div>
          <button onClick={onClose} className="text-[#bdbdbd] hover:text-[#616161] cursor-pointer">
            <X className="size-5" />
          </button>
        </div>

        {/* Form */}
        <div className="px-6 pb-2 space-y-3.5 overflow-y-auto flex-1">
          {fields.map((f) => (
            <div key={f.key}>
              <label className="text-[13px] text-[#424242] mb-1.5 block">
                {f.label} <span className="text-[#e91e63]">*</span>
              </label>
              <input
                type={f.type ?? "text"}
                placeholder={f.placeholder}
                value={form[f.key]}
                onChange={(e) => set(f.key, e.target.value)}
                className={`w-full border rounded-[8px] px-3.5 py-2.5 text-[14px] text-[#212121] placeholder:text-[#bdbdbd] outline-none transition-colors ${
                  errors[f.key] ? "border-[#f44336] focus:border-[#f44336]" : "border-[#e0e0e0] focus:border-[#e91e63]"
                }`}
              />
              {errors[f.key] && <span className="text-[11px] text-[#f44336] mt-0.5 block">This field is required</span>}
            </div>
          ))}

          {/* Region dropdown */}
          <div>
            <label className="text-[13px] text-[#424242] mb-1.5 block">
              Region <span className="text-[#e91e63]">*</span>
            </label>
            <div className="relative">
              <select
                value={form.region}
                onChange={(e) => set("region", e.target.value)}
                className={`w-full border rounded-[8px] px-3.5 py-2.5 text-[14px] text-[#212121] outline-none transition-colors appearance-none bg-white cursor-pointer ${
                  errors.region ? "border-[#f44336] focus:border-[#f44336]" : "border-[#e0e0e0] focus:border-[#e91e63]"
                }`}
              >
                <option value="">Select region</option>
                {regionOptions.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
              <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 size-4 text-[#9e9e9e] pointer-events-none" />
            </div>
            {errors.region && <span className="text-[11px] text-[#f44336] mt-0.5 block">This field is required</span>}
          </div>

          {/* Password field — only in Add mode */}
          {mode === "add" && (
            <div>
              <label className="text-[13px] text-[#424242] mb-1.5 block">
                Password <span className="text-[#e91e63]">*</span>
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  placeholder="Set a temporary password"
                  value={form.password}
                  onChange={(e) => set("password", e.target.value)}
                  className={`w-full border rounded-[8px] px-3.5 py-2.5 pr-10 text-[14px] text-[#212121] placeholder:text-[#bdbdbd] outline-none transition-colors ${
                    errors.password ? "border-[#f44336] focus:border-[#f44336]" : "border-[#e0e0e0] focus:border-[#e91e63]"
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9e9e9e] hover:text-[#616161] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
              {errors.password && <span className="text-[11px] text-[#f44336] mt-0.5 block">This field is required</span>}
            </div>
          )}

          {mode === "add" && (
            <div className="bg-[#fff3e0] rounded-[8px] px-3.5 py-2.5 flex items-start gap-2">
              <KeyRound className="size-4 text-[#ff9800] mt-0.5 shrink-0" />
              <p className="text-[12px] text-[#e65100]">
                Share this password securely with the new admin. They can change it after their first login.
              </p>
            </div>
          )}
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
            {mode === "add" ? <><Plus className="size-4" /> Add Admin</> : <><CheckCircle className="size-4" /> Save Changes</>}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ==================== DELETE CONFIRM ==================== */

function DeleteConfirm({ adminName, onConfirm, onCancel }: { adminName: string; onConfirm: () => void; onCancel: () => void }) {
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
            <h3 className="text-[16px] text-[#212121] tracking-[-0.3px]">Delete Admin</h3>
            <p className="text-[12px] text-[#9e9e9e]">This action cannot be undone</p>
          </div>
        </div>
        <p className="text-[14px] text-[#424242] mb-6">
          Are you sure you want to delete <span className="text-[#212121]">"{adminName}"</span>? Their access will be permanently revoked and all associated data removed.
        </p>
        <div className="flex items-center justify-end gap-3">
          <button onClick={onCancel} className="px-5 py-2.5 bg-white border border-[#e0e0e0] rounded-[8px] text-[13px] text-[#616161] hover:bg-[#fafafa] cursor-pointer transition-colors">
            Cancel
          </button>
          <button onClick={onConfirm} className="flex items-center gap-2 px-5 py-2.5 bg-[#f44336] rounded-[8px] text-[13px] text-white hover:bg-[#e53935] cursor-pointer transition-colors">
            <Trash2 className="size-4" /> Delete
          </button>
        </div>
      </div>
    </div>
  );
}

/* ==================== RESET PASSWORD MODAL ==================== */

function ResetPasswordModal({ adminName, adminUuid, onClose }: { adminName: string; adminUuid: string; onClose: () => void }) {
  const [step, setStep] = useState<"confirm" | "done">("confirm");
  const [showPassword, setShowPassword] = useState(false);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tempPassword] = useState(() => "Nav@" + Math.random().toString(36).slice(2, 8).toUpperCase() + "!");

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [onClose]);

  const handleCopy = () => {
    navigator.clipboard.writeText(tempPassword).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleReset = async () => {
    setLoading(true);
    setError(null);
    try {
      await promotersService.update(adminUuid, { password: tempPassword });
      setStep("done");
    } catch {
      setError("Failed to reset password. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 z-[70] flex items-center justify-center p-4">
      <div className="bg-white rounded-[14px] w-[420px] max-w-full shadow-[0_8px_40px_rgba(0,0,0,0.12)] p-6">
        {step === "confirm" ? (
          <>
            <div className="flex items-center gap-3 mb-5">
              <div className="size-10 rounded-full bg-[#fff3e0] flex items-center justify-center">
                <KeyRound className="size-5 text-[#ff9800]" />
              </div>
              <div>
                <h3 className="text-[16px] text-[#212121] tracking-[-0.3px]">Reset Password</h3>
                <p className="text-[12px] text-[#9e9e9e]">{adminName}</p>
              </div>
            </div>
            <p className="text-[14px] text-[#424242] mb-2">
              This will generate a new temporary password for this admin. They will need to change it on their next login.
            </p>
            <div className="bg-[#fff3e0] rounded-[8px] px-3.5 py-2.5 mb-6 flex items-start gap-2">
              <AlertTriangle className="size-4 text-[#ff9800] mt-0.5 shrink-0" />
              <p className="text-[12px] text-[#e65100]">
                The current password will be immediately invalidated.
              </p>
            </div>
            {error && (
              <div className="bg-[#ffebee] rounded-[8px] px-3.5 py-2.5 mb-4 flex items-start gap-2">
                <XCircle className="size-4 text-[#f44336] mt-0.5 shrink-0" />
                <p className="text-[12px] text-[#c62828]">{error}</p>
              </div>
            )}
            <div className="flex items-center justify-end gap-3">
              <button onClick={onClose} disabled={loading} className="px-5 py-2.5 bg-white border border-[#e0e0e0] rounded-[8px] text-[13px] text-[#616161] hover:bg-[#fafafa] cursor-pointer transition-colors disabled:opacity-50">
                Cancel
              </button>
              <button
                onClick={handleReset}
                disabled={loading}
                className="flex items-center gap-2 px-5 py-2.5 bg-[#ff9800] rounded-[8px] text-[13px] text-white hover:bg-[#f57c00] cursor-pointer transition-colors shadow-[0_2px_8px_rgba(255,152,0,0.2)] disabled:opacity-50"
              >
                <KeyRound className="size-4" /> {loading ? "Resetting..." : "Reset Password"}
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center gap-3 mb-5">
              <div className="size-10 rounded-full bg-[#e8f5e9] flex items-center justify-center">
                <CheckCircle className="size-5 text-[#4caf50]" />
              </div>
              <div>
                <h3 className="text-[16px] text-[#212121] tracking-[-0.3px]">Password Reset</h3>
                <p className="text-[12px] text-[#4caf50]">New password generated successfully</p>
              </div>
            </div>
            <p className="text-[13px] text-[#616161] mb-3">
              Share this temporary password securely with <span className="text-[#212121]">{adminName}</span>:
            </p>
            <div className="flex items-center gap-2 bg-[#fafafa] border border-[#e0e0e0] rounded-[8px] px-4 py-3 mb-2">
              <code className="flex-1 text-[15px] text-[#212121] tracking-[0.5px]">
                {showPassword ? tempPassword : "•".repeat(tempPassword.length)}
              </code>
              <button
                onClick={() => setShowPassword(!showPassword)}
                className="text-[#9e9e9e] hover:text-[#616161] cursor-pointer p-1"
                title={showPassword ? "Hide" : "Show"}
              >
                {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
              <button
                onClick={handleCopy}
                className="text-[#9e9e9e] hover:text-[#616161] cursor-pointer p-1"
                title="Copy"
              >
                {copied ? <Check className="size-4 text-[#4caf50]" /> : <Copy className="size-4" />}
              </button>
            </div>
            <p className="text-[11px] text-[#bdbdbd] mb-6">
              The admin will be prompted to create a new password on their next login.
            </p>
            <div className="flex items-center justify-end">
              <button
                onClick={onClose}
                className="px-5 py-2.5 bg-[#e91e63] rounded-[8px] text-[13px] text-white hover:bg-[#d81b60] cursor-pointer transition-colors shadow-[0_2px_8px_rgba(233,30,99,0.2)]"
              >
                Done
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/* ==================== NEW ADMIN PASSWORD MODAL ==================== */

function NewAdminPasswordModal({ adminName, password, onClose }: { adminName: string; password: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [onClose]);

  const handleCopy = () => {
    navigator.clipboard.writeText(password).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 bg-black/40 z-[70] flex items-center justify-center p-4">
      <div className="bg-white rounded-[14px] w-[420px] max-w-full shadow-[0_8px_40px_rgba(0,0,0,0.12)] p-6">
        <div className="flex items-center gap-3 mb-5">
          <div className="size-10 rounded-full bg-[#e8f5e9] flex items-center justify-center">
            <CheckCircle className="size-5 text-[#4caf50]" />
          </div>
          <div>
            <h3 className="text-[16px] text-[#212121] tracking-[-0.3px]">Admin Created</h3>
            <p className="text-[12px] text-[#4caf50]">Account for {adminName} is ready</p>
          </div>
        </div>
        <p className="text-[13px] text-[#616161] mb-3">
          Share these login credentials securely with the new admin:
        </p>
        <div className="flex items-center gap-2 bg-[#fafafa] border border-[#e0e0e0] rounded-[8px] px-4 py-3 mb-2">
          <code className="flex-1 text-[15px] text-[#212121] tracking-[0.5px]">
            {password}
          </code>
          <button
            onClick={handleCopy}
            className="text-[#9e9e9e] hover:text-[#616161] cursor-pointer p-1"
            title="Copy"
          >
            {copied ? <Check className="size-4 text-[#4caf50]" /> : <Copy className="size-4" />}
          </button>
        </div>
        <p className="text-[11px] text-[#bdbdbd] mb-6">
          The admin will be prompted to create a new password on their first login.
        </p>
        <div className="flex items-center justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2.5 bg-[#e91e63] rounded-[8px] text-[13px] text-white hover:bg-[#d81b60] cursor-pointer transition-colors shadow-[0_2px_8px_rgba(233,30,99,0.2)]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

/* ==================== ACTION MENU ==================== */

function ActionMenu({
  admin,
  anchorEl,
  onClose,
  onEdit,
  onToggleStatus,
  onResetPassword,
  onDelete,
}: {
  admin: PromoterAdmin;
  anchorEl: { top: number; left: number };
  onClose: () => void;
  onEdit: () => void;
  onToggleStatus: () => void;
  onResetPassword: () => void;
  onDelete: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [onClose]);

  const isActive = admin.status === "Active";

  return (
    <div
      ref={ref}
      className="fixed z-[60] bg-white rounded-[10px] border border-[#f0f0f0] shadow-[0_4px_20px_rgba(0,0,0,0.1)] py-1.5 w-[200px]"
      style={{ top: anchorEl.top, left: anchorEl.left }}
    >
      <button onClick={onEdit} className="flex items-center gap-2.5 w-full px-4 py-2 text-[13px] text-[#424242] hover:bg-[#fafafa] cursor-pointer transition-colors">
        <Pencil className="size-4" /> Edit Details
      </button>
      <button onClick={onToggleStatus} className="flex items-center gap-2.5 w-full px-4 py-2 text-[13px] hover:bg-[#fafafa] cursor-pointer transition-colors" style={{ color: isActive ? "#ff9800" : "#4caf50" }}>
        {isActive ? <ToggleLeft className="size-4" /> : <ToggleRight className="size-4" />}
        {isActive ? "Deactivate" : "Activate"}
      </button>
      <button onClick={onResetPassword} className="flex items-center gap-2.5 w-full px-4 py-2 text-[13px] text-[#2196f3] hover:bg-[#e3f2fd] cursor-pointer transition-colors">
        <KeyRound className="size-4" /> Reset Password
      </button>
      <div className="border-t border-[#f5f5f5] my-1" />
      <button onClick={onDelete} className="flex items-center gap-2.5 w-full px-4 py-2 text-[13px] text-[#f44336] hover:bg-[#fff5f5] cursor-pointer transition-colors">
        <Trash2 className="size-4" /> Delete Admin
      </button>
    </div>
  );
}

/* ==================== MAIN PAGE ==================== */

export default function PromoterAdminsPage() {
  const [admins, setAdmins] = useState<PromoterAdmin[]>([]);
  const [totalSalesReps, setTotalSalesReps] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState<string>("All");
  const [modal, setModal] = useState<{ mode: "add" | "edit"; admin?: PromoterAdmin } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PromoterAdmin | null>(null);
  const [resetTarget, setResetTarget] = useState<PromoterAdmin | null>(null);
  const [newAdminInfo, setNewAdminInfo] = useState<{ name: string; password: string } | null>(null);
  const [actionMenu, setActionMenu] = useState<{ admin: PromoterAdmin; position: { top: number; left: number } } | null>(null);

  const fetchAdmins = useCallback(() => {
    setLoadError(null);
    Promise.all([
      promotersService.getAll('manager'),
      promotersService.getAll('sales_rep'),
    ]).then(([managersRes, repsRes]) => {
      const managers = managersRes.data;
      const activeReps = repsRes.data.filter((p: Promoter) => p.isActive);
      setTotalSalesReps(activeReps.length);
      // Count real assignments: each rep's managerId matches a manager's employeeId
      const countByManagerEmpId = new Map<string, number>();
      for (const rep of activeReps) {
        const mid = rep.managerId;
        if (mid) countByManagerEmpId.set(mid, (countByManagerEmpId.get(mid) ?? 0) + 1);
      }
      setAdmins(managers.map((p) => ({
        ...mapApiAdmin(p),
        assignedPromoters: countByManagerEmpId.get(p.employeeId) ?? 0,
      })));
    }).catch((e) => { handleApiError(e, "Failed to load promoter admins"); setLoadError("Failed to load admins. Click to retry."); });
  }, []);

  useEffect(() => {
    fetchAdmins();
  }, [fetchAdmins]);

  const filtered = admins.filter((a) => {
    if (activeFilter !== "All" && a.status !== activeFilter) return false;
    if (search) {
      const q = search.toLowerCase();
      return (
        a.name.toLowerCase().includes(q) ||
        a.email.toLowerCase().includes(q) ||
        a.region.toLowerCase().includes(q) ||
        a.id.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const filterCounts: Record<string, number> = {
    All: admins.length,
    Active: admins.filter((a) => a.status === "Active").length,
    Inactive: admins.filter((a) => a.status === "Inactive").length,
  };

  const totalPromoters = admins.reduce((s, a) => s + a.assignedPromoters, 0);

  const stats = [
    { label: "Total Admins", value: String(admins.length), color: "#e91e63", icon: UserCog, iconBg: "#fce4ec", iconColor: "#e91e63" },
    { label: "Active", value: String(filterCounts.Active), color: "#4caf50", icon: CheckCircle, iconBg: "#e8f5e9", iconColor: "#4caf50" },
    { label: "Inactive", value: String(filterCounts.Inactive), color: "#ff9800", icon: PauseCircle, iconBg: "#fff3e0", iconColor: "#ff9800" },
    { label: "Managed Promoters", value: String(totalPromoters), color: "#2196f3", icon: Users, iconBg: "#e3f2fd", iconColor: "#2196f3" },
  ];

  /* ---------- Handlers ---------- */

  const handleAdd = (data: AdminFormData) => {
    const empId = `MGR${String(Date.now()).slice(-5)}`;
    promotersService.create({
      name: data.name,
      employeeId: empId,
      phone: data.phone || undefined,
      email: data.email || undefined,
      territory: data.region || undefined,
      password: data.password,
      role: 'manager',
    })
      .then((r) => {
        setAdmins((prev) => [mapApiAdmin(r.data), ...prev]);
        setModal(null);
        setNewAdminInfo({ name: r.data.name, password: data.password });
      })
      .catch((e) => handleApiError(e, "Failed to create admin"));
  };

  const handleEdit = (data: AdminFormData) => {
    if (!modal?.admin) return;
    const uuid = modal.admin._uuid;
    promotersService.update(uuid, {
      name: data.name,
      phone: data.phone || undefined,
      email: data.email || undefined,
      territory: data.region || undefined,
      ...(data.password ? { password: data.password } : {}),
    })
      .then(() => {
        setAdmins((prev) =>
          prev.map((a) => (a._uuid === uuid ? { ...a, name: data.name, phone: data.phone, email: data.email, region: data.region } : a))
        );
        setModal(null);
      })
      .catch((e) => handleApiError(e, "Failed to update admin"));
  };

  const handleToggleStatus = (uuid: string) => {
    const admin = admins.find((a) => a._uuid === uuid);
    if (!admin) return;
    const newActive = admin.status !== "Active";
    promotersService.update(uuid, { isActive: newActive })
      .then(() => {
        setAdmins((prev) =>
          prev.map((a) => (a._uuid === uuid ? { ...a, status: newActive ? "Active" : "Inactive" } : a))
        );
      })
      .catch((e) => handleApiError(e, "Failed to update admin status"));
    setActionMenu(null);
  };

  const handleDelete = () => {
    if (!deleteTarget) return;
    const uuid = deleteTarget._uuid;
    promotersService.deactivate(uuid)
      .then(() => setAdmins((prev) => prev.filter((a) => a._uuid !== uuid)))
      .catch((e) => handleApiError(e, "Failed to delete admin"));
    setDeleteTarget(null);
    setActionMenu(null);
  };

  const openAction = (e: React.MouseEvent, admin: PromoterAdmin) => {
    e.stopPropagation();
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setActionMenu({
      admin,
      position: { top: rect.bottom + 4, left: Math.min(rect.left, window.innerWidth - 220) },
    });
  };

  const getInitials = (name: string) =>
    name.split(" ").map((w) => w[0]).join("").toUpperCase().slice(0, 2);

  return (
    <div className="flex flex-col gap-5">
      {loadError && (
        <button
          onClick={fetchAdmins}
          className="flex items-center justify-center gap-2 py-3 bg-red-50 text-red-600 text-[13px] rounded-[10px] hover:bg-red-100 transition-colors cursor-pointer"
        >
          {loadError}
        </button>
      )}

      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-[22px] text-[#212121] tracking-[-0.5px]">Promoter Admins</h1>
          <p className="text-[13px] text-[#9e9e9e] mt-0.5">
            {admins.length} admins · {filterCounts.Active} active
          </p>
        </div>
        <button
          onClick={() => setModal({ mode: "add" })}
          className="flex items-center gap-2 px-3.5 py-2 bg-[#e91e63] rounded-[8px] text-[13px] text-white hover:bg-[#d81b60] cursor-pointer transition-colors shadow-[0_2px_8px_rgba(233,30,99,0.2)]"
        >
          <Plus className="size-4" />
          Add Admin
        </button>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((s) => (
          <div key={s.label} className="bg-white rounded-[12px] border border-[#f0f0f0] p-4 min-w-0 overflow-hidden">
            <div className="size-8 rounded-[8px] flex items-center justify-center mb-3" style={{ backgroundColor: s.iconBg }}>
              <s.icon className="size-[16px]" style={{ color: s.iconColor }} />
            </div>
            <p className="text-[22px] sm:text-[28px] tracking-[-1px] truncate" style={{ color: s.color }}>{s.value}</p>
            <p className="text-[12px] text-[#9e9e9e] mt-0.5 truncate">{s.label}</p>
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
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-[#bdbdbd]" />
        <input
          type="text"
          placeholder="Search by name, email, or region..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full bg-white border border-[#eee] rounded-[8px] pl-10 pr-4 py-2 text-[13px] text-[#424242] placeholder:text-[#bdbdbd] outline-none focus:border-[#e91e63] transition-colors"
        />
      </div>

      {/* Table */}
      <div className="bg-white rounded-[12px] border border-[#f0f0f0] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="text-[12px] text-[#9e9e9e] border-b border-[#f5f5f5] bg-[#fafafa]">
                <th className="text-left py-3 px-4">Admin</th>
                <th className="text-left py-3 px-4">Contact</th>
                <th className="text-left py-3 px-4">Region</th>
                <th className="text-left py-3 px-4">Promoters</th>
                <th className="text-left py-3 px-4">Last Login</th>
                <th className="text-left py-3 px-4">Status</th>
                <th className="text-left py-3 px-4 w-[60px]">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-[13px] text-[#bdbdbd]">
                    No promoter admins found
                  </td>
                </tr>
              ) : (
                filtered.map((a) => (
                  <tr key={a.id} className="border-b border-[#f8f8f8] last:border-0 hover:bg-[#fafafa] transition-colors">
                    {/* Admin */}
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <div className="size-8 rounded-full bg-[#fce4ec] flex items-center justify-center shrink-0 text-[11px] text-[#e91e63]">
                          {getInitials(a.name)}
                        </div>
                        <div>
                          <p className="text-[13px] text-[#424242] whitespace-nowrap">{a.name}</p>
                          <p className="text-[11px] text-[#bdbdbd]">{a.id}</p>
                        </div>
                      </div>
                    </td>
                    {/* Contact */}
                    <td className="py-3 px-4">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <Mail className="size-3 text-[#bdbdbd]" />
                          <span className="text-[12px] text-[#757575] whitespace-nowrap">{a.email}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Phone className="size-3 text-[#bdbdbd]" />
                          <span className="text-[11px] text-[#bdbdbd] whitespace-nowrap">{a.phone}</span>
                        </div>
                      </div>
                    </td>
                    {/* Region */}
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1.5">
                        <MapPin className="size-3 text-[#bdbdbd]" />
                        <span className="text-[13px] text-[#424242] whitespace-nowrap">{a.region}</span>
                      </div>
                    </td>
                    {/* Promoters */}
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 text-[13px] text-[#424242] bg-[#f5f5f5] px-2 py-0.5 rounded-full">
                          {a.assignedPromoters}
                        </span>
                      </div>
                    </td>
                    {/* Last Login */}
                    <td className="py-3 px-4">
                      <span className="text-[12px] text-[#9e9e9e] whitespace-nowrap">{a.lastLogin}</span>
                    </td>
                    {/* Status */}
                    <td className="py-3 px-4">
                      <span
                        className="inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-full"
                        style={{
                          backgroundColor: a.status === "Active" ? "#e8f5e9" : "#fff3e0",
                          color: a.status === "Active" ? "#4caf50" : "#ff9800",
                        }}
                      >
                        {a.status === "Active" ? <CheckCircle className="size-3" /> : <XCircle className="size-3" />}
                        {a.status}
                      </span>
                    </td>
                    {/* Actions */}
                    <td className="py-3 px-4">
                      <button
                        onClick={(e) => openAction(e, a)}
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

        {/* Table Footer */}
        <div className="flex items-center justify-between px-4 py-3 border-t border-[#f5f5f5] bg-[#fafafa]">
          <span className="text-[12px] text-[#9e9e9e]">
            Showing {filtered.length} of {admins.length} admins
          </span>
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="size-3.5 text-[#e91e63]" />
            <span className="text-[11px] text-[#e91e63]">Super Admin Access Only</span>
          </div>
        </div>
      </div>

      {/* ---- Overlays ---- */}

      {/* Action Menu */}
      {actionMenu && (
        <ActionMenu
          admin={actionMenu.admin}
          anchorEl={actionMenu.position}
          onClose={() => setActionMenu(null)}
          onEdit={() => { setModal({ mode: "edit", admin: actionMenu.admin }); setActionMenu(null); }}
          onToggleStatus={() => handleToggleStatus(actionMenu.admin._uuid)}
          onResetPassword={() => { setResetTarget(actionMenu.admin); setActionMenu(null); }}
          onDelete={() => { setDeleteTarget(actionMenu.admin); setActionMenu(null); }}
        />
      )}

      {/* Add / Edit Modal */}
      {modal && (
        <AdminModal
          mode={modal.mode}
          initial={
            modal.admin
              ? { name: modal.admin.name, email: modal.admin.email, phone: modal.admin.phone, region: modal.admin.region, password: "" }
              : undefined
          }
          onSave={modal.mode === "add" ? handleAdd : handleEdit}
          onClose={() => setModal(null)}
        />
      )}

      {/* Delete Confirm */}
      {deleteTarget && (
        <DeleteConfirm
          adminName={deleteTarget.name}
          onConfirm={handleDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      )}

      {/* Reset Password Modal */}
      {resetTarget && (
        <ResetPasswordModal
          adminName={resetTarget.name}
          adminUuid={resetTarget._uuid}
          onClose={() => setResetTarget(null)}
        />
      )}

      {/* New Admin Password Modal */}
      {newAdminInfo && (
        <NewAdminPasswordModal
          adminName={newAdminInfo.name}
          password={newAdminInfo.password}
          onClose={() => setNewAdminInfo(null)}
        />
      )}
    </div>
  );
}