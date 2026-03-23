import { useState, useEffect, useRef } from "react";
import { handleApiError } from "../utils/errorHandler";
import { MapPin, Camera, Clock, UserCheck, KeyRound, List, Loader2, Check, X, AlertCircle } from "lucide-react";
import { api } from "../services/api";

// ── Types ────────────────────────────────────────────────────────────────────

interface ConfigEntry {
  value: string;
  description: string | null;
  updatedAt: string;
}

type ConfigMap = Record<string, ConfigEntry>;

type FieldType = "number" | "text" | "tags";

interface ConfigField {
  key: string;
  label: string;
  type: FieldType;
  hint?: string;
}

interface Section {
  id: string;
  title: string;
  description: string;
  icon: React.ReactNode;
  iconBg: string;
  fields: ConfigField[];
}

// ── Section definitions ───────────────────────────────────────────────────────

const SECTIONS: Section[] = [
  {
    id: "gps",
    title: "GPS & Validation",
    description: "Location accuracy and travel speed thresholds",
    icon: <MapPin className="size-5 text-[#e91e63]" />,
    iconBg: "#fce4ec",
    fields: [
      { key: "gps_accuracy_threshold_m",  label: "GPS Accuracy Threshold (meters)",  type: "number", hint: "Flag photos with accuracy worse than this value" },
      { key: "gps_mismatch_threshold_m",  label: "GPS Mismatch Threshold (meters)",  type: "number", hint: "Flag visits where photo GPS differs from visit GPS by more than this" },
      { key: "max_travel_speed_kmh",      label: "Max Travel Speed (km/h)",          type: "number", hint: "Flag suspiciously fast travel between consecutive visits" },
    ],
  },
  {
    id: "photos",
    title: "Photo Settings",
    description: "Required photo types and duplicate detection",
    icon: <Camera className="size-5 text-[#9c27b0]" />,
    iconBg: "#f3e5f5",
    fields: [
      { key: "required_photo_count",    label: "Required Photo Count",      type: "number", hint: "Minimum photos needed to complete a visit" },
      { key: "duplicate_hash_threshold", label: "Duplicate Hash Threshold", type: "number", hint: "Hamming distance threshold for duplicate photo detection (lower = stricter)" },
      { key: "required_photo_types",    label: "Required Photo Types",      type: "tags",   hint: "Must be captured before a visit can be marked complete" },
      { key: "optional_photo_types",    label: "Optional Photo Types",      type: "tags",   hint: "Additional photo types allowed but not required" },
      { key: "allow_gallery_uploads",   label: "Allow Gallery Uploads",     type: "text",   hint: "Set to 'true' to allow photos from gallery without camera EXIF data (default: false)" },
    ],
  },
  {
    id: "visits",
    title: "Visit Settings",
    description: "Incomplete visit detection and offline queue limits",
    icon: <Clock className="size-5 text-[#2196f3]" />,
    iconBg: "#e3f2fd",
    fields: [
      { key: "incomplete_visit_timeout_hours", label: "Incomplete Visit Timeout (hours)", type: "number", hint: "In-progress visits older than this are auto-marked incomplete" },
      { key: "max_offline_queue_size",         label: "Max Offline Queue Size",            type: "number", hint: "Maximum queued items before app shows force-sync warning" },
    ],
  },
  {
    id: "attendance",
    title: "Attendance",
    description: "Late check-in cutoff time",
    icon: <UserCheck className="size-5 text-[#26a69a]" />,
    iconBg: "#e0f2f1",
    fields: [
      { key: "late_threshold_time", label: "Late Check-in Threshold (HH:MM IST)", type: "text", hint: "Check-ins after this time are marked as late" },
    ],
  },
  {
    id: "auth",
    title: "Authentication",
    description: "OTP expiry and attempt limits",
    icon: <KeyRound className="size-5 text-[#ff9800]" />,
    iconBg: "#fff3e0",
    fields: [
      { key: "otp_expiry_minutes", label: "OTP Expiry (minutes)",  type: "number", hint: "Time before a sent OTP expires" },
      { key: "otp_max_attempts",   label: "OTP Max Attempts",       type: "number", hint: "Failed attempts before OTP is invalidated" },
    ],
  },
  {
    id: "dropdowns",
    title: "Dropdown Options",
    description: "Available options for salon types and product categories",
    icon: <List className="size-5 text-[#607d8b]" />,
    iconBg: "#eceff1",
    fields: [
      { key: "salon_types",        label: "Salon Types",        type: "tags", hint: "Options shown in the salon type picker" },
      { key: "product_categories", label: "Product Categories", type: "tags", hint: "Options shown in the product category filter" },
    ],
  },
];

// ── Save state per key ───────────────────────────────────────────────────────

