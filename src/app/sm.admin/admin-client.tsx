"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import jsQR from "jsqr";
import {
  Award,
  CalendarPlus,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  KeyRound,
  Loader2,
  LogOut,
  Plus,
  QrCode,
  RefreshCw,
  Save,
  Search,
  User,
  Trash2,
  Trophy,
  Upload,
  UserCheck,
  Users,
  XCircle,
} from "lucide-react";
import {
  AdminConfig,
  AdminEvent,
  DEFAULT_RSVP_FIELDS,
  GOOGLE_APPS_SCRIPT_TEMPLATE,
  RelayConfig,
  RelayQuizQuestion,
  RsvpField,
  RsvpFieldType,
  RsvpSubmission,
} from "@/lib/admin-types";
import { DEFAULT_RELAY_CONFIG } from "@/lib/rundev-quiz";
import { formatRunDevCountdown } from "@/lib/rundev-competition";
import { StudentRsvpFlow } from "@/components/sections/student-rsvp-flow";
import { RunDevAdminPanel } from "@/components/admin/rundev-admin-panel";
import { CustomSelect } from "@/components/ui/custom-select";

interface AdminUser {
  id: string;
  name: string;
  role: string;
  category: string;
}

type AdminTab = "events" | "preview" | "scanner" | "sheets" | "rundev";
type EventFilter = "all" | "upcoming" | "past";
type RunDevScheduleField =
  | "registrationStartAt"
  | "registrationEndAt"
  | "phase1EndAt"
  | "phase2EndAt"
  | "competitionStartAt";
type RunDevSettingsChange =
  | { action: "toggleCompetition"; competitionLive: boolean }
  | ({ action: "updateSchedules" } & Partial<Record<RunDevScheduleField, string>>);

interface BarcodeDetectorLike {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
}

declare global {
  interface Window {
    BarcodeDetector?: new (options?: { formats?: string[] }) => BarcodeDetectorLike;
  }
}

// Soft retro surface & control tokens (muted contrast, warm stationery feel)
const RETRO_CARD =
  "rounded-xl border-[1.5px] border-zinc-800/20 dark:border-zinc-700 bg-[#FFFEFA] dark:bg-[#18191d] shadow-[3px_3px_0px_0px_rgba(24,24,27,0.1)] dark:shadow-[3px_3px_0px_0px_rgba(0,0,0,0.45)]";
const RETRO_SUBCARD =
  "rounded-lg border border-zinc-800/15 dark:border-zinc-700/80 bg-[#F9F8F4] dark:bg-zinc-900/60";
const RETRO_BTN_PRIMARY =
  "rounded-lg border-[1.5px] border-[#1557b0]/40 bg-[#2b6cb0] hover:bg-[#1e5799] text-white shadow-[2px_2px_0px_0px_rgba(24,24,27,0.18)] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition-[transform,box-shadow,background-color] cursor-pointer";
const RETRO_BTN_SECONDARY =
  "rounded-lg border-[1.5px] border-zinc-800/20 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-700/80 text-zinc-800 dark:text-zinc-200 shadow-[2px_2px_0px_0px_rgba(24,24,27,0.08)] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition-[transform,box-shadow,background-color] cursor-pointer";
const RETRO_INPUT =
  "rounded-lg border-[1.5px] border-zinc-800/20 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-[#2b6cb0]";

function createEmptyEvent(): AdminEvent {
  return {
    id: "",
    title: "",
    shortDescription: "",
    fullDescription: [""],
    highlights: [],
    prerequisites: [],
    date: new Date().toISOString().slice(0, 10),
    displayDate: "",
    time: "4:00 – 5:30 PM (IST)",
    location: "C BLOCK, BPPIMT Campus",
    venue: "C Block Seminar Hall, B.P. Poddar Institute of Management and Technology, Kolkata",
    seats: "120 Seats",
    status: "upcoming",
    tag: "Workshop",
    registrationType: "Free registration",
    bannerStyle: "featured",
    rsvpClosed: false,
    certificateAvailable: false,
    rsvpEnabled: true,
    rsvpFields: DEFAULT_RSVP_FIELDS.map((f) => ({ ...f })),
    thumbnailUrl: "",
    sheetUrl: "",
    isCustom: true,
  };
}

