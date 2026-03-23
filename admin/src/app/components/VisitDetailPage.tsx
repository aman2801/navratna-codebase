import { useState, useEffect } from "react";
import { handleApiError } from "../utils/errorHandler";
import { useNavigate, useParams } from "react-router";
import {
  ArrowLeft, Download, ZoomIn, ZoomOut, X, ChevronLeft, ChevronRight,
  MapPin, User, Calendar, Clock, Navigation, Camera, Maximize2, Loader2,
  Lock, AlertTriangle, CheckCircle, FileText, RefreshCw,
  ShieldAlert, Copy, Zap, ImageOff,
} from "lucide-react";
import { ImageWithFallback } from "./figma/ImageWithFallback";
import { dashboardService, type AdminVisitDetail } from "../services/dashboardService";
import LocationMap, { type MapMarker } from "./LocationMap";
import { parseCoords } from "../utils/geo";
import { reverseGeocodeString } from "../utils/reverseGeocode";

const STATUS_CONFIG: Record<string, { color: string; bg: string; label: string }> = {
  completed:   { color: "#4caf50", bg: "#e8f5e9",  label: "Completed" },
  synced:      { color: "#4caf50", bg: "#e8f5e9",  label: "Synced" },
  pending:     { color: "#ff9800", bg: "#fff3e0",  label: "Pending" },
  assigned:    { color: "#ff9800", bg: "#fff3e0",  label: "Assigned" },
  in_progress: { color: "#2196f3", bg: "#e3f2fd",  label: "In Progress" },
  incomplete:  { color: "#e65100", bg: "#fff3e0",  label: "Incomplete" },
  failed:      { color: "#f44336", bg: "#ffebee",  label: "Failed" },
};

const PHOTO_TYPE_LABEL: Record<string, string> = {
  // New SOW names (Phase 2)
  storefront:   "Storefront",
  inside_salon: "Inside Salon",
  activity:     "Activity",
  additional:   "Additional",
  // Legacy fallbacks for old data before migration
  exterior:     "Exterior (Legacy)",
  interior:     "Interior (Legacy)",
  inventory:    "Inventory (Legacy)",
  branding:     "Branding",
  other:        "Other",
};

const FLAG_INFO: Record<string, { label: string; color: string; bg: string; score: number; Icon: any }> = {
  LOW_GPS_ACCURACY:   { label: "GPS accuracy exceeds threshold",              color: "#e65100", bg: "#fff3e0", score: 10,  Icon: MapPin },
  GPS_MISMATCH:       { label: "Photo GPS differs from visit location",       color: "#c62828", bg: "#ffebee", score: 25,  Icon: Navigation },
  TIMESTAMP_ANOMALY:  { label: "Photo timestamp predates visit start",        color: "#ad1457", bg: "#fce4ec", score: 20,  Icon: Clock },
  FUTURE_TIMESTAMP:   { label: "Photo timestamp is in the future",            color: "#6a1b9a", bg: "#f3e5f5", score: 30,  Icon: Clock },
  DUPLICATE_PHOTO:    { label: "Matches a previously uploaded photo",         color: "#283593", bg: "#e8eaf6", score: 30,  Icon: Copy },
  UNREALISTIC_TRAVEL: { label: "Unrealistic travel speed from previous visit", color: "#1565c0", bg: "#e3f2fd", score: 35,  Icon: Zap },
  no_camera_exif:     { label: "Missing camera EXIF — possible gallery upload", color: "#e65100", bg: "#fff3e0", score: 0,  Icon: AlertTriangle },
  low_resolution:     { label: "Photo resolution below minimum",              color: "#f57f17", bg: "#fffde7", score: 0,   Icon: ImageOff },
};

function getFraudColor(score: number) {
  if (score === 0) return { color: "#4caf50", bg: "#e8f5e9", label: "Clean" };
  if (score <= 25) return { color: "#ff9800", bg: "#fff3e0", label: "Low Risk" };
  if (score <= 50) return { color: "#e65100", bg: "#fff3e0", label: "Medium Risk" };
  return { color: "#c62828", bg: "#ffebee", label: "High Risk" };
}