type SaveStatus = "idle" | "saving" | "saved" | "error";

// ── Tag Editor ───────────────────────────────────────────────────────────────

function TagEditor({
  tags,
  onChange,
}: {
  tags: string[];
  onChange: (next: string[]) => void;
}) {
  const [draft, setDraft] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const add = () => {
    const v = draft.trim();
    if (!v || tags.includes(v)) { setDraft(""); return; }
    onChange([...tags, v]);
    setDraft("");
  };

  const remove = (t: string) => onChange(tags.filter((x) => x !== t));

  return (
    <div className="flex flex-wrap gap-1.5 mt-2">
      {tags.map((t) => (
        <span
          key={t}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#fce4ec] text-[#c2185b] text-[12px] font-medium"
        >
          {t}
          <button
            onClick={() => remove(t)}
            className="hover:text-[#880e4f] transition-colors"
            aria-label={`Remove ${t}`}
          >
            <X className="size-3" />
          </button>
        </span>
      ))}
      <div className="flex items-center gap-1">
        <input
          ref={inputRef}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }}
          placeholder="Add…"
          className="h-[26px] px-2 text-[12px] border border-dashed border-[#e0e0e0] rounded-full outline-none focus:border-[#e91e63] min-w-[80px] w-[90px] bg-transparent text-[#424242]"
        />
        <button
          onClick={add}
          className="h-[26px] px-2 rounded-full bg-[#e91e63] text-white text-[11px] font-semibold hover:bg-[#c2185b] transition-colors"
        >
          Add
        </button>
      </div>
    </div>
  );
}

// ── Single Field Row ─────────────────────────────────────────────────────────

function FieldRow({
  field,
  entry,
  isLast,
}: {
  field: ConfigField;
  entry: ConfigEntry | undefined;
  isLast: boolean;
}) {
  // Parse current value
  const parseValue = (raw: string): string | string[] => {
    if (field.type === "tags") {
      try { return JSON.parse(raw) as string[]; } catch { return []; }
    }
    return raw;
  };

  const [localValue, setLocalValue] = useState<string | string[]>(() =>
    entry ? parseValue(entry.value) : field.type === "tags" ? [] : ""
  );
  const [status, setStatus] = useState<SaveStatus>("idle");
  const [errorMsg, setErrorMsg] = useState("");

  // Sync if entry loads/changes after mount (initial fetch)
  useEffect(() => {
    if (entry) setLocalValue(parseValue(entry.value));
  }, [entry?.value]);

  const isDirty = entry
    ? field.type === "tags"
      ? JSON.stringify(localValue) !== entry.value
      : String(localValue) !== entry.value
    : false;

  const validate = (): string => {
    if (field.type === "tags") {
      if ((localValue as string[]).length === 0) return "At least one value is required";
    }
    if (field.type === "number") {
      const n = Number(localValue);
      if (isNaN(n) || n < 0) return "Must be a positive number";
    }
    if (field.type === "text" && field.key === "late_threshold_time") {
      if (!/^\d{2}:\d{2}$/.test(String(localValue))) return "Must be HH:MM format (e.g. 09:30)";
    }
    return "";
  };

  const save = async () => {
    const err = validate();
    if (err) { setErrorMsg(err); return; }
    setErrorMsg("");
    setStatus("saving");
    try {
      const strValue =
        field.type === "tags"
          ? JSON.stringify(localValue)
          : String(localValue);
      await api.patch(`/admin/config/${field.key}`, { value: strValue });
      setStatus("saved");
      setTimeout(() => setStatus("idle"), 2000);
    } catch {
      setStatus("error");
      setErrorMsg("Failed to save. Please try again.");
      setTimeout(() => setStatus("idle"), 3000);
    }
  };

  return (
    <div className={`px-5 py-4 ${!isLast ? "border-b border-[#f5f5f5]" : ""}`}>
      {/* Label + hint */}
      <div className="flex items-start justify-between gap-4 mb-1">
        <div className="flex-1 min-w-0">
          <p className="text-[13px] font-medium text-[#212121] leading-tight">{field.label}</p>
          {field.hint && <p className="text-[11px] text-[#9e9e9e] mt-0.5">{field.hint}</p>}
        </div>

        {/* Save button / status (right of label for non-tags) */}
        {field.type !== "tags" && (
          <SaveButton
            status={status}
            isDirty={isDirty}
            onSave={save}
          />
        )}
      </div>

      {/* Input */}
      {field.type === "tags" ? (
        <>
          <TagEditor
            tags={localValue as string[]}
            onChange={(next) => { setLocalValue(next); setErrorMsg(""); }}
          />
          <div className="flex items-center justify-between mt-2">
            {errorMsg ? (
              <p className="text-[11px] text-[#e53935] flex items-center gap-1">
                <AlertCircle className="size-3" /> {errorMsg}
              </p>
            ) : <span />}
            <SaveButton status={status} isDirty={isDirty} onSave={save} />
          </div>
        </>
      ) : (
        <>
          <input
            type={field.type === "number" ? "number" : "text"}
            value={localValue as string}
            onChange={(e) => { setLocalValue(e.target.value); setErrorMsg(""); }}
            onKeyDown={(e) => { if (e.key === "Enter") save(); }}
            className="mt-1 h-[34px] w-full max-w-[220px] px-3 text-[13px] border border-[#e0e0e0] rounded-[8px] outline-none focus:border-[#e91e63] text-[#212121] bg-white"
            min={field.type === "number" ? "0" : undefined}
          />
          {errorMsg && (
            <p className="text-[11px] text-[#e53935] flex items-center gap-1 mt-1">
              <AlertCircle className="size-3" /> {errorMsg}
            </p>
          )}
        </>
      )}
    </div>
  );
}