export function AdminClient() {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [user, setUser] = useState<AdminUser | null>(null);

  // Login Form State
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  // Dashboard State
  const [activeTab, setActiveTab] = useState<AdminTab>("events");
  const [events, setEvents] = useState<AdminEvent[]>([]);
  const [eventFilter, setEventFilter] = useState<EventFilter>("all");
  const [togglingRsvpId, setTogglingRsvpId] = useState<string | null>(null);
  const [togglingCertId, setTogglingCertId] = useState<string | null>(null);
  const [scheduleDrafts, setScheduleDrafts] = useState<Record<string, Partial<Record<RunDevScheduleField, string>>>>({});
  const [relaySave, setRelaySave] = useState<
    { eventId: string; pending: true } | { eventId: string; pending: false; message: string } | null
  >(null);
  const [rsvps, setRsvps] = useState<RsvpSubmission[]>([]);
  const [config, setConfig] = useState<AdminConfig>({
    appsScriptUrl: "",
    googleSheetUrl: "",
  });
  const [loadingData, setLoadingData] = useState(false);

  // Event Editor State
  const [editingEvent, setEditingEvent] = useState<AdminEvent | null>(null);
  const [scheduleNow, setScheduleNow] = useState(() => Date.now());
  const [highlightsText, setHighlightsText] = useState("");
  const [prereqsText, setPrereqsText] = useState("");
  const [savingEvent, setSavingEvent] = useState(false);
  const [eventToast, setEventToast] = useState<string | null>(null);

  // Preview Tab State
  const [previewEventId, setPreviewEventId] = useState<string>("");

  // Scanner Tab State
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const lastScannedRef = useRef<{ code: string; at: number }>({ code: "", at: 0 });
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState("");
  const [scanEventFilter, setScanEventFilter] = useState<string>("");
  const [scanResult, setScanResult] = useState<{
    type: "success" | "warn" | "error";
    message: string;
    rsvp?: RsvpSubmission;
  } | null>(null);
  const [checkingIn, setCheckingIn] = useState(false);

  // Sheets Tab State
  const [appsScriptInput, setAppsScriptInput] = useState("");
  const [sheetUrlInput, setSheetUrlInput] = useState("");
  const [savingConfig, setSavingConfig] = useState(false);
  const [configToast, setConfigToast] = useState<string | null>(null);
  const [showScriptGuide, setShowScriptGuide] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);
  const [rosterSearch, setRosterSearch] = useState("");
  const [rosterEventFilter, setRosterEventFilter] = useState("");
  const [rosterStatusFilter, setRosterStatusFilter] = useState<
    "all" | "attended" | "pending" | "test"
  >("all");
  const [certStats, setCertStats] = useState<{
    totalDownloads: number;
    uniqueCertificates: number;
    byEvent: { eventId: string; eventName: string; downloads: number; uniqueAttendees: number }[];
  }>({ totalDownloads: 0, uniqueCertificates: 0, byEvent: [] });

  const loadDashboardData = useCallback(async () => {
    setLoadingData(true);
    try {
      const [evRes, rsvpRes, certRes] = await Promise.all([
        fetch("/api/admin/events"),
        fetch("/api/rsvp"),
        fetch("/api/certificate/download"),
      ]);
      if (evRes.ok) {
        const evData = await evRes.json();
        const list = (evData.events || []) as AdminEvent[];
        setEvents(list);
        if (evData.config) {
          setConfig(evData.config);
          setAppsScriptInput(evData.config.appsScriptUrl || "");
          setSheetUrlInput(evData.config.googleSheetUrl || "");
        }
        if (list.length > 0) {
          setPreviewEventId((prev) => prev || list[0].id);
        }
      }
      if (rsvpRes.ok) {
        const rData = await rsvpRes.json();
        setRsvps(rData.rsvps || []);
      }
      if (certRes.ok) {
        const cData = await certRes.json();
        setCertStats({
          totalDownloads: Number(cData.totalDownloads || 0),
          uniqueCertificates: Number(cData.uniqueCertificates || 0),
          byEvent: Array.isArray(cData.byEvent) ? cData.byEvent : [],
        });
      }
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    const checkSession = async () => {
      try {
        const res = await fetch("/api/admin/auth");
        const data = await res.json();
        if (data.authenticated && data.user) {
          setUser(data.user);
          await loadDashboardData();
        }
      } finally {
        setCheckingAuth(false);
      }
    };
    checkSession();
  }, [loadDashboardData]);

  const stopCamera = useCallback(() => {
    if (scanTimerRef.current) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    if (activeTab !== "events") return;
    const hasAnySchedule = events.some(
      (e) =>
        e.registrationStartAt ||
        e.registrationEndAt ||
        e.phase1EndAt ||
        e.phase2EndAt ||
        e.competitionStartAt
    );
    if (!hasAnySchedule) return;
    const timer = window.setInterval(() => setScheduleNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [activeTab, events]);

  useEffect(() => {
    if (activeTab !== "scanner") {
      stopCamera();
    }
    return () => stopCamera();
  }, [activeTab, stopCamera]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoggingIn(true);
    try {
      const res = await fetch("/api/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setLoginError(data.message || "Invalid credentials.");
        return;
      }
      setUser(data.user);
      setPassword("");
      await loadDashboardData();
    } catch {
      setLoginError("Unable to reach authentication server.");
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    stopCamera();
    await fetch("/api/admin/auth", { method: "DELETE" });
    setUser(null);
  };

  // --- Event Builder & Quick RSVP/Cert Toggle Handlers (Optimistic for instant response) ---
  const handleToggleEventRsvp = async (ev: AdminEvent) => {
    const nextOpen = Boolean(ev.rsvpClosed);
    setEvents((prev) =>
      prev.map((item) =>
        item.id === ev.id
          ? { ...item, rsvpClosed: !nextOpen, rsvpEnabled: nextOpen }
          : item
      )
    );
    setTogglingRsvpId(ev.id);
    try {
      const res = await fetch("/api/admin/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "toggleRsvp",
          eventId: ev.id,
          rsvpOpen: nextOpen,
        }),
      });
      if (!res.ok) {
        setEvents((prev) =>
          prev.map((item) =>
            item.id === ev.id
              ? { ...item, rsvpClosed: ev.rsvpClosed, rsvpEnabled: ev.rsvpEnabled }
              : item
          )
        );
      }
    } catch {
      setEvents((prev) =>
        prev.map((item) =>
          item.id === ev.id
            ? { ...item, rsvpClosed: ev.rsvpClosed, rsvpEnabled: ev.rsvpEnabled }
            : item
        )
      );
    } finally {
      setTogglingRsvpId(null);
    }
  };

  const handleToggleEventCert = async (ev: AdminEvent) => {
    const nextOpen = !ev.certificateAvailable;
    setEvents((prev) =>
      prev.map((item) =>
        item.id === ev.id ? { ...item, certificateAvailable: nextOpen } : item
      )
    );
    setTogglingCertId(ev.id);
    try {
      const res = await fetch("/api/admin/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "toggleCert",
          eventId: ev.id,
          certOpen: nextOpen,
        }),
      });
      if (!res.ok) {
        setEvents((prev) =>
          prev.map((item) =>
            item.id === ev.id
              ? { ...item, certificateAvailable: ev.certificateAvailable }
              : item
          )
        );
      }
    } catch {
      setEvents((prev) =>
        prev.map((item) =>
          item.id === ev.id
            ? { ...item, certificateAvailable: ev.certificateAvailable }
            : item
        )
      );
    } finally {
      setTogglingCertId(null);
    }
  };

  const handleToggleVisibility = async (ev: AdminEvent) => {
    const nextHidden = !ev.hiddenOnSite;
    setEvents((prev) =>
      prev.map((item) =>
        item.id === ev.id ? { ...item, hiddenOnSite: nextHidden } : item
      )
    );
    try {
      await fetch("/api/admin/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "toggleVisibility",
          eventId: ev.id,
          hiddenOnSite: nextHidden,
        }),
      });
    } catch {
      setEvents((prev) =>
        prev.map((item) =>
          item.id === ev.id ? { ...item, hiddenOnSite: ev.hiddenOnSite } : item
        )
      );
    }
  };

  const handleToggleRsvpPhase = async (ev: AdminEvent) => {
    const nextPhase = ev.rsvpPhase === "rsvp_open" ? "registration" : "rsvp_open";
    setEvents((prev) =>
      prev.map((item) =>
        item.id === ev.id ? { ...item, rsvpPhase: nextPhase } : item
      )
    );
    try {
      await fetch("/api/admin/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "toggleRsvpPhase",
          eventId: ev.id,
          rsvpPhase: nextPhase,
        }),
      });
    } catch {
      setEvents((prev) =>
        prev.map((item) =>
          item.id === ev.id ? { ...item, rsvpPhase: ev.rsvpPhase } : item
        )
      );
    }
  };

  const handleSaveRunDevSettings = async (eventId: string, change: RunDevSettingsChange) => {
    if (relaySave?.pending) return false;
    setRelaySave({ eventId, pending: true });
    try {
      const res = await fetch("/api/admin/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId, ...change }),
      });
      const data: { success: true; event: AdminEvent } | { success: false; message?: string } = await res.json();
      if (!res.ok || !data.success) {
        setRelaySave({
          eventId,
          pending: false,
          message: (!data.success && data.message) || "Could not save relay settings. Try again.",
        });
        return false;
      }
      const saved = data.event;
      setEvents((prev) =>
        prev.map((item) =>
          item.id === eventId
            ? {
                ...item,
                competitionLive: saved.competitionLive,
                competitionStartAt: saved.competitionStartAt,
                registrationStartAt: saved.registrationStartAt,
                registrationEndAt: saved.registrationEndAt,
                phase1EndAt: saved.phase1EndAt,
                phase2EndAt: saved.phase2EndAt,
                rsvpClosed: saved.rsvpClosed,
                rsvpEnabled: saved.rsvpEnabled,
              }
            : item
        )
      );
      setRelaySave(null);
      return true;
    } catch {
      setRelaySave({ eventId, pending: false, message: "Could not save relay settings. Try again." });
      return false;
    }
  };

  const setScheduleDraft = (eventId: string, field: RunDevScheduleField, value: string | undefined) => {
    setScheduleDrafts((prev) => ({
      ...prev,
      [eventId]: { ...prev[eventId], [field]: value },
    }));
  };

  const handleUpdateSchedule = async (
    ev: AdminEvent,
    field: RunDevScheduleField,
    value: string
  ) => {
    const timestamp = value ? new Date(value).getTime() : null;
    if (timestamp !== null && !Number.isFinite(timestamp)) {
      setRelaySave({ eventId: ev.id, pending: false, message: "Enter a valid date and time." });
      return;
    }
    const saved = await handleSaveRunDevSettings(ev.id, {
      action: "updateSchedules",
      [field]: timestamp === null ? "" : new Date(timestamp).toISOString(),
    });
    if (saved) setScheduleDraft(ev.id, field, undefined);
  };

  const openCreateEvent = () => {
    const fresh = createEmptyEvent();
    setEditingEvent(fresh);
    setHighlightsText("");
    setPrereqsText("");
    setEventToast(null);
  };

  const openEditEvent = (ev: AdminEvent) => {
    setEditingEvent({
      ...ev,
      rsvpFields:
        ev.rsvpFields && ev.rsvpFields.length > 0
          ? ev.rsvpFields.map((f) => ({ ...f }))
          : DEFAULT_RSVP_FIELDS.map((f) => ({ ...f })),
    });
    setHighlightsText((ev.highlights || []).join("\n"));
    setPrereqsText((ev.prerequisites || []).join("\n"));
    setEventToast(null);
  };

  const handleThumbnailUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingEvent) return;

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 1200;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const compressed = canvas.toDataURL("image/jpeg", 0.85);
        setEditingEvent((prev) => (prev ? { ...prev, thumbnailUrl: compressed } : prev));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleAddRsvpField = () => {
    if (!editingEvent) return;
    const newField: RsvpField = {
      id: `field_${Date.now().toString(36)}`,
      label: "Custom Question",
      type: "text",
      required: false,
      placeholder: "Enter your answer",
    };
    setEditingEvent({
      ...editingEvent,
      rsvpFields: [...(editingEvent.rsvpFields || []), newField],
    });
  };

  const handleUpdateRsvpField = (idx: number, patch: Partial<RsvpField>) => {
    if (!editingEvent) return;
    const list = [...(editingEvent.rsvpFields || [])];
    list[idx] = { ...list[idx], ...patch };
    setEditingEvent({ ...editingEvent, rsvpFields: list });
  };

  const handleMoveRsvpField = (idx: number, dir: -1 | 1) => {
    if (!editingEvent) return;
    const list = [...(editingEvent.rsvpFields || [])];
    const target = idx + dir;
    if (target < 0 || target >= list.length) return;
    const [item] = list.splice(idx, 1);
    list.splice(target, 0, item);
    setEditingEvent({ ...editingEvent, rsvpFields: list });
  };

  const handleRemoveRsvpField = (idx: number) => {
    if (!editingEvent) return;
    const list = [...(editingEvent.rsvpFields || [])];
    list.splice(idx, 1);
    setEditingEvent({ ...editingEvent, rsvpFields: list });
  };

  const handleSaveEvent = async (goToPreview = false) => {
    if (!editingEvent) return;
    setSavingEvent(true);
    setEventToast(null);
    try {
      const payload: AdminEvent = {
        ...editingEvent,
        highlights: highlightsText
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean),
        prerequisites: prereqsText
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean),
      };
      const res = await fetch("/api/admin/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ event: payload }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setEventToast(data.message || "Failed to save event.");
        return;
      }
      await loadDashboardData();
      setEditingEvent(data.event);
      setPreviewEventId(data.event.id);
      setEventToast(
        data.sheetSynced
          ? "Event saved & synced to Google Sheets"
          : "Event saved. Ready to preview"
      );
      if (goToPreview) {
        setEditingEvent(null);
        setActiveTab("preview");
      }
    } finally {
      setSavingEvent(false);
    }
  };

  const handleDeleteEvent = async (eventId: string) => {
    const res = await fetch(`/api/admin/events?eventId=${encodeURIComponent(eventId)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await loadDashboardData();
      if (editingEvent?.id === eventId) setEditingEvent(null);
    }
  };

  // --- QR Attendance Scanner Handlers ---
  const processAttendanceCode = useCallback(
    async (rawCode: string) => {
      const trimmed = rawCode.trim();
      if (!trimmed) return;

      const now = Date.now();
      if (
        lastScannedRef.current.code === trimmed &&
        now - lastScannedRef.current.at < 3000
      ) {
        return;
      }
      lastScannedRef.current = { code: trimmed, at: now };

      setCheckingIn(true);
      try {
        const res = await fetch("/api/admin/attendance", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            code: trimmed,
            eventId: scanEventFilter || undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          setScanResult({
            type: "error",
            message: data.message || "Ticket not recognized.",
          });
          return;
        }
        setScanResult({
          type: data.alreadyCheckedIn ? "warn" : "success",
          message: data.message,
          rsvp: data.rsvp,
        });
        setManualCode("");
        await loadDashboardData();
      } catch {
        setScanResult({
          type: "error",
          message: "Failed to verify ticket. Check connection.",
        });
      } finally {
        setCheckingIn(false);
      }
    },
    [scanEventFilter, loadDashboardData]
  );

  const startCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError("Camera API unavailable in this browser. Use Manual Ticket Check-In below.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);

      requestAnimationFrame(async () => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      });

      const detector = window.BarcodeDetector
        ? new window.BarcodeDetector({ formats: ["qr_code"] })
        : null;
      const offscreenCanvas = document.createElement("canvas");
      const offscreenCtx = offscreenCanvas.getContext("2d", {
        willReadFrequently: true,
      });

      scanTimerRef.current = window.setInterval(async () => {
        const video = videoRef.current;
        if (!video || video.readyState < 2 || video.videoWidth === 0) return;

        // 1. Try native BarcodeDetector if supported
        if (detector) {
          try {
            const barcodes = await detector.detect(video);
            if (barcodes.length > 0 && barcodes[0].rawValue) {
              if (typeof navigator !== "undefined" && navigator.vibrate) {
                navigator.vibrate(150);
              }
              processAttendanceCode(barcodes[0].rawValue);
              return;
            }
          } catch {
            // Fall through to jsQR
          }
        }

        // 2. Universal jsQR fallback (downscaled to max 640px for fast mobile decoding)
        if (offscreenCtx) {
          const vw = video.videoWidth;
          const vh = video.videoHeight;
          const scale = vw > 640 ? 640 / vw : 1;
          const w = Math.max(1, Math.round(vw * scale));
          const h = Math.max(1, Math.round(vh * scale));
          if (offscreenCanvas.width !== w || offscreenCanvas.height !== h) {
            offscreenCanvas.width = w;
            offscreenCanvas.height = h;
          }
          offscreenCtx.drawImage(video, 0, 0, w, h);
          const imageData = offscreenCtx.getImageData(0, 0, w, h);
          const code = jsQR(imageData.data, w, h, {
            inversionAttempts: "attemptBoth",
          });
          if (code && code.data) {
            if (typeof navigator !== "undefined" && navigator.vibrate) {
              navigator.vibrate(150);
            }
            processAttendanceCode(code.data);
          }
        }
      }, 280);
    } catch {
      setCameraError(
        "Camera permission denied or no camera detected. Use Manual Ticket / Name Check-In below."
      );
    }
  };

  // --- Sheets & Roster Handlers ---
  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    setConfigToast(null);
    try {
      const res = await fetch("/api/admin/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "saveConfig",
          appsScriptUrl: appsScriptInput,
          googleSheetUrl: sheetUrlInput,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setConfigToast(data.message || "Failed to save configuration.");
        return;
      }
      setConfig(data.config);
      setConfigToast("Google Sheets connection saved");
    } finally {
      setSavingConfig(false);
    }
  };

  const handleCopyScript = async () => {
    await navigator.clipboard.writeText(GOOGLE_APPS_SCRIPT_TEMPLATE);
    setCopiedScript(true);
    setTimeout(() => setCopiedScript(false), 2000);
  };

  const handleDeleteRsvp = async (ticketId: string) => {
    await fetch(`/api/rsvp?ticketId=${encodeURIComponent(ticketId)}`, {
      method: "DELETE",
    });
    await loadDashboardData();
  };

  const handleClearAllTestRsvps = async () => {
    await fetch("/api/rsvp?clearTest=true", { method: "DELETE" });
    await loadDashboardData();
  };

  const handleExportCsv = () => {
    const headers = [
      "Ticket ID",
      "Event",
      "Name",
      "Email",
      "Attended",
      "Checked In By",
      "Submitted At",
      "Test",
    ];
    const rows = filteredRsvps.map((r) => [
      r.ticketId,
      `"${r.eventTitle.replace(/"/g, '""')}"`,
      `"${r.name.replace(/"/g, '""')}"`,
      r.email,
      r.attended ? "YES" : "NO",
      r.checkedInBy || "",
      r.submittedAt,
      r.isTest ? "TEST" : "LIVE",
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `GDG_BPPIMT_RSVPs_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const upcomingEvents = useMemo(
    () =>
      events
        .filter((e) => e.status === "upcoming")
        .sort((a, b) => (new Date(b.date).getTime() || 0) - (new Date(a.date).getTime() || 0)),
    [events]
  );

  const pastEvents = useMemo(
    () =>
      events
        .filter((e) => e.status === "past")
        .sort((a, b) => (new Date(b.date).getTime() || 0) - (new Date(a.date).getTime() || 0)),
    [events]
  );

  const previewEvent = useMemo(
    () => events.find((e) => e.id === previewEventId) || events[0] || createEmptyEvent(),
    [events, previewEventId]
  );

  const filteredRsvps = useMemo(() => {
    return rsvps.filter((r) => {
      if (rosterEventFilter && r.eventId !== rosterEventFilter) return false;
      if (rosterStatusFilter === "attended" && !r.attended) return false;
      if (rosterStatusFilter === "pending" && r.attended) return false;
      if (rosterStatusFilter === "test" && !r.isTest) return false;
      if (rosterSearch.trim()) {
        const q = rosterSearch.toLowerCase().trim();
        return (
          r.name.toLowerCase().includes(q) ||
          r.email.toLowerCase().includes(q) ||
          r.ticketId.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [rsvps, rosterEventFilter, rosterStatusFilter, rosterSearch]);

  const activeSheetUrl = editingEvent?.sheetUrl || config.googleSheetUrl;

  const NAV_ITEMS: {
    id: AdminTab;
    label: string;
    mobileLabel: string;
    icon: React.ElementType;
  }[] = [
    { id: "events", label: "Events & Form Builder", mobileLabel: "Events", icon: CalendarPlus },
    { id: "preview", label: "Student Preview & Test", mobileLabel: "Preview", icon: Eye },
    { id: "scanner", label: "QR Attendance Scan", mobileLabel: "Scan QR", icon: QrCode },
    { id: "sheets", label: "Google Sheets & Roster", mobileLabel: "Sheets", icon: FileSpreadsheet },
    { id: "rundev", label: "Run Dev Relay & Judge", mobileLabel: "Run Dev", icon: Trophy },
  ];

  if (checkingAuth) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center p-6">
        <div className={`${RETRO_CARD} flex items-center gap-3 px-5 py-3`}>
          <Loader2 className="w-4 h-4 animate-spin text-[#2b6cb0]" />
          <span className="font-mono text-xs sm:text-sm font-medium text-zinc-700 dark:text-zinc-300">
            Verifying organizer session...
          </span>
        </div>
      </div>
    );
  }

  // --- LOGIN GATE ---
  if (!user) {
    return (
      <div className="min-h-[85vh] flex items-center justify-center px-4 py-10">
        <div className={`${RETRO_CARD} w-full max-w-md p-6 sm:p-8 space-y-6`}>
          <div className="space-y-2 text-center">
            <div className="mx-auto w-12 h-12 rounded-full border-[1.5px] border-zinc-800/20 dark:border-zinc-700 bg-[#EFECE4] dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 flex items-center justify-center">
              <User className="w-6 h-6" strokeWidth={1.75} />
            </div>
            <p className="text-xs font-mono text-zinc-500 dark:text-zinc-400">
              GDG BPPIMT · /sm.admin
            </p>
            <h1 className="font-heading text-2xl font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
              Organizer Console
            </h1>
            <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
              Sign in with your verified GDG on Campus BPPIMT team name and console password.
            </p>
          </div>

          {loginError && (
            <div className="p-3 rounded-lg border border-red-300/70 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 text-xs sm:text-sm flex items-start gap-2">
              <XCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>{loginError}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Team member name
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. Sayim Mullick"
                required
                autoComplete="username"
                className={`${RETRO_INPUT} w-full min-h-[44px] px-3.5 py-2.5 text-sm`}
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Console password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter organizer password"
                  required
                  autoComplete="current-password"
                  className={`${RETRO_INPUT} w-full min-h-[44px] pl-3.5 pr-11 py-2.5 text-sm`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label="Toggle password visibility"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loggingIn}
              className={`${RETRO_BTN_PRIMARY} w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium disabled:opacity-60`}
            >
              {loggingIn ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Verifying...</span>
                </>
              ) : (
                <>
                  <KeyRound className="w-4 h-4" />
                  <span>Unlock console</span>
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // --- AUTHENTICATED SIDEBAR-MOUNTED ADMIN CONSOLE ---
  const attendedCount = rsvps.filter((r) => r.attended).length;

  const renderEventCard = (ev: AdminEvent) => {
    const isOpen = !ev.rsvpClosed;
    const isToggling = togglingRsvpId === ev.id;
    const savingRelay = relaySave?.pending === true;
    const relaySaveError = relaySave?.eventId === ev.id && !relaySave.pending ? relaySave.message : null;
    const scheduleDraft = scheduleDrafts[ev.id];
    const startTimeEdited = scheduleDraft?.competitionStartAt !== undefined;
    const competitionLabel = ev.competitionStartAt
      ? ev.competitionLive ? "Scheduled Start Enabled" : "Enable Scheduled Start"
      : ev.competitionLive ? "Competition Live" : "Start Competition";
    const certOpen = Boolean(ev.certificateAvailable);
    const isTogglingCert = togglingCertId === ev.id;
    const certStat = certStats.byEvent.find(
      (c) =>
        c.eventId === ev.id ||
        c.eventName.trim().toLowerCase() === ev.title.trim().toLowerCase()
    );
    const certDownloads = certStat?.downloads || 0;
    const regCount = rsvps.filter((r) => r.eventId === ev.id && !r.isTest).length;

    return (
      <div
        key={ev.id}
        className={`${RETRO_CARD} p-4 flex flex-col justify-between gap-3.5`}
      >
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="px-2 py-0.5 rounded-md bg-[#F2F1EC] dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-800/15 dark:border-zinc-700 font-mono text-[11px] font-medium">
              {ev.tag || "Event"}
            </span>

            <div className="flex flex-wrap items-center gap-1.5">
              {/* 1-Tap Certificate Open/Closed Toggle */}
              <button
                type="button"
                disabled={isTogglingCert}
                onClick={() => handleToggleEventCert(ev)}
                title="Click to toggle Certificate downloads open/closed"
                className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer disabled:opacity-60 ${
                  certOpen
                    ? "bg-[#E8F0FE] dark:bg-blue-950/40 text-[#1967D2] dark:text-blue-300 border-[#4285F4]/30 hover:bg-[#dce8fc]"
                    : "bg-[#F2F1EC] dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border-zinc-800/15 dark:border-zinc-700 hover:bg-zinc-200/60"
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    certOpen ? "bg-[#4285F4]" : "bg-zinc-400"
                  }`}
                />
                <span>
                  {isTogglingCert ? "Updating..." : certOpen ? "Cert Open" : "Cert Closed"}
                </span>
              </button>

              {/* 1-Tap RSVP On/Off Toggle */}
              <button
                type="button"
                disabled={isToggling}
                onClick={() => handleToggleEventRsvp(ev)}
                title="Click to toggle RSVP registration open/closed"
                className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer disabled:opacity-60 ${
                  isOpen
                    ? "bg-[#E6F4EA] dark:bg-emerald-950/40 text-[#137333] dark:text-emerald-300 border-[#34A853]/30 hover:bg-[#d7eedd]"
                    : "bg-[#F2F1EC] dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border-zinc-800/15 dark:border-zinc-700 hover:bg-zinc-200/60"
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isOpen ? "bg-[#34A853]" : "bg-zinc-400"
                  }`}
                />
                <span>
                  {isToggling ? "Updating..." : isOpen ? "RSVP Open" : "RSVP Closed"}
                </span>
              </button>
            </div>
          </div>

          <h3 className="font-heading text-base font-semibold text-zinc-900 dark:text-zinc-50 line-clamp-2 leading-snug">
            {ev.title}
          </h3>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-mono text-zinc-500 dark:text-zinc-400 tabular-nums">
              {ev.displayDate} · {ev.time || "TBA"} · {ev.location}
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#E6F4EA] dark:bg-emerald-950/40 font-mono text-[10px] font-medium text-[#137333] dark:text-emerald-300 tabular-nums">
                <Users className="w-3 h-3" />
                {regCount}
                {ev.hardCap ? ` / ${ev.hardCap}` : ""} reg
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#F2F1EC] dark:bg-zinc-800 font-mono text-[10px] font-medium text-zinc-700 dark:text-zinc-300 tabular-nums">
                <Award className="w-3 h-3 text-[#1a73e8]" />
                {certDownloads} {certDownloads === 1 ? "download" : "downloads"}
                {certStat && certStat.uniqueAttendees > 0 ? ` (${certStat.uniqueAttendees} uniq)` : ""}
              </span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2.5 border-t border-zinc-800/10 dark:border-zinc-800">
          <button
            type="button"
            onClick={() => handleToggleVisibility(ev)}
            className={`min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border-[1.5px] text-xs font-medium transition-colors cursor-pointer ${
              ev.hiddenOnSite
                ? "border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300"
                : "border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300"
            }`}
          >
            {ev.hiddenOnSite ? (
              <>
                <EyeOff className="w-3.5 h-3.5 shrink-0" />
                <span>Hidden (Preview Only)</span>
              </>
            ) : (
              <>
                <Eye className="w-3.5 h-3.5 shrink-0" />
                <span>Shown on Main Site</span>
              </>
            )}
          </button>

          {ev.isRunDev && (
            <button
              type="button"
              onClick={() => handleToggleRsvpPhase(ev)}
              className={`${RETRO_BTN_SECONDARY} min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium`}
              title="Switch between Phase A (Registration Only) and Phase B (RSVP + Squad QR)"
            >
              <span>
                {ev.rsvpPhase === "rsvp_open" ? "Phase B: RSVP + QR" : "Phase A: Reg Only"}
              </span>
            </button>
          )}

          {ev.isRunDev && (
            <button
              type="button"
              disabled={savingRelay || (!ev.competitionLive && startTimeEdited)}
              aria-pressed={Boolean(ev.competitionLive)}
              aria-describedby={`relay-schedule-help-${ev.id}`}
              onClick={() => void handleSaveRunDevSettings(ev.id, { action: "toggleCompetition", competitionLive: !ev.competitionLive })}
              className={`min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border-[1.5px] text-xs font-medium transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                ev.competitionLive
                  ? "border-emerald-400 bg-emerald-600 text-white"
                  : "border-[#1a73e8] bg-[#1a73e8] text-white hover:bg-[#1557b0]"
              }`}
            >
              <span>
                {savingRelay && relaySave.eventId === ev.id ? "Saving Relay Settings..." : competitionLabel}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setPreviewEventId(ev.id);
              setActiveTab("preview");
            }}
            className={`${RETRO_BTN_SECONDARY} min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#F9F8F4] dark:bg-zinc-800/70`}
          >
            <Eye className="w-3.5 h-3.5 shrink-0" />
            <span>Preview &amp; Test</span>
          </button>
        </div>

        {(ev.isRunDev || ev.status === "upcoming") && (
          <div className="space-y-2 pt-2 border-t border-zinc-800/10 dark:border-zinc-800 text-xs">
            {(
              ev.isRunDev
                ? ([
                    { field: "registrationStartAt", label: "Registration Starts", kind: "start" },
                    { field: "phase1EndAt", label: "Phase 1 Reg Ends", kind: "end" },
                    { field: "phase2EndAt", label: "Phase 2 RSVP Ends", kind: "end" },
                    { field: "competitionStartAt", label: "Session Starts", kind: "start" },
                  ] as const)
                : ([
                    { field: "registrationStartAt", label: "Registration Starts", kind: "start" },
                    { field: "registrationEndAt", label: "Registration Ends", kind: "end" },
                  ] as const)
            ).map(({ field, label, kind }) => {
              const rawVal = ev[field];
              const localVal = (() => {
                if (!rawVal) return "";
                const d = new Date(rawVal);
                if (Number.isNaN(d.getTime())) return "";
                const pad = (n: number) => String(n).padStart(2, "0");
                return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
              })();
              const draft = scheduleDraft?.[field];
              const countdownBadge = (() => {
                if (!rawVal) return null;
                const targetMs = Date.parse(rawVal);
                if (!Number.isFinite(targetMs)) return null;
                const diff = targetMs - scheduleNow;
                if (diff > 0) {
                  return {
                    text: `${kind === "start" ? "Starts in" : "Ends in"} ${formatRunDevCountdown(diff)}`,
                    tone:
                      kind === "start"
                        ? "bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/60"
                        : "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/60",
                  };
                }
                return {
                  text: kind === "start" ? "Started" : "Ended",
                  tone:
                    kind === "start"
                      ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60"
                      : "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60",
                };
              })();
              return (
                <div
                  key={field}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-2 border-b border-zinc-800/5 dark:border-zinc-800/60 last:border-b-0"
                >
                  <div className="flex flex-col items-start gap-1 shrink-0">
                    <span className="text-zinc-700 dark:text-zinc-300 font-medium">{label}</span>
                    {countdownBadge && !draft && (
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[10.5px] font-semibold tabular-nums whitespace-nowrap ${countdownBadge.tone}`}
                      >
                        {countdownBadge.text}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      type="datetime-local"
                      aria-label={label}
                      aria-describedby={field === "competitionStartAt" ? `relay-schedule-help-${ev.id}` : undefined}
                      value={draft ?? localVal}
                      disabled={savingRelay}
                      onChange={(e) => {
                        const value = e.currentTarget.value;
                        setScheduleDraft(ev.id, field, value === localVal ? undefined : value);
                      }}
                      className="w-full sm:w-[195px] px-2.5 py-1.5 rounded-lg border border-zinc-800/20 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs disabled:opacity-60"
                    />
                    {draft && (
                      <button
                        type="button"
                        disabled={savingRelay}
                        aria-label={`Save ${label}`}
                        onClick={() => void handleUpdateSchedule(ev, field, draft)}
                        className={`${RETRO_BTN_PRIMARY} min-h-[32px] px-3 text-xs font-medium shrink-0 disabled:opacity-60`}
                      >
                        Save
                      </button>
                    )}
                    {(rawVal || draft) && (
                      <button
                        type="button"
                        disabled={savingRelay}
                        aria-label={`Clear ${label}`}
                        onClick={() => void handleUpdateSchedule(ev, field, "")}
                        className="min-h-[32px] px-2.5 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 text-xs font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-950/60 transition-colors cursor-pointer shrink-0 disabled:opacity-60"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
            <p id={`relay-schedule-help-${ev.id}`} className="text-zinc-600 dark:text-zinc-400">
              {ev.isRunDev && startTimeEdited
                ? "Save or clear the edited start time before enabling the relay."
                : "Times use this device's time zone. Set Registration Starts / Ends to show live countdowns on the main site."}
            </p>
            {relaySaveError && (
              <p role="alert" className="text-rose-700 dark:text-rose-400">{relaySaveError}</p>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="w-full min-h-[calc(100dvh-3.5rem)] sm:min-h-[calc(100dvh-4rem)] flex flex-col md:flex-row">
      {/* Mobile Compact Header (< md) */}
      <header className="md:hidden w-full border-b border-zinc-800/15 dark:border-zinc-800 bg-[#FFFEFA] dark:bg-[#18191d] px-3.5 py-3 flex items-center justify-between gap-2 sticky top-14 z-30">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-full border border-zinc-800/15 dark:border-zinc-700 bg-[#EFECE4] dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 flex items-center justify-center flex-shrink-0">
            <User className="w-4 h-4" strokeWidth={1.75} />
          </div>
          <div className="min-w-0">
            <p className="font-heading text-sm font-semibold text-zinc-900 dark:text-zinc-50 truncate">
              {user.name}
            </p>
            <p className="text-[11px] font-mono text-zinc-500 truncate tabular-nums">
              {events.length} events · {rsvps.length} RSVPs
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          {activeSheetUrl && (
            <a
              href={activeSheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Open Google Sheet"
              className={`${RETRO_BTN_SECONDARY} p-2`}
            >
              <FileSpreadsheet className="w-4 h-4 text-[#137333]" />
            </a>
          )}
          <button
            type="button"
            onClick={loadDashboardData}
            aria-label="Refresh"
            className={`${RETRO_BTN_SECONDARY} p-2`}
          >
            <RefreshCw className={`w-4 h-4 ${loadingData ? "animate-spin" : ""}`} />
          </button>
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Logout"
            className="p-2 rounded-lg border-[1.5px] border-red-300/60 bg-red-50 text-red-600 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* LEFT-DOCKED FULL-HEIGHT SIDEBAR (Desktop) */}
      <aside className="hidden md:flex flex-col justify-between w-64 lg:w-72 flex-shrink-0 border-r-[1.5px] border-zinc-800/20 dark:border-zinc-800 bg-[#FAF8F3] dark:bg-[#15171c] p-4 sticky top-16 h-[calc(100dvh-4rem)] overflow-y-auto">
        <div className="space-y-3.5">
          {/* Organizer Identity */}
          <div className="flex items-center gap-2.5 pb-3 border-b border-zinc-800/10 dark:border-zinc-800">
            <div className="w-9 h-9 rounded-full border border-zinc-800/15 dark:border-zinc-700 bg-[#EFECE4] dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 flex items-center justify-center flex-shrink-0">
              <User className="w-4 h-4" strokeWidth={1.75} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1.5">
                <h1 className="font-heading text-sm font-semibold text-zinc-900 dark:text-zinc-50 truncate">
                  {user.name}
                </h1>
                <span className="px-1.5 py-0.5 rounded bg-[#EFECE4] dark:bg-zinc-800 border border-zinc-800/15 dark:border-zinc-700 font-mono text-[9px] font-medium uppercase text-zinc-600 dark:text-zinc-400 flex-shrink-0">
                  {user.category}
                </span>
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                {user.role}
              </p>
            </div>
          </div>

          {/* 4 Menu Options Stacked Left */}
          <nav className="space-y-1" aria-label="Admin sections">
            <p className="px-2.5 pb-1 font-mono text-[10px] font-medium uppercase tracking-wider text-zinc-400">
              Console Menu
            </p>
            {NAV_ITEMS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`w-full min-h-[36px] flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer text-left ${
                    active
                      ? "bg-[#E8F0FE] dark:bg-blue-950/50 text-[#1967D2] dark:text-[#8ab4f8] border-[1.5px] border-[#1967D2]/30 shadow-[2px_2px_0px_0px_rgba(25,103,210,0.12)] font-semibold"
                      : "text-zinc-700 dark:text-zinc-300 hover:bg-[#EFECE4] dark:hover:bg-zinc-800/70 border border-transparent"
                  }`}
                >
                  <Icon className="w-4 h-4 flex-shrink-0" strokeWidth={1.75} />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Quick Stats Strip */}
          <div className={`${RETRO_SUBCARD} p-2.5 grid grid-cols-3 gap-2 text-center`}>
            <div>
              <p className="font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                {events.length}
              </p>
              <p className="text-[10px] text-zinc-500">Events</p>
            </div>
            <div className="border-x border-zinc-800/10 dark:border-zinc-800">
              <p className="font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                {rsvps.length}
              </p>
              <p className="text-[10px] text-zinc-500">RSVPs</p>
            </div>
            <div>
              <p className="font-mono text-sm font-semibold text-[#137333] dark:text-emerald-400 tabular-nums">
                {attendedCount}
              </p>
              <p className="text-[10px] text-zinc-500">Present</p>
            </div>
          </div>
        </div>

        {/* Sidebar Bottom Utility Actions */}
        <div className="pt-3 border-t border-zinc-800/10 dark:border-zinc-800 space-y-2">
          {activeSheetUrl && (
            <a
              href={activeSheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`${RETRO_BTN_SECONDARY} w-full min-h-[36px] inline-flex items-center justify-between px-3 py-1.5 text-xs font-medium`}
            >
              <span className="inline-flex items-center gap-2">
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#137333] dark:text-emerald-400" />
                <span>Open Google Sheet</span>
              </span>
              <ExternalLink className="w-3 h-3 text-zinc-400" />
            </a>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={loadDashboardData}
              className={`${RETRO_BTN_SECONDARY} min-h-[36px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="min-h-[36px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border-[1.5px] border-red-300/60 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 hover:bg-red-100/80 text-red-700 dark:text-red-300 text-xs font-medium transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </aside>

      {/* RIGHT FULL-WIDTH WORKSPACE */}
      <div className="flex-1 min-w-0 p-3.5 sm:p-6 lg:p-8 md:pr-14 pb-24 md:pb-10 space-y-5">
          {/* TAB 1: EVENTS & DYNAMIC RSVP FORM BUILDER */}
          {activeTab === "events" && (
            <section className="space-y-5">
              {!editingEvent ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-1 p-1 rounded-lg border-[1.5px] border-zinc-800/15 dark:border-zinc-700 bg-[#F2F1EC] dark:bg-zinc-900">
                      {(
                        [
                          { id: "all", label: `All (${events.length})` },
                          { id: "upcoming", label: `Recent / Upcoming (${upcomingEvents.length})` },
                          { id: "past", label: `Past (${pastEvents.length})` },
                        ] as const
                      ).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setEventFilter(f.id)}
                          className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer tabular-nums ${
                            eventFilter === f.id
                              ? "bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs border border-zinc-800/10"
                              : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200"
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>

                    <span className="text-xs text-zinc-500">
                      Events are managed in codebase — toggle visibility, phase &amp; preview here.
                    </span>
                  </div>

                  {/* Recent / Upcoming Events Section */}
                  {(eventFilter === "all" || eventFilter === "upcoming") && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h2 className="font-heading text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                          Recent &amp; Upcoming Events
                        </h2>
                        <span className="font-mono text-xs text-zinc-500 tabular-nums">
                          {upcomingEvents.length} {upcomingEvents.length === 1 ? "event" : "events"}
                        </span>
                      </div>
                      {upcomingEvents.length === 0 ? (
                        <div className={`${RETRO_CARD} p-6 text-center text-xs text-zinc-500 border-dashed`}>
                          No upcoming events yet. Click &quot;New event&quot; to create one.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                          {upcomingEvents.map(renderEventCard)}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Past Events Section (Date-wise Serial) */}
                  {(eventFilter === "all" || eventFilter === "past") && pastEvents.length > 0 && (
                    <div className="space-y-3 pt-1">
                      <div className="flex items-center justify-between">
                        <h2 className="font-heading text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                          Past Events (Latest First)
                        </h2>
                        <span className="font-mono text-xs text-zinc-500 tabular-nums">
                          {pastEvents.length} events
                        </span>
                      </div>
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                        {pastEvents.map(renderEventCard)}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                /* EVENT + FORM BUILDER EDITOR */
                <div className={`${RETRO_CARD} p-4 sm:p-6 space-y-6`}>
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/10 dark:border-zinc-800 pb-3">
                    <h2 className="font-heading text-lg font-semibold text-zinc-900 dark:text-zinc-50">
                      {editingEvent.id ? "Edit event & RSVP form" : "Create new event"}
                    </h2>
                    <button
                      type="button"
                      onClick={() => setEditingEvent(null)}
                      className={`${RETRO_BTN_SECONDARY} px-3 py-1.5 text-xs font-medium`}
                    >
                      Back to list
                    </button>
                  </div>

                  {eventToast && (
                    <div className="p-3 rounded-lg border border-[#34A853]/30 bg-[#E6F4EA] dark:bg-emerald-950/40 text-[#137333] dark:text-emerald-300 text-xs font-medium flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{eventToast}</span>
                    </div>
                  )}

                  {/* Event Core Details */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="sm:col-span-2 space-y-1.5">
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        Event title *
                      </label>
                      <input
                        type="text"
                        value={editingEvent.title}
                        onChange={(e) => setEditingEvent({ ...editingEvent, title: e.target.value })}
                        placeholder="e.g. Build with AI: Gemini Workshop"
                        className={`${RETRO_INPUT} w-full min-h-[42px] px-3 py-2 text-sm`}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        Date
                      </label>
                      <input
                        type="date"
                        value={editingEvent.date}
                        onChange={(e) => setEditingEvent({ ...editingEvent, date: e.target.value })}
                        className={`${RETRO_INPUT} w-full min-h-[42px] px-3 py-2 text-sm`}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        Time
                      </label>
                      <input
                        type="text"
                        value={editingEvent.time || ""}
                        onChange={(e) => setEditingEvent({ ...editingEvent, time: e.target.value })}
                        placeholder="e.g. 4:00 – 5:30 PM (IST)"
                        className={`${RETRO_INPUT} w-full min-h-[42px] px-3 py-2 text-sm`}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        Short location
                      </label>
                      <input
                        type="text"
                        value={editingEvent.location}
                        onChange={(e) => setEditingEvent({ ...editingEvent, location: e.target.value })}
                        placeholder="e.g. C BLOCK, BPPIMT Campus"
                        className={`${RETRO_INPUT} w-full min-h-[42px] px-3 py-2 text-sm`}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        Category tag
                      </label>
                      <input
                        type="text"
                        value={editingEvent.tag || ""}
                        onChange={(e) => setEditingEvent({ ...editingEvent, tag: e.target.value })}
                        placeholder="Workshop / Hackathon / Study Jam"
                        className={`${RETRO_INPUT} w-full min-h-[42px] px-3 py-2 text-sm`}
                      />
                    </div>

                    <div className="sm:col-span-2 space-y-1.5">
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        Short description
                      </label>
                      <textarea
                        rows={2}
                        value={editingEvent.shortDescription}
                        onChange={(e) =>
                          setEditingEvent({ ...editingEvent, shortDescription: e.target.value })
                        }
                        placeholder="One or two sentences shown on the event card..."
                        className={`${RETRO_INPUT} w-full px-3 py-2 text-sm`}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        Highlights (one per line)
                      </label>
                      <textarea
                        rows={3}
                        value={highlightsText}
                        onChange={(e) => setHighlightsText(e.target.value)}
                        placeholder="Hands-on Gemini API lab&#10;Live Q&A with Leads"
                        className={`${RETRO_INPUT} w-full px-3 py-2 text-sm`}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        Prerequisites (one per line)
                      </label>
                      <textarea
                        rows={3}
                        value={prereqsText}
                        onChange={(e) => setPrereqsText(e.target.value)}
                        placeholder="Bring your laptop&#10;Active Google account"
                        className={`${RETRO_INPUT} w-full px-3 py-2 text-sm`}
                      />
                    </div>

                    {/* Thumbnail Upload + Ratio Guide + Framing Controls */}
                    <div className="space-y-2.5">
                      <div>
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                          Event thumbnail (upload or URL)
                        </label>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                          Recommended: <span className="font-mono font-medium">16:9 Landscape (1200×675 px)</span> · PNG, JPG, or WEBP
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <label className={`${RETRO_BTN_SECONDARY} inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium min-h-[38px]`}>
                          <Upload className="w-4 h-4" />
                          <span>Upload image</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif"
                            onChange={handleThumbnailUpload}
                            className="hidden"
                          />
                        </label>
                        {editingEvent.thumbnailUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setEditingEvent({
                                ...editingEvent,
                                thumbnailUrl: "",
                                thumbnailPosition: "50% 50%",
                                thumbnailFit: "cover",
                              })
                            }
                            className="px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs text-zinc-600 dark:text-zinc-400 cursor-pointer"
                          >
                            Clear thumbnail
                          </button>
                        )}
                      </div>
                      <input
                        type="url"
                        value={
                          editingEvent.thumbnailUrl?.startsWith("data:")
                            ? ""
                            : editingEvent.thumbnailUrl || ""
                        }
                        onChange={(e) =>
                          setEditingEvent({ ...editingEvent, thumbnailUrl: e.target.value })
                        }
                        placeholder="Or paste image URL (https://...)"
                        className={`${RETRO_INPUT} w-full min-h-[38px] px-3 py-1.5 text-xs`}
                      />
                      {editingEvent.thumbnailUrl && (
                        <div className={`${RETRO_SUBCARD} p-3 space-y-2.5`}>
                          <div className="relative w-full aspect-video rounded-lg border border-zinc-800/15 dark:border-zinc-700 bg-zinc-900 overflow-hidden">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={editingEvent.thumbnailUrl}
                              alt="Thumbnail preview"
                              className="w-full h-full"
                              style={{
                                objectFit:
                                  editingEvent.thumbnailFit === "contain" ? "contain" : "cover",
                                objectPosition: editingEvent.thumbnailPosition || "50% 50%",
                              }}
                            />
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingEvent({ ...editingEvent, thumbnailFit: "cover" })
                                }
                                className={`px-2.5 py-1 rounded text-[11px] font-medium border cursor-pointer ${
                                  (editingEvent.thumbnailFit || "cover") === "cover"
                                    ? "bg-[#E8F0FE] text-[#1967D2] border-[#1967D2]/30"
                                    : "bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border-zinc-300 dark:border-zinc-700"
                                }`}
                              >
                                Fill Frame
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingEvent({ ...editingEvent, thumbnailFit: "contain" })
                                }
                                className={`px-2.5 py-1 rounded text-[11px] font-medium border cursor-pointer ${
                                  editingEvent.thumbnailFit === "contain"
                                    ? "bg-[#E8F0FE] text-[#1967D2] border-[#1967D2]/30"
                                    : "bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border-zinc-300 dark:border-zinc-700"
                                }`}
                              >
                                Fit Full Image
                              </button>
                            </div>

                            {(editingEvent.thumbnailFit || "cover") === "cover" && (
                              <div className="flex items-center gap-1">
                                {[
                                  { label: "Top", pos: "50% 0%" },
                                  { label: "Center", pos: "50% 50%" },
                                  { label: "Bottom", pos: "50% 100%" },
                                ].map((preset) => (
                                  <button
                                    key={preset.label}
                                    type="button"
                                    onClick={() =>
                                      setEditingEvent({
                                        ...editingEvent,
                                        thumbnailPosition: preset.pos,
                                      })
                                    }
                                    className={`px-2 py-1 rounded text-[11px] font-medium border cursor-pointer ${
                                      (editingEvent.thumbnailPosition || "50% 50%") === preset.pos
                                        ? "bg-zinc-800 text-white border-zinc-800"
                                        : "bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border-zinc-300 dark:border-zinc-700"
                                    }`}
                                  >
                                    {preset.label}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>

                          {(editingEvent.thumbnailFit || "cover") === "cover" && (
                            <div className="flex items-center gap-2.5">
                              <span className="text-[11px] text-zinc-500 whitespace-nowrap">
                                Adjust crop
                              </span>
                              <input
                                type="range"
                                min={0}
                                max={100}
                                value={parseInt(
                                  (editingEvent.thumbnailPosition || "50% 50%")
                                    .split(" ")[1]
                                    ?.replace("%", "") || "50",
                                  10
                                )}
                                onChange={(e) =>
                                  setEditingEvent({
                                    ...editingEvent,
                                    thumbnailPosition: `50% ${e.target.value}%`,
                                  })
                                }
                                className="w-full accent-[#2b6cb0] cursor-pointer"
                              />
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="space-y-3">
                      <div className="space-y-1.5">
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                          Fallback banner style
                        </label>
                        <CustomSelect
                          variant="retro"
                          label="Fallback banner style"
                          value={editingEvent.bannerStyle || "featured"}
                          onChange={(nextVal) =>
                            setEditingEvent({
                              ...editingEvent,
                              bannerStyle: nextVal as AdminEvent["bannerStyle"],
                            })
                          }
                          className="min-h-[42px] px-3 py-2 text-sm"
                          options={[
                            { value: "featured", label: "GDG Featured (Build. Learn. Connect.)" },
                            { value: "genai", label: "GenAI Study Jams" },
                            { value: "techsprint", label: "TechSprint Dark" },
                            { value: "techfest", label: "TechFest" },
                            { value: "design", label: "Design Workshop" },
                          ]}
                        />
                      </div>

                      {/* Registration On/Off & Status Toggles */}
                      <div className={`${RETRO_SUBCARD} p-3 flex flex-wrap gap-4`}>
                        <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-800 dark:text-zinc-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={!editingEvent.rsvpClosed}
                            onChange={(e) =>
                              setEditingEvent({
                                ...editingEvent,
                                rsvpClosed: !e.target.checked,
                                rsvpEnabled: e.target.checked,
                              })
                            }
                            className="w-4 h-4 accent-[#2b6cb0]"
                          />
                          <span>RSVP Registration Open</span>
                        </label>
                        <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-800 dark:text-zinc-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editingEvent.status === "upcoming"}
                            onChange={(e) =>
                              setEditingEvent({
                                ...editingEvent,
                                status: e.target.checked ? "upcoming" : "past",
                              })
                            }
                            className="w-4 h-4 accent-[#2b6cb0]"
                          />
                          <span>Upcoming / Recent Event</span>
                        </label>
                        <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-800 dark:text-zinc-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(editingEvent.certificateAvailable)}
                            onChange={(e) =>
                              setEditingEvent({
                                ...editingEvent,
                                certificateAvailable: e.target.checked,
                              })
                            }
                            className="w-4 h-4 accent-[#1a73e8]"
                          />
                          <span>Certificates Open</span>
                        </label>
                        <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-800 dark:text-zinc-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(editingEvent.deleteLocked)}
                            onChange={(e) =>
                              setEditingEvent({
                                ...editingEvent,
                                deleteLocked: e.target.checked,
                              })
                            }
                            className="w-4 h-4 accent-[#b91c1c]"
                          />
                          <span>Lock / Hide Delete Button</span>
                        </label>
                      </div>
                    </div>

                    {/* Run Dev & Registration Cap Controls */}
                    <div className="pt-3 border-t border-zinc-800/10 dark:border-zinc-800 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                      <div>
                        <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                          Display Cap (Public)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={editingEvent.displayCap ?? ""}
                          onChange={(e) =>
                            setEditingEvent({
                              ...editingEvent,
                              displayCap: e.target.value ? Number(e.target.value) : undefined,
                            })
                          }
                          placeholder="e.g. 100"
                          className={`${RETRO_INPUT} w-full px-3 py-1.5 text-xs`}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                          Hard Cap (Backend)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={editingEvent.hardCap ?? ""}
                          onChange={(e) =>
                            setEditingEvent({
                              ...editingEvent,
                              hardCap: e.target.value ? Number(e.target.value) : undefined,
                            })
                          }
                          placeholder="e.g. 120"
                          className={`${RETRO_INPUT} w-full px-3 py-1.5 text-xs`}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                          Registration Mode
                        </label>
                        <CustomSelect
                          variant="retro"
                          label="Registration Mode"
                          value={editingEvent.rsvpPhase || ""}
                          onChange={(nextVal) =>
                            setEditingEvent({
                              ...editingEvent,
                              rsvpPhase:
                                nextVal === "registration" || nextVal === "rsvp_open"
                                  ? nextVal
                                  : undefined,
                            })
                          }
                          className="min-h-[36px] px-3 py-1.5 text-xs"
                          options={[
                            { value: "", label: "Instant QR Pass (Default)" },
                            { value: "registration", label: "Phase A: Registration Only" },
                            { value: "rsvp_open", label: "Phase B: RSVP + Squad QR Open" },
                          ]}
                        />
                      </div>
                      <label className="flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 cursor-pointer pb-1.5">
                        <input
                          type="checkbox"
                          checked={Boolean(editingEvent.isRunDev)}
                          onChange={(e) =>
                            setEditingEvent({
                              ...editingEvent,
                              isRunDev: e.target.checked,
                              relayConfig:
                                e.target.checked && !editingEvent.relayConfig
                                  ? structuredClone(DEFAULT_RELAY_CONFIG)
                                  : editingEvent.relayConfig,
                            })
                          }
                          className="w-4 h-4 accent-[#1a73e8]"
                        />
                        <span>Enable 4-Round Relay</span>
                      </label>
                    </div>
                  </div>

                  {/* 4-Round GDG Run Dev Relay Config (Pre-configured) */}
                  {editingEvent.isRunDev && (() => {
                    const relay: RelayConfig =
                      editingEvent.relayConfig || DEFAULT_RELAY_CONFIG;
                    const updateRelay = (next: RelayConfig) =>
                      setEditingEvent({ ...editingEvent, relayConfig: next });

                    const updateRound = (
                      key: "round1" | "round2" | "round3",
                      field: "title" | "brief" | "hint",
                      val: string
                    ) => {
                      updateRelay({
                        ...relay,
                        [key]: { ...relay[key], [field]: val },
                      });
                    };

                    const updateQuestion = (
                      qIdx: number,
                      patch: Partial<RelayQuizQuestion>
                    ) => {
                      const nextQs = relay.round4.questions.map((q, i) =>
                        i === qIdx ? { ...q, ...patch } : q
                      );
                      updateRelay({
                        ...relay,
                        round4: { ...relay.round4, questions: nextQs },
                      });
                    };

                    const addQuestion = () => {
                      const newQ: RelayQuizQuestion = {
                        id: `q_${Date.now()}`,
                        topic: "General",
                        question: "",
                        options: ["", "", "", ""],
                        correctIndex: 0,
                      };
                      updateRelay({
                        ...relay,
                        round4: {
                          ...relay.round4,
                          questions: [...relay.round4.questions, newQ],
                        },
                      });
                    };

                    const removeQuestion = (qIdx: number) => {
                      updateRelay({
                        ...relay,
                        round4: {
                          ...relay.round4,
                          questions: relay.round4.questions.filter((_, i) => i !== qIdx),
                        },
                      });
                    };

                    return (
                      <div className="pt-4 border-t border-zinc-800/10 dark:border-zinc-800 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h3 className="font-heading text-base font-semibold text-zinc-900 dark:text-zinc-50">
                              4-Round GDG Run Dev Relay Setup
                            </h3>
                            <p className="text-xs text-zinc-500">
                              Pre-configured 4-round contest (Material Sketch → Gemini Forge → Cloud Run → GCP Gauntlet). Edit any details if needed.
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                              Timer (min)
                            </label>
                            <input
                              type="number"
                              min={5}
                              max={240}
                              value={relay.durationMinutes}
                              onChange={(e) =>
                                updateRelay({
                                  ...relay,
                                  durationMinutes: Number(e.target.value) || 40,
                                })
                              }
                              className="w-20 rounded-xl border border-zinc-800/20 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          {(
                            [
                              { key: "round1", label: "Round 1 (Design / Figma)" },
                              { key: "round2", label: "Round 2 (Prototype / Build)" },
                              { key: "round3", label: "Round 3 (Deploy & Ship)" },
                            ] as const
                          ).map(({ key, label }) => (
                            <div key={key} className={`${RETRO_SUBCARD} p-3 space-y-2`}>
                              <p className="text-xs font-semibold text-[#1a73e8]">{label}</p>
                              <input
                                type="text"
                                value={relay[key].title}
                                onChange={(e) => updateRound(key, "title", e.target.value)}
                                placeholder="Round title"
                                className="w-full rounded-xl border border-zinc-800/20 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs"
                              />
                              <textarea
                                rows={3}
                                value={relay[key].brief}
                                onChange={(e) => updateRound(key, "brief", e.target.value)}
                                placeholder="What should squads do in this round?"
                                className="w-full rounded-xl border border-zinc-800/20 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs"
                              />
                              <input
                                type="text"
                                value={relay[key].hint || ""}
                                onChange={(e) => updateRound(key, "hint", e.target.value)}
                                placeholder="Hint / constraint (optional)"
                                className="w-full rounded-xl border border-zinc-800/20 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs"
                              />
                            </div>
                          ))}
                        </div>

                        {/* Round 4: GCP Gauntlet Quiz */}
                        <div className={`${RETRO_SUBCARD} p-3.5 space-y-3`}>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <p className="text-xs font-semibold text-[#1a73e8]">
                                Round 4 (GCP Gauntlet Quiz &amp; Pass Rules)
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <label className="text-[11px] text-zinc-500">Pass Score</label>
                              <input
                                type="number"
                                min={1}
                                max={Math.max(1, relay.round4.questions.length)}
                                value={relay.round4.passScore}
                                onChange={(e) =>
                                  updateRelay({
                                    ...relay,
                                    round4: {
                                      ...relay.round4,
                                      passScore: Number(e.target.value) || 1,
                                    },
                                  })
                                }
                                className="w-16 rounded-xl border border-zinc-800/20 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1 text-xs"
                              />
                              <label className="text-[11px] text-zinc-500">Lock (sec)</label>
                              <input
                                type="number"
                                min={5}
                                max={300}
                                value={relay.round4.lockSeconds}
                                onChange={(e) =>
                                  updateRelay({
                                    ...relay,
                                    round4: {
                                      ...relay.round4,
                                      lockSeconds: Number(e.target.value) || 20,
                                    },
                                  })
                                }
                                className="w-16 rounded-xl border border-zinc-800/20 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1 text-xs"
                              />
                              <button
                                type="button"
                                onClick={addQuestion}
                                className={`${RETRO_BTN_SECONDARY} inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium`}
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Add quiz question</span>
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={relay.round4.title}
                              onChange={(e) =>
                                updateRelay({
                                  ...relay,
                                  round4: { ...relay.round4, title: e.target.value },
                                })
                              }
                              placeholder="Round 4 title"
                              className="rounded-xl border border-zinc-800/20 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs"
                            />
                            <input
                              type="text"
                              value={relay.round4.brief}
                              onChange={(e) =>
                                updateRelay({
                                  ...relay,
                                  round4: { ...relay.round4, brief: e.target.value },
                                })
                              }
                              placeholder="Round 4 instructions"
                              className="rounded-xl border border-zinc-800/20 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs"
                            />
                          </div>

                          <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                            {relay.round4.questions.map((q, qIdx) => (
                              <div
                                key={q.id}
                                className="rounded-xl border border-zinc-800/15 dark:border-zinc-700 bg-white dark:bg-zinc-900/70 p-2.5 space-y-2"
                              >
                                <div className="flex items-center gap-2">
                                  <span className="text-[11px] font-semibold text-zinc-500">
                                    Q{qIdx + 1}
                                  </span>
                                  <input
                                    type="text"
                                    value={q.topic}
                                    onChange={(e) =>
                                      updateQuestion(qIdx, { topic: e.target.value })
                                    }
                                    placeholder="Topic"
                                    className="w-32 rounded-lg border border-zinc-800/20 dark:border-zinc-700 bg-transparent px-2 py-1 text-xs"
                                  />
                                  <input
                                    type="text"
                                    value={q.question}
                                    onChange={(e) =>
                                      updateQuestion(qIdx, { question: e.target.value })
                                    }
                                    placeholder="Question text"
                                    className="flex-1 rounded-lg border border-zinc-800/20 dark:border-zinc-700 bg-transparent px-2 py-1 text-xs"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => removeQuestion(qIdx)}
                                    className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                                    title="Remove question"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                  {q.options.map((opt, oIdx) => (
                                    <div key={oIdx} className="flex items-center gap-1.5">
                                      <input
                                        type="radio"
                                        name={`correct_${q.id}`}
                                        checked={q.correctIndex === oIdx}
                                        onChange={() =>
                                          updateQuestion(qIdx, { correctIndex: oIdx })
                                        }
                                        title="Mark as correct answer"
                                        className="accent-[#1a73e8]"
                                      />
                                      <input
                                        type="text"
                                        value={opt}
                                        onChange={(e) => {
                                          const nextOpts = [...q.options] as [
                                            string,
                                            string,
                                            string,
                                            string,
                                          ];
                                          nextOpts[oIdx] = e.target.value;
                                          updateQuestion(qIdx, { options: nextOpts });
                                        }}
                                        placeholder={`Option ${String.fromCharCode(65 + oIdx)}`}
                                        className="flex-1 rounded-lg border border-zinc-800/20 dark:border-zinc-700 bg-transparent px-2 py-1 text-xs"
                                      />
                                    </div>
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Dynamic RSVP Form Builder */}
                  <div className="pt-4 border-t border-zinc-800/10 dark:border-zinc-800 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-heading text-base font-semibold text-zinc-900 dark:text-zinc-50">
                          Dynamic RSVP Form Builder
                        </h3>
                        <p className="text-xs text-zinc-500">
                          Customize the fields students fill out. Responses sync to Google Sheets.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleAddRsvpField}
                        className={`${RETRO_BTN_SECONDARY} inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium min-h-[38px]`}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add question</span>
                      </button>
                    </div>

                    <div className="space-y-2.5">
                      {(editingEvent.rsvpFields || []).map((field, idx) => (
                        <div key={field.id} className={`${RETRO_SUBCARD} p-3 space-y-2`}>
                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                            <input
                              type="text"
                              value={field.label}
                              onChange={(e) =>
                                handleUpdateRsvpField(idx, { label: e.target.value })
                              }
                              placeholder="Field label"
                              className={`${RETRO_INPUT} sm:col-span-5 min-h-[38px] px-3 py-1.5 text-xs font-medium`}
                            />
                            <div className="sm:col-span-3">
                              <CustomSelect
                                variant="retro"
                                label="Field type"
                                value={field.type}
                                onChange={(nextVal) =>
                                  handleUpdateRsvpField(idx, {
                                    type: nextVal as RsvpFieldType,
                                  })
                                }
                                className="min-h-[38px] px-2.5 py-1.5 text-xs"
                                options={[
                                  { value: "text", label: "Short text" },
                                  { value: "email", label: "Email" },
                                  { value: "tel", label: "Phone / WhatsApp" },
                                  { value: "number", label: "Number" },
                                  { value: "select", label: "Dropdown" },
                                  { value: "textarea", label: "Long answer" },
                                  { value: "checkbox", label: "Checkbox" },
                                ]}
                              />
                            </div>
                            <label className="sm:col-span-2 inline-flex items-center gap-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={field.required}
                                onChange={(e) =>
                                  handleUpdateRsvpField(idx, { required: e.target.checked })
                                }
                                className="w-4 h-4 accent-[#2b6cb0]"
                              />
                              <span>Required</span>
                            </label>
                            <div className="sm:col-span-2 flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => handleMoveRsvpField(idx, -1)}
                                className="p-1.5 rounded border border-zinc-800/15 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 cursor-pointer"
                                aria-label="Move up"
                              >
                                <ChevronUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleMoveRsvpField(idx, 1)}
                                className="p-1.5 rounded border border-zinc-800/15 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 cursor-pointer"
                                aria-label="Move down"
                              >
                                <ChevronDown className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveRsvpField(idx)}
                                className="p-1.5 rounded border border-zinc-800/15 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-red-600 dark:text-red-400 cursor-pointer"
                                aria-label="Remove field"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {field.type === "select" && (
                            <input
                              type="text"
                              value={(field.options || []).join(", ")}
                              onChange={(e) =>
                                handleUpdateRsvpField(idx, {
                                  options: e.target.value
                                    .split(",")
                                    .map((s) => s.trim())
                                    .filter(Boolean),
                                })
                              }
                              placeholder="Dropdown options separated by comma (e.g. CSE, IT, ECE)"
                              className={`${RETRO_INPUT} w-full min-h-[36px] px-3 py-1 text-xs`}
                            />
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Save / Preview Buttons */}
                  <div className="flex flex-col sm:flex-row gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => handleSaveEvent(false)}
                      disabled={savingEvent}
                      className={`${RETRO_BTN_PRIMARY} flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium disabled:opacity-60`}
                    >
                      {savingEvent ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Save className="w-4 h-4" />
                      )}
                      <span>Save event</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveEvent(true)}
                      disabled={savingEvent}
                      className={`${RETRO_BTN_SECONDARY} flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium disabled:opacity-60`}
                    >
                      <Eye className="w-4 h-4" />
                      <span>Save &amp; preview as student</span>
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* TAB 2: STUDENT PREVIEW & TEST FLOW */}
          {activeTab === "preview" && (
            <section className="space-y-4">
              <div className={`${RETRO_CARD} p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3`}>
                <div>
                  <h2 className="font-heading text-base font-semibold text-zinc-900 dark:text-zinc-50">
                    Select event to preview as student
                  </h2>
                  <p className="text-xs text-zinc-500">
                    Fill out the form, get the QR pass, and delete test entries in 1 click.
                  </p>
                </div>
                <div className="w-full sm:w-auto sm:min-w-[240px]">
                  <CustomSelect
                    variant="retro"
                    label="Select event to preview"
                    value={previewEvent.id}
                    onChange={(nextVal) => setPreviewEventId(nextVal)}
                    className="min-h-[40px] px-3 py-2 text-xs sm:text-sm font-medium"
                    options={events.map((ev) => ({
                      value: ev.id,
                      label: ev.title,
                    }))}
                  />
                </div>
              </div>

              <StudentRsvpFlow
                key={previewEvent.id}
                event={previewEvent}
                isPreviewMode={true}
                onTestRsvpCreated={() => {
                  loadDashboardData();
                }}
                onDeleteTestRsvp={async (ticketId) => {
                  await handleDeleteRsvp(ticketId);
                }}
              />
            </section>
          )}

          {/* TAB 3: MOBILE QR ATTENDANCE SCANNER */}
          {activeTab === "scanner" && (
            <section className="space-y-4">
              <div className={`${RETRO_CARD} p-4 sm:p-6 space-y-4`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-heading text-lg font-semibold text-zinc-900 dark:text-zinc-50 flex items-center gap-2">
                      <QrCode className="w-5 h-5 text-[#2b6cb0] dark:text-[#8ab4f8]" />
                      <span>QR Attendance Scanner</span>
                    </h2>
                    <p className="text-xs text-zinc-500">
                      Point your phone camera at a student&apos;s QR pass to mark attendance.
                    </p>
                  </div>
                  <div className="w-full sm:w-auto sm:min-w-[200px]">
                    <CustomSelect
                      variant="retro"
                      label="Filter scanner by event"
                      value={scanEventFilter}
                      onChange={(nextVal) => setScanEventFilter(nextVal)}
                      className="min-h-[40px] px-3 py-2 text-xs font-medium"
                      options={[
                        { value: "", label: "All events" },
                        ...events.map((ev) => ({
                          value: ev.id,
                          label: ev.title,
                        })),
                      ]}
                    />
                  </div>
                </div>

                {/* Camera Viewfinder */}
                <div className="relative w-full max-w-md mx-auto aspect-square rounded-xl border-[1.5px] border-zinc-800/25 dark:border-zinc-700 bg-zinc-950 overflow-hidden flex items-center justify-center">
                  {cameraActive ? (
                    <>
                      <video
                        ref={videoRef}
                        playsInline
                        muted
                        className="w-full h-full object-cover"
                      />
                      {/* Live Scanning Viewfinder Overlay */}
                      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-between p-4">
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-black/70 text-white text-xs font-medium backdrop-blur-xs border border-white/15">
                          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                          <span>Scanning QR Code...</span>
                        </div>
                        <div className="relative w-52 h-52 sm:w-60 sm:h-60">
                          <span className="absolute top-0 left-0 w-7 h-7 border-t-4 border-l-4 border-[#4285F4] rounded-tl-xl" />
                          <span className="absolute top-0 right-0 w-7 h-7 border-t-4 border-r-4 border-[#4285F4] rounded-tr-xl" />
                          <span className="absolute bottom-0 left-0 w-7 h-7 border-b-4 border-l-4 border-[#34A853] rounded-bl-xl" />
                          <span className="absolute bottom-0 right-0 w-7 h-7 border-b-4 border-r-4 border-[#34A853] rounded-br-xl" />
                          <div className="absolute inset-x-2 top-1/2 -translate-y-1/2 h-0.5 bg-gradient-to-r from-transparent via-[#4285F4] to-transparent shadow-[0_0_12px_2px_rgba(66,133,244,0.8)] animate-pulse" />
                        </div>
                        <span className="text-[11px] text-white/80 bg-black/50 px-2.5 py-0.5 rounded-full">
                          Align QR inside frame
                        </span>
                      </div>
                    </>
                  ) : (
                    <div className="text-center p-6 space-y-3 text-zinc-400">
                      <Camera className="w-10 h-10 mx-auto text-zinc-400" strokeWidth={1.5} />
                      <p className="text-xs sm:text-sm">
                        Tap below to open your rear camera and scan student QR passes.
                      </p>
                    </div>
                  )}
                </div>

                <div className="flex justify-center">
                  {cameraActive ? (
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="min-h-[44px] px-6 py-2.5 rounded-lg border-[1.5px] border-red-800/30 bg-red-600 hover:bg-red-700 text-white text-sm font-medium transition-colors cursor-pointer"
                    >
                      Stop camera
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={startCamera}
                      className={`${RETRO_BTN_PRIMARY} min-h-[44px] inline-flex items-center gap-2 px-6 py-2.5 text-sm font-medium`}
                    >
                      <Camera className="w-4 h-4" />
                      <span>Start QR camera</span>
                    </button>
                  )}
                </div>

                {cameraError && (
                  <p className="text-xs text-center text-amber-800 dark:text-amber-300 bg-[#FEF7E0] dark:bg-amber-950/30 p-2.5 rounded-lg border border-amber-300/60 dark:border-amber-800/60">
                    {cameraError}
                  </p>
                )}

                {/* Scan Feedback Banner */}
                {scanResult && (
                  <div
                    className={`p-3.5 rounded-lg border space-y-1 ${
                      scanResult.type === "success"
                        ? "bg-[#E6F4EA] dark:bg-emerald-950/30 border-[#34A853]/30 text-[#137333] dark:text-emerald-200"
                        : scanResult.type === "warn"
                        ? "bg-[#FEF7E0] dark:bg-amber-950/30 border-amber-300/60 text-amber-900 dark:text-amber-200"
                        : "bg-red-50 dark:bg-red-950/30 border-red-300/60 text-red-800 dark:text-red-200"
                    }`}
                  >
                    <p className="text-xs sm:text-sm font-semibold">{scanResult.message}</p>
                    {scanResult.rsvp && (
                      <p className="text-xs font-mono opacity-85">
                        {scanResult.rsvp.ticketId} · {scanResult.rsvp.email}
                      </p>
                    )}
                  </div>
                )}

                {/* Manual Ticket ID / Email Fallback */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    processAttendanceCode(manualCode);
                  }}
                  className="pt-3 border-t border-zinc-800/10 dark:border-zinc-800 flex flex-col sm:flex-row gap-2.5"
                >
                  <input
                    type="text"
                    value={manualCode}
                    onChange={(e) => setManualCode(e.target.value)}
                    placeholder="Manual check-in: enter Ticket ID (GDG-RSVP-...) or email"
                    className={`${RETRO_INPUT} flex-1 min-h-[44px] px-3.5 py-2 text-sm`}
                  />
                  <button
                    type="submit"
                    disabled={checkingIn}
                    className={`${RETRO_BTN_PRIMARY} min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium`}
                  >
                    {checkingIn ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <UserCheck className="w-4 h-4" />
                    )}
                    <span>Mark present</span>
                  </button>
                </form>
              </div>
            </section>
          )}

          {/* TAB 4: GOOGLE SHEETS INTEGRATION & LIVE ROSTER */}
          {activeTab === "sheets" && (
            <section className="space-y-4">
              {/* Google Sheets Connection Card */}
              <div className={`${RETRO_CARD} p-4 sm:p-6 space-y-4`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-heading text-lg font-semibold text-zinc-900 dark:text-zinc-50 flex items-center gap-2">
                      <FileSpreadsheet className="w-5 h-5 text-[#137333] dark:text-emerald-400" />
                      <span>Google Sheets live sync</span>
                    </h2>
                    <p className="text-xs text-zinc-500">
                      Connect your chapter Google Sheet so every RSVP and QR scan updates automatically.
                    </p>
                  </div>
                  {config.googleSheetUrl && (
                    <a
                      href={config.googleSheetUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border-[1.5px] border-[#137333]/30 bg-[#E6F4EA] hover:bg-[#d7eedd] text-[#137333] text-xs font-medium transition-colors"
                    >
                      <span>Open live Google Sheet</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>

                <form onSubmit={handleSaveConfig} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Google Sheet URL
                    </label>
                    <input
                      type="url"
                      value={sheetUrlInput}
                      onChange={(e) => setSheetUrlInput(e.target.value)}
                      placeholder="https://docs.google.com/spreadsheets/d/..."
                      className={`${RETRO_INPUT} w-full min-h-[42px] px-3 py-2 text-xs sm:text-sm`}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Apps Script Web App URL
                    </label>
                    <input
                      type="url"
                      value={appsScriptInput}
                      onChange={(e) => setAppsScriptInput(e.target.value)}
                      placeholder="https://script.google.com/macros/s/.../exec"
                      className={`${RETRO_INPUT} w-full min-h-[42px] px-3 py-2 text-xs sm:text-sm`}
                    />
                  </div>
                  <div className="sm:col-span-2 flex flex-wrap items-center gap-2">
                    <button
                      type="submit"
                      disabled={savingConfig}
                      className={`${RETRO_BTN_PRIMARY} min-h-[40px] inline-flex items-center gap-2 px-4 py-2 text-xs font-medium`}
                    >
                      {savingConfig ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Save className="w-3.5 h-3.5" />
                      )}
                      <span>Save sheet connection</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowScriptGuide((v) => !v)}
                      className={`${RETRO_BTN_SECONDARY} min-h-[40px] px-4 py-2 text-xs font-medium`}
                    >
                      {showScriptGuide ? "Hide Apps Script code" : "Setup guide & copy Code.gs"}
                    </button>
                    {configToast && (
                      <span className="text-xs font-medium text-[#137333] dark:text-emerald-400">
                        {configToast}
                      </span>
                    )}
                  </div>
                </form>

                {showScriptGuide && (
                  <div className={`${RETRO_SUBCARD} p-4 space-y-2.5`}>
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        Setup: Extensions &rarr; Apps Script &rarr; Deploy Web App (Anyone)
                      </p>
                      <button
                        type="button"
                        onClick={handleCopyScript}
                        className={`${RETRO_BTN_SECONDARY} inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium`}
                      >
                        {copiedScript ? (
                          <Check className="w-3.5 h-3.5 text-[#137333]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedScript ? "Copied" : "Copy Code.gs"}</span>
                      </button>
                    </div>
                    <pre className="max-h-48 overflow-auto p-3 rounded-lg bg-zinc-900 text-zinc-100 text-[11px] font-mono">
                      {GOOGLE_APPS_SCRIPT_TEMPLATE}
                    </pre>
                  </div>
                )}
              </div>

              {/* Live Roster & Test Data Cleaner */}
              <div className={`${RETRO_CARD} p-4 sm:p-6 space-y-4`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-heading text-base font-semibold text-zinc-900 dark:text-zinc-50 tabular-nums">
                    RSVPs &amp; Attendance Roster ({filteredRsvps.length})
                  </h3>
                  <div className="flex flex-wrap items-center gap-2">
                    {rsvps.some((r) => r.isTest) && (
                      <button
                        type="button"
                        onClick={handleClearAllTestRsvps}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-300/60 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 text-xs font-medium transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Clear test entries</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleExportCsv}
                      className={`${RETRO_BTN_SECONDARY} inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium`}
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export CSV</span>
                    </button>
                  </div>
                </div>

                {/* Filters */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="relative">
                    <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                    <input
                      type="text"
                      value={rosterSearch}
                      onChange={(e) => setRosterSearch(e.target.value)}
                      placeholder="Search name, email, ticket..."
                      className={`${RETRO_INPUT} w-full min-h-[40px] pl-9 pr-3 py-2 text-xs sm:text-sm`}
                    />
                  </div>
                  <div className="w-full sm:w-auto sm:min-w-[180px]">
                    <CustomSelect
                      variant="retro"
                      label="Filter roster by event"
                      value={rosterEventFilter}
                      onChange={(nextVal) => setRosterEventFilter(nextVal)}
                      className="min-h-[40px] px-3 py-2 text-xs sm:text-sm"
                      options={[
                        { value: "", label: "All events" },
                        ...events.map((ev) => ({
                          value: ev.id,
                          label: ev.title,
                        })),
                      ]}
                    />
                  </div>
                  <div className="w-full sm:w-auto sm:min-w-[170px]">
                    <CustomSelect
                      variant="retro"
                      label="Filter roster by status"
                      value={rosterStatusFilter}
                      onChange={(nextVal) =>
                        setRosterStatusFilter(nextVal as typeof rosterStatusFilter)
                      }
                      className="min-h-[40px] px-3 py-2 text-xs sm:text-sm"
                      options={[
                        { value: "all", label: "All statuses" },
                        { value: "attended", label: "Attended only" },
                        { value: "pending", label: "Pending check-in" },
                        { value: "test", label: "Test entries only" },
                      ]}
                    />
                  </div>
                </div>

                {filteredRsvps.length === 0 ? (
                  <div className={`${RETRO_SUBCARD} p-8 text-center text-xs sm:text-sm text-zinc-500 border-dashed`}>
                    No RSVP submissions match your filter yet. Test an RSVP in the Preview tab.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {filteredRsvps.map((r) => (
                      <div
                        key={r.ticketId}
                        className={`${RETRO_SUBCARD} p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3`}
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-heading font-semibold text-sm text-zinc-900 dark:text-zinc-100">
                              {r.name}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-white dark:bg-zinc-900 border border-zinc-800/15 dark:border-zinc-700 font-mono text-[11px] text-zinc-700 dark:text-zinc-300">
                              {r.ticketId}
                            </span>
                            {r.isTest && (
                              <span className="px-2 py-0.5 rounded bg-[#FEF7E0] dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-300/60 dark:border-amber-800/60 text-[11px] font-medium">
                                Test
                              </span>
                            )}
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-medium border ${
                                r.attended
                                  ? "bg-[#E6F4EA] dark:bg-emerald-950/40 text-[#137333] dark:text-emerald-300 border-[#34A853]/30"
                                  : "bg-[#F2F1EC] dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border-zinc-800/15 dark:border-zinc-700"
                              }`}
                            >
                              {r.attended ? "Attended" : "Registered"}
                            </span>
                          </div>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                            {r.email} · {r.eventTitle}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 flex-shrink-0">
                          {!r.attended && (
                            <button
                              type="button"
                              onClick={() => processAttendanceCode(r.ticketId)}
                              className={`${RETRO_BTN_PRIMARY} min-h-[36px] px-3 py-1.5 text-xs font-medium`}
                            >
                              Mark present
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteRsvp(r.ticketId)}
                            aria-label="Delete RSVP"
                            className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-zinc-800/15 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-red-50 text-red-600 dark:text-red-400 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}

          {activeTab === "rundev" && (
            <RunDevAdminPanel events={events} />
          )}
        </div>

      {/* Mobile Sticky Bottom Tab Bar (Thumb-Friendly) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-50 bg-[#FFFEFA]/95 dark:bg-zinc-950/95 backdrop-blur-md border-t border-zinc-800/15 dark:border-zinc-800 px-2 py-1.5 grid grid-cols-5 gap-1">
        {NAV_ITEMS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[46px] flex flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                active
                  ? "bg-[#E8F0FE] dark:bg-blue-950/50 text-[#1967D2] dark:text-[#8ab4f8]"
                  : "text-zinc-600 dark:text-zinc-400"
              }`}
            >
              <Icon className="w-4 h-4" strokeWidth={1.75} />
              <span>{tab.mobileLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