export default function VisitDetailPage() {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const [visit, setVisit] = useState<AdminVisitDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [downloading, setDownloading] = useState(false);
  const [visitLocationName, setVisitLocationName] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    setLoadError(null);
    dashboardService.getVisitDetail(id)
      .then((r) => {
        setVisit(r.data);
        if (r.data.gpsCoords) {
          reverseGeocodeString(r.data.gpsCoords).then(setVisitLocationName);
        }
      })
      .catch((e) => { handleApiError(e, "Failed to load visit details"); setLoadError("Failed to load visit details. Click to retry."); })
      .finally(() => setLoading(false));
  }, [id]);

  const photos = visit?.photos ?? [];

  const openLightbox = (index: number) => {
    setLightboxIndex(index);
    setZoomLevel(1);
    setLightboxOpen(true);
  };

  const prevPhoto = () => { setLightboxIndex((i) => (i > 0 ? i - 1 : photos.length - 1)); setZoomLevel(1); };
  const nextPhoto = () => { setLightboxIndex((i) => (i < photos.length - 1 ? i + 1 : 0)); setZoomLevel(1); };

  const handleZoomIn = () => setZoomLevel((z) => Math.min(z + 0.5, 3));
  const handleZoomOut = () => setZoomLevel((z) => Math.max(z - 0.5, 1));

  const handleFullscreen = () => {
    const el = document.getElementById("photo-lightbox");
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen();
    } else {
      el.requestFullscreen().catch(() => {});
    }
  };

  const handleDownloadAll = async () => {
    if (!visit?.photos?.length || downloading) return;
    setDownloading(true);
    const token = localStorage.getItem("navratna_token");
    try {
      for (const photo of visit.photos) {
        if (!photo.uri) continue;
        const res = await fetch(photo.uri, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `visit_${visit.id.slice(0, 8)}_${photo.type}_${photo.id.slice(0, 6)}.jpg`;
        a.click();
        URL.revokeObjectURL(url);
      }
    } catch {
      // silent — individual downloads may fail
    } finally {
      setDownloading(false);
    }
  };

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (!lightboxOpen) return;
      if (e.key === "Escape") setLightboxOpen(false);
      if (e.key === "ArrowLeft") prevPhoto();
      if (e.key === "ArrowRight") nextPhoto();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [lightboxOpen]);

  const sc = visit ? (STATUS_CONFIG[visit.status] ?? { color: "#9e9e9e", bg: "#f5f5f5", label: visit.status }) : null;

  const formatDate = (d: string) =>
    new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

  const formatTime = (iso: string) =>
    new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });

  const timeline = visit
    ? [
        { icon: MapPin,      color: "#2196f3", label: "GPS location validated",              time: visit.startTime ?? "—" },
        { icon: Camera,      color: "#e91e63", label: "Photo capture started",               time: visit.startTime ?? "—" },
        { icon: CheckCircle, color: "#4caf50", label: `All ${photos.length} photos captured`, time: visit.endTime ?? "—" },
        { icon: FileText,    color: "#ff9800", label: "Visit submitted",                     time: visit.endTime ?? "—" },
        ...(visit.syncedAt
          ? [{ icon: RefreshCw, color: "#4caf50", label: "Data synced to server", time: formatTime(visit.syncedAt) }]
          : []),
      ]
    : [];

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="size-6 text-[#e91e63] animate-spin" />
      </div>
    );
  }

  if (!visit) {
    return (
      <div className="flex flex-col gap-4">
        <button
          onClick={() => navigate("/visits")}
          className="flex items-center gap-1.5 text-[13px] text-[#757575] hover:text-[#424242] cursor-pointer w-fit"
        >
          <ArrowLeft className="size-4" />
          Back to Visits
        </button>
        {loadError ? (
          <button
            onClick={() => { if (id) { setLoading(true); setLoadError(null); dashboardService.getVisitDetail(id).then((r) => { setVisit(r.data); if (r.data.gpsCoords) reverseGeocodeString(r.data.gpsCoords).then(setVisitLocationName); }).catch((e) => { handleApiError(e, "Failed to load visit details"); setLoadError("Failed to load visit details. Click to retry."); }).finally(() => setLoading(false)); } }}
            className="flex items-center justify-center gap-2 py-3 bg-red-50 text-red-600 text-[13px] rounded-[10px] hover:bg-red-100 transition-colors cursor-pointer"
          >
            {loadError}
          </button>
        ) : (
          <p className="text-[13px] text-[#9e9e9e]">Visit not found.</p>
        )}
      </div>
    );
  }

  const promoterInitials = visit.promoterName.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  const timeRange = visit.startTime && visit.endTime
    ? `${visit.startTime} – ${visit.endTime}${visit.durationMin ? ` (${visit.durationMin} min)` : ""}`
    : visit.startTime ?? "—";

  return (
    <div className="flex flex-col gap-5">
      {/* Back Link */}
      <button
        onClick={() => navigate("/visits")}
        className="flex items-center gap-1.5 text-[13px] text-[#757575] hover:text-[#424242] cursor-pointer w-fit"
      >
        <ArrowLeft className="size-4" />
        Back to Visits
      </button>

      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3 flex-wrap">
          <h1 className="text-[22px] text-[#212121] tracking-[-0.5px]">
            Visit <span className="font-mono text-[18px]">{id?.slice(0, 8).toUpperCase()}</span>
          </h1>
          {sc && (
            <span
              className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-full"
              style={{ backgroundColor: sc.bg, color: sc.color }}
            >
              <span className="size-1.5 rounded-full" style={{ backgroundColor: sc.color }} />
              {sc.label}
            </span>
          )}
          {/* Visit Locked badge */}
          {visit.syncedAt && (
            <span className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-full bg-[#e3f2fd] text-[#1565c0]">
              <Lock className="size-3" />
              Visit Locked
            </span>
          )}
          {/* Incomplete warning */}
          {visit.status === "incomplete" && (
            <span className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-full bg-[#fff3e0] text-[#e65100]">
              <AlertTriangle className="size-3" />
              Auto-marked incomplete
            </span>
          )}
        </div>
      </div>

      {/* Photos + Visit Info */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        {/* Photos */}
        <div className="lg:col-span-3 bg-white rounded-[12px] border border-[#f0f0f0] p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-[15px] text-[#212121] tracking-[-0.2px]">
              Photos ({photos.length})
            </h3>
            {photos.length > 0 && (
              <button
                onClick={handleDownloadAll}
                disabled={downloading}
                className="text-[12px] text-[#e91e63] hover:underline cursor-pointer flex items-center gap-1 disabled:opacity-50"
              >
                {downloading ? <Loader2 className="size-3 animate-spin" /> : <Download className="size-3" />}
                {downloading ? "Downloading…" : "Download All"}
              </button>
            )}
          </div>
          {photos.length === 0 ? (
            <p className="text-[13px] text-[#9e9e9e] text-center py-8">No photos captured for this visit.</p>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {photos.map((p, i) => (
                <div
                  key={p.id}
                  className="relative rounded-[10px] overflow-hidden cursor-pointer group aspect-[4/3] bg-[#f5f5f5]"
                  onClick={() => openLightbox(i)}
                >
                  {p.uri ? (
                    <ImageWithFallback
                      src={p.uri}
                      alt={PHOTO_TYPE_LABEL[p.type] ?? p.type}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <Camera className="size-8 text-[#bdbdbd]" />
                    </div>
                  )}
                  {/* GEO tag */}
                  {p.geoTagged && (
                    <span className="absolute top-2 left-2 bg-[#4caf50] text-white text-[9px] px-1.5 py-0.5 rounded-[4px]">
                      GEO
                    </span>
                  )}
                  {/* EXIF warning */}
                  {p.validationFlags?.includes("no_camera_exif") && (
                    <span
                      className="absolute top-2 right-2 bg-[#f57f17] text-white text-[9px] px-1.5 py-0.5 rounded-[4px] flex items-center gap-0.5 cursor-help"
                      title="Photo may not have been taken with device camera — no EXIF data detected"
                    >
                      <AlertTriangle className="size-2.5" />
                      No EXIF
                    </span>
                  )}
                  {/* Label overlay */}
                  <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/60 to-transparent p-3 pt-6">
                    <p className="text-white text-[12px]">{PHOTO_TYPE_LABEL[p.type] ?? p.type}</p>
                    {p.gpsCoords && (
                      <p className="text-white/70 text-[10px]">{visitLocationName ?? visit?.salonName ?? "—"} · {formatTime(p.takenAt)}</p>
                    )}
                    {(p.cameraMake || p.cameraModel) && (
                      <p className="text-white/50 text-[9px] mt-0.5">{[p.cameraMake, p.cameraModel].filter(Boolean).join(' ')}</p>
                    )}
                  </div>
                  {/* Hover */}
                  <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <ZoomIn className="size-6 text-white" />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Visit Information */}
        <div className="lg:col-span-2 bg-white rounded-[12px] border border-[#f0f0f0] p-5">
          <h3 className="text-[15px] text-[#212121] tracking-[-0.2px] mb-4">Visit Information</h3>
          <div className="space-y-4">
            {[
              { icon: User,       iconColor: "#e91e63", iconBg: "#fce4ec", label: "Salon Name",       value: visit.salonName },
              { icon: MapPin,     iconColor: "#2196f3", iconBg: "#e3f2fd", label: "Address",           value: visit.address || "—" },
              { icon: User,       iconColor: "#9c27b0", iconBg: "#f3e5f5", label: "Promoter",          value: `${visit.promoterName} (${visit.employeeId})` },
              { icon: Calendar,   iconColor: "#4caf50", iconBg: "#e8f5e9", label: "Date",              value: formatDate(visit.date) },
              { icon: Clock,      iconColor: "#ff9800", iconBg: "#fff3e0", label: "Time",              value: timeRange },
              { icon: Navigation, iconColor: "#e91e63", iconBg: "#fce4ec", label: "Location",           value: visitLocationName ?? visit.gpsCoords ?? "Not captured" },
              { icon: Navigation, iconColor: "#2196f3", iconBg: "#e3f2fd", label: "GPS Accuracy",      value: visit.gpsAccuracy != null ? `±${visit.gpsAccuracy} meters` : "—" },
              { icon: Camera,     iconColor: "#f44336", iconBg: "#ffebee", label: "Photos Captured",   value: `${photos.length} photo${photos.length !== 1 ? "s" : ""}` },
            ].map((item, i) => (
              <div key={i} className="flex items-start gap-3">
                <div
                  className="size-8 rounded-[8px] flex items-center justify-center shrink-0 mt-0.5"
                  style={{ backgroundColor: item.iconBg }}
                >
                  <item.icon className="size-4" style={{ color: item.iconColor }} />
                </div>
                <div>
                  <p className="text-[11px] text-[#9e9e9e]">{item.label}</p>
                  <p className="text-[13px] text-[#424242]">{item.value}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Validation Flags + Fraud Analysis */}
      {(() => {
        const flags = visit.validationFlags ?? [];
        const score = visit.fraudScore ?? 0;
        if (flags.length === 0 && score === 0) return null;
        const fraudStyle = getFraudColor(score);
        return (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Validation Flags */}
            {flags.length > 0 && (
              <div className="bg-white rounded-[12px] border border-[#f0f0f0] p-5">
                <h3 className="text-[15px] text-[#212121] tracking-[-0.2px] mb-3 flex items-center gap-2">
                  <ShieldAlert className="size-4 text-[#e65100]" />
                  Validation Flags ({flags.length})
                </h3>
                <div className="space-y-2">
                  {flags.map((flag, i) => {
                    const info = FLAG_INFO[flag] ?? { label: flag, color: "#757575", bg: "#f5f5f5", score: 0, Icon: AlertTriangle };
                    return (
                      <div key={i} className="flex items-center gap-2.5 p-2.5 rounded-[8px]" style={{ backgroundColor: info.bg }}>
                        <info.Icon className="size-4 shrink-0" style={{ color: info.color }} />
                        <span className="text-[12px]" style={{ color: info.color }}>{info.label}</span>
                        {info.score > 0 && (
                          <span className="ml-auto text-[11px] font-mono px-1.5 py-0.5 rounded" style={{ backgroundColor: info.color, color: "#fff" }}>
                            +{info.score}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            {/* Fraud Score Breakdown */}
            {score > 0 && (
              <div className="bg-white rounded-[12px] border border-[#f0f0f0] p-5">
                <h3 className="text-[15px] text-[#212121] tracking-[-0.2px] mb-3 flex items-center gap-2">
                  <ShieldAlert className="size-4" style={{ color: fraudStyle.color }} />
                  Fraud Analysis
                </h3>
                <div className="flex items-center gap-3 mb-4">
                  <div className="text-[32px] font-bold font-mono" style={{ color: fraudStyle.color }}>{score}</div>
                  <div>
                    <span className="inline-flex items-center text-[11px] px-2 py-0.5 rounded-full" style={{ backgroundColor: fraudStyle.bg, color: fraudStyle.color }}>
                      {fraudStyle.label}
                    </span>
                    <p className="text-[11px] text-[#9e9e9e] mt-0.5">Cumulative fraud score</p>
                  </div>
                </div>
                <div className="w-full bg-[#f5f5f5] rounded-full h-2 mb-3">
                  <div className="h-2 rounded-full transition-all" style={{ width: `${Math.min(score, 100)}%`, backgroundColor: fraudStyle.color }} />
                </div>
                <div className="space-y-1.5">
                  {flags.filter(f => (FLAG_INFO[f]?.score ?? 0) > 0).map((flag, i) => {
                    const info = FLAG_INFO[flag];
                    return (
                      <div key={i} className="flex items-center justify-between text-[12px]">
                        <span className="text-[#616161]">{info.label}</span>
                        <span className="font-mono" style={{ color: info.color }}>+{info.score}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* Visit Location Map */}
      {(() => {
        const visitCoords = parseCoords(visit.gpsCoords);
        const mapMarkers: MapMarker[] = [];
        if (visitCoords) {
          mapMarkers.push({
            position: visitCoords,
            color: 'red',
            title: 'Visit location',
            infoContent: `<strong>Visit Location</strong><br/>${visitLocationName ?? visit.gpsCoords}${visit.gpsAccuracy != null ? `<br/>Accuracy: ±${visit.gpsAccuracy}m` : ''}`,
          });
        }
        photos.forEach(p => {
          const pc = parseCoords(p.gpsCoords);
          if (pc) {
            mapMarkers.push({
              position: pc,
              color: 'blue',
              title: PHOTO_TYPE_LABEL[p.type] ?? p.type,
              infoContent: `<strong>${PHOTO_TYPE_LABEL[p.type] ?? p.type}</strong><br/>${visitLocationName ?? p.gpsCoords}`,
            });
          }
        });
        if (mapMarkers.length === 0) return null;
        return (
          <div className="bg-white rounded-[12px] border border-[#f0f0f0] p-5">
            <h3 className="text-[15px] text-[#212121] tracking-[-0.2px] mb-3">Visit Location</h3>
            {visit.validationFlags?.includes('gps_mismatch') && (
              <div className="flex items-center gap-2 mb-3 p-2.5 bg-[#fff3e0] rounded-[8px] border border-[#ffe0b2]">
                <AlertTriangle className="size-4 text-[#e65100] shrink-0" />
                <p className="text-[12px] text-[#e65100]">GPS mismatch detected — photo locations may differ from visit check-in point</p>
              </div>
            )}
            <LocationMap markers={mapMarkers} height={280} />
            {visitCoords && (
              <p className="text-[11px] text-[#9e9e9e] mt-2">
                {visitLocationName ?? visit.gpsCoords}
                {visit.gpsAccuracy != null && ` | Accuracy: ±${visit.gpsAccuracy}m`}
                {mapMarkers.length > 1 && ` | ${mapMarkers.length - 1} photo location${mapMarkers.length - 1 !== 1 ? 's' : ''} shown`}
              </p>
            )}
          </div>
        );
      })()}

      {/* Activity Timeline + Notes */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Activity Timeline */}
        <div className="bg-white rounded-[12px] border border-[#f0f0f0] p-5">
          <h3 className="text-[15px] text-[#212121] tracking-[-0.2px] mb-4">Activity Timeline</h3>
          <div className="space-y-0">
            {timeline.map((item, i) => (
              <div key={i} className="flex gap-3 relative">
                {i < timeline.length - 1 && (
                  <div className="absolute left-[13px] top-[28px] w-[2px] h-[calc(100%)] bg-[#f0f0f0]" />
                )}
                <div
                  className="size-7 rounded-full flex items-center justify-center shrink-0 z-10"
                  style={{ backgroundColor: item.color + "1a" }}
                >
                  <item.icon className="size-[14px]" style={{ color: item.color }} />
                </div>
                <div className="pb-5">
                  <p className="text-[13px] text-[#424242]">{item.label}</p>
                  <p className="text-[11px] text-[#bdbdbd]">{item.time}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Notes */}
        <div className="bg-white rounded-[12px] border border-[#f0f0f0] p-5">
          <h3 className="text-[15px] text-[#212121] tracking-[-0.2px] mb-4">Notes</h3>
          {visit.notes ? (
            <>
              <div className="bg-[#fafafa] rounded-[8px] p-4 border border-[#f0f0f0]">
                <p className="text-[13px] text-[#757575] italic">{visit.notes}</p>
              </div>
              <div className="flex items-center gap-2 mt-3">
                <div className="size-6 rounded-full bg-[#e91e63] flex items-center justify-center text-white text-[9px]">
                  {promoterInitials}
                </div>
                <span className="text-[11px] text-[#9e9e9e]">Added by {visit.promoterName} · {formatDate(visit.date)}</span>
              </div>
            </>
          ) : (
            <p className="text-[13px] text-[#9e9e9e]">No notes for this visit.</p>
          )}
        </div>
      </div>

      {/* Photo Lightbox */}
      {lightboxOpen && photos.length > 0 && (
        <div id="photo-lightbox" className="fixed inset-0 bg-black/90 z-[100] flex flex-col items-center justify-center">
          {/* Top bar */}
          <div className="absolute top-0 inset-x-0 flex items-center justify-between p-4 text-white z-10">
            <div>
              <div className="flex items-center gap-2">
                <p className="text-[14px]">{PHOTO_TYPE_LABEL[photos[lightboxIndex].type] ?? photos[lightboxIndex].type}</p>
                {photos[lightboxIndex].validationFlags?.includes("no_camera_exif") && (
                  <span className="inline-flex items-center gap-1 text-[10px] bg-[#f57f17] text-white px-1.5 py-0.5 rounded-[4px]">
                    <AlertTriangle className="size-2.5" />
                    No EXIF — possible gallery upload
                  </span>
                )}
              </div>
              <p className="text-[12px] text-white/60">
                {lightboxIndex + 1} of {photos.length}
                {(photos[lightboxIndex].cameraMake || photos[lightboxIndex].cameraModel) && (
                  <span className="ml-2">
                    {[photos[lightboxIndex].cameraMake, photos[lightboxIndex].cameraModel].filter(Boolean).join(' ')}
                  </span>
                )}
                {photos[lightboxIndex].exifDatetime && (
                  <span className="ml-2">{photos[lightboxIndex].exifDatetime}</span>
                )}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button className="text-white/70 hover:text-white cursor-pointer" onClick={handleFullscreen}>
                <Maximize2 className="size-5" />
              </button>
              <button className="text-white/70 hover:text-white cursor-pointer" onClick={() => setLightboxOpen(false)}>
                <X className="size-5" />
              </button>
            </div>
          </div>

          {/* Main image */}
          <div className="flex-1 flex items-center justify-center px-16 py-20 w-full">
            {photos[lightboxIndex].uri ? (
              <ImageWithFallback
                src={photos[lightboxIndex].uri!}
                alt={PHOTO_TYPE_LABEL[photos[lightboxIndex].type] ?? photos[lightboxIndex].type}
                className="max-w-full max-h-full object-contain rounded-[8px]"
                style={{ transform: `scale(${zoomLevel})`, transition: "transform 0.2s" }}
              />
            ) : (
              <div className="flex flex-col items-center gap-3 text-white/60">
                <Camera className="size-12" />
                <p className="text-[14px]">Image not available</p>
              </div>
            )}
          </div>

          {/* Navigation arrows */}
          {photos.length > 1 && (
            <>
              <button
                onClick={prevPhoto}
                className="absolute left-4 top-1/2 -translate-y-1/2 size-10 bg-white/10 hover:bg-white/20 rounded-full flex items-center justify-center text-white cursor-pointer transition-colors"
              >
                <ChevronLeft className="size-6" />
              </button>
              <button
                onClick={nextPhoto}
                className="absolute right-4 top-1/2 -translate-y-1/2 size-10 bg-white/10 hover:bg-white/20 rounded-full flex items-center justify-center text-white cursor-pointer transition-colors"
              >
                <ChevronRight className="size-6" />
              </button>
            </>
          )}

          {/* Bottom controls */}
          <div className="absolute bottom-0 inset-x-0 p-4">
            <div className="flex items-center justify-center gap-4 mb-3">
              <button
                onClick={handleZoomOut}
                disabled={zoomLevel <= 1}
                className="flex items-center gap-1.5 bg-white/10 hover:bg-white/20 text-white px-3 py-1.5 rounded-[6px] text-[12px] cursor-pointer transition-colors disabled:opacity-30"
              >
                <ZoomOut className="size-3.5" />
                Zoom Out
              </button>
              <span className="text-[12px] text-white/60">{Math.round(zoomLevel * 100)}%</span>
              <button
                onClick={handleZoomIn}
                disabled={zoomLevel >= 3}
                className="flex items-center gap-1.5 bg-white/10 hover:bg-white/20 text-white px-3 py-1.5 rounded-[6px] text-[12px] cursor-pointer transition-colors disabled:opacity-30"
              >
                <ZoomIn className="size-3.5" />
                Zoom In
              </button>
              {photos[lightboxIndex].uri && (
                <a
                  href={photos[lightboxIndex].uri!}
                  download
                  className="flex items-center gap-1.5 bg-white/10 hover:bg-white/20 text-white px-3 py-1.5 rounded-[6px] text-[12px] cursor-pointer transition-colors"
                >
                  <Download className="size-3.5" />
                  Download
                </a>
              )}
            </div>

            {/* Thumbnails */}
            {photos.length > 1 && (
              <div className="flex items-center justify-center gap-2">
                {photos.map((p, i) => (
                  <button
                    key={p.id}
                    onClick={() => setLightboxIndex(i)}
                    className={`size-12 rounded-[6px] overflow-hidden cursor-pointer border-2 transition-colors bg-[#333] ${
                      i === lightboxIndex ? "border-white" : "border-transparent opacity-60 hover:opacity-80"
                    }`}
                  >
                    {p.uri ? (
                      <ImageWithFallback src={p.uri} alt={p.type} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Camera className="size-4 text-white/40" />
                      </div>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