function SaveButton({
  status,
  isDirty,
  onSave,
}: {
  status: SaveStatus;
  isDirty: boolean;
  onSave: () => void;
}) {
  if (status === "saving") {
    return (
      <span className="flex items-center gap-1 text-[11px] text-[#9e9e9e] shrink-0">
        <Loader2 className="size-3 animate-spin" /> Saving…
      </span>
    );
  }
  if (status === "saved") {
    return (
      <span className="flex items-center gap-1 text-[11px] text-[#4caf50] shrink-0">
        <Check className="size-3" /> Saved
      </span>
    );
  }
  if (status === "error") {
    return (
      <span className="flex items-center gap-1 text-[11px] text-[#e53935] shrink-0">
        <AlertCircle className="size-3" /> Error
      </span>
    );
  }
  return (
    <button
      onClick={onSave}
      disabled={!isDirty}
      className="shrink-0 px-3 h-[28px] rounded-[6px] text-[11px] font-semibold transition-colors disabled:opacity-30 disabled:cursor-not-allowed bg-[#e91e63] text-white hover:bg-[#c2185b]"
    >
      Save
    </button>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────

export default function SettingsPage() {
  const [config, setConfig] = useState<ConfigMap>({});
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState(false);

  useEffect(() => {
    api
      .get<ConfigMap>("/admin/config")
      .then((r) => { setConfig(r.data); setLoading(false); })
      .catch((e) => { handleApiError(e, "Failed to load settings"); setFetchError(true); setLoading(false); });
  }, []);

  return (
    <div className="flex flex-col gap-5 max-w-[720px]">
      {/* Header */}
      <div>
        <h1 className="text-[22px] text-[#212121] tracking-[-0.5px]">Settings</h1>
        <p className="text-[13px] text-[#9e9e9e] mt-0.5">
          Manage system configuration — changes take effect immediately
        </p>
      </div>

      {/* Loading / error state */}
      {loading && (
        <div className="flex items-center gap-2 text-[13px] text-[#9e9e9e] py-8">
          <Loader2 className="size-4 animate-spin" /> Loading configuration…
        </div>
      )}
      {fetchError && (
        <button
          onClick={() => { setFetchError(false); setLoading(true); api.get<ConfigMap>("/admin/config").then((r) => { setConfig(r.data); setLoading(false); }).catch((e) => { handleApiError(e, "Failed to load settings"); setFetchError(true); setLoading(false); }); }}
          className="flex items-center gap-2 text-[13px] text-[#e53935] bg-[#ffebee] rounded-[10px] px-4 py-3 hover:bg-red-100 transition-colors cursor-pointer w-full"
        >
          <AlertCircle className="size-4 shrink-0" />
          Failed to load configuration. Click to retry.
        </button>
      )}

      {/* Sections */}
      {!loading && !fetchError && SECTIONS.map((section) => (
        <div
          key={section.id}
          className="bg-white rounded-[12px] border border-[#f0f0f0]"
        >
          {/* Section header */}
          <div className="flex items-center gap-3 p-5 pb-4 border-b border-[#f5f5f5]">
            <div
              className="size-10 rounded-[10px] flex items-center justify-center shrink-0"
              style={{ backgroundColor: section.iconBg }}
            >
              {section.icon}
            </div>
            <div>
              <h3 className="text-[15px] font-semibold text-[#212121] tracking-[-0.2px]">
                {section.title}
              </h3>
              <p className="text-[12px] text-[#9e9e9e]">{section.description}</p>
            </div>
          </div>

          {/* Fields */}
          {section.fields.map((field, i) => (
            <FieldRow
              key={field.key}
              field={field}
              entry={config[field.key]}
              isLast={i === section.fields.length - 1}
            />
          ))}
        </div>
      ))}
    </div>
  );
}
