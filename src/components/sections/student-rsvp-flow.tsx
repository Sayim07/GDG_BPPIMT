"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  Clock,
  MapPin,
  CheckCircle2,
  Download,
  QrCode,
  Eye,
  Trash2,
  ArrowRight,
  AlertCircle,
  Loader2,
  UserCheck,
} from "lucide-react";
import {
  AdminEvent,
  DEFAULT_RSVP_FIELDS,
  RsvpSubmission,
} from "@/lib/admin-types";
import { EventCardBanner } from "@/components/sections/events";
import { RunDevTicketCard } from "@/components/sections/rundev-ticket-card";
import { generateQrMatrix, qrMatrixToSvg } from "@/lib/qr-code";
import { CustomSelect } from "@/components/ui/custom-select";

interface StudentRsvpFlowProps {
  event: AdminEvent;
  isPreviewMode?: boolean;
  onTestRsvpCreated?: (rsvp: RsvpSubmission) => void;
  onDeleteTestRsvp?: (ticketId: string) => Promise<void>;
}

const LEGACY_PLACEHOLDER_MAP: Record<string, string> = {
  "e.g. Soumya Kanrar": "e.g. Sayim Mullick",
  "e.g. name@gmail.com": "e.g. sayimmullick@gmail.com",
  "e.g. 9876543210": "e.g. 83919XXXXX",
};

export function StudentRsvpFlow({
  event,
  isPreviewMode = false,
  onTestRsvpCreated,
  onDeleteTestRsvp,
}: StudentRsvpFlowProps) {
  const fields = useMemo(() => {
    const rawFields =
      event.rsvpFields && event.rsvpFields.length > 0
        ? event.rsvpFields
        : DEFAULT_RSVP_FIELDS;
    return rawFields.map((field) => ({
      ...field,
      placeholder: field.placeholder
        ? (LEGACY_PLACEHOLDER_MAP[field.placeholder] ?? field.placeholder)
        : field.placeholder,
    }));
  }, [event.rsvpFields]);

  const [responses, setResponses] = useState<Record<string, string | boolean>>(() => {
    const init: Record<string, string | boolean> = {};
    for (const f of fields) {
      init[f.id] = f.type === "checkbox" ? false : "";
    }
    return init;
  });

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedRsvp, setSubmittedRsvp] = useState<RsvpSubmission | null>(null);
  const [sheetSynced, setSheetSynced] = useState(false);
  const [deletingTest, setDeletingTest] = useState(false);
  const [seatStats, setSeatStats] = useState<{
    count: number;
    displayCap: number | null;
    seatsRemaining: number | null;
    isFull: boolean;
  } | null>(null);

  // Run Dev Phase B squad lookup
  const [lookupEmail, setLookupEmail] = useState("");
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [foundSquad, setFoundSquad] = useState<{
    teamCode: string;
    teamName: string;
    attended: boolean;
    members: { name: string; isLaptopBringer: boolean }[];
  } | null>(null);
  const [foundMember, setFoundMember] = useState<{
    ticketId?: string;
    name: string;
    email?: string;
  } | null>(null);

  const handleSquadLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError(null);
    setFoundSquad(null);
    setFoundMember(null);
    const q = lookupEmail.trim();
    if (!q) {
      setLookupError("Please enter your registered Name or Email.");
      return;
    }
    setLookingUp(true);
    try {
      const res = await fetch(
        `/api/rundev/lookup?eventId=${encodeURIComponent(event.id)}&q=${encodeURIComponent(q)}`
      );
      const data = await res.json();
      if (!res.ok || !data.success) {
        setLookupError(data.message || "Squad not found for this name or email.");
      } else {
        setFoundSquad(data.squad);
        if (data.member) setFoundMember(data.member);
      }
    } catch {
      setLookupError("Network error looking up squad.");
    } finally {
      setLookingUp(false);
    }
  };

  const effectiveStartAt = event.competitionStartAt;

  const [countdownNow, setCountdownNow] = useState(() => Date.now());
  useEffect(() => {
    if (!event.isRunDev || !effectiveStartAt) return;
    const t = setInterval(() => setCountdownNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [event.isRunDev, effectiveStartAt]);

  const formatRemaining = (iso?: string) => {
    if (!iso) return { text: null as string | null, expired: false };
    const diff = new Date(iso).getTime() - countdownNow;
    if (Number.isNaN(diff)) return { text: null as string | null, expired: false };
    if (diff <= 0) return { text: null as string | null, expired: true };
    const totalSec = Math.floor(diff / 1000);
    const d = Math.floor(totalSec / 86400);
    const h = Math.floor((totalSec % 86400) / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    return {
      text: `${d > 0 ? `${d}d ` : ""}${String(h).padStart(2, "0")}h ${String(m).padStart(2, "0")}m ${String(s).padStart(2, "0")}s`,
      expired: false,
    };
  };

  const countdownText = useMemo(
    () => formatRemaining(effectiveStartAt).text,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [effectiveStartAt, countdownNow]
  );

  const phase1Timer = useMemo(
    () => formatRemaining(event.phase1EndAt),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [event.phase1EndAt, countdownNow]
  );

  const phase2Timer = useMemo(
    () => formatRemaining(event.phase2EndAt),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [event.phase2EndAt, countdownNow]
  );

  const isPhaseClosedBySchedule =
    (event.rsvpPhase === "registration" && phase1Timer.expired) ||
    (event.rsvpPhase === "rsvp_open" && phase2Timer.expired);

  useEffect(() => {
    if (!event.displayCap && !event.hardCap) return;
    let cancelled = false;
    fetch(`/api/rsvp?publicStats=1&eventId=${encodeURIComponent(event.id)}`)
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled && data?.success) {
          setSeatStats({
            count: Number(data.count || 0),
            displayCap: data.displayCap ?? null,
            seatsRemaining: data.seatsRemaining ?? null,
            isFull: Boolean(data.isFull),
          });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [event.id, event.displayCap, event.hardCap, submittedRsvp]);

  const qrSvgDataUrl = useMemo(() => {
    if (!submittedRsvp) return "";
    const payload = JSON.stringify({
      ticketId: submittedRsvp.ticketId,
      eventId: submittedRsvp.eventId,
      name: submittedRsvp.name,
    });
    const matrix = generateQrMatrix(payload);
    const svg = qrMatrixToSvg(matrix, "#111827", "#FFFFFF");
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  }, [submittedRsvp]);

  const handleFieldChange = (id: string, value: string | boolean) => {
    setResponses((prev) => ({ ...prev, [id]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    // Client-side required check
    for (const field of fields) {
      const val = responses[field.id];
      if (field.required) {
        if (field.type === "checkbox" && !val) {
          setErrorMsg(`Please check "${field.label}" to continue.`);
          return;
        }
        if (typeof val !== "boolean" && !String(val || "").trim()) {
          setErrorMsg(`"${field.label}" is required.`);
          return;
        }
      }
    }

    const nameField =
      fields.find((f) => f.id === "full_name" || f.label.toLowerCase().includes("name")) ||
      fields[0];
    const emailField =
      fields.find((f) => f.type === "email" || f.label.toLowerCase().includes("email"));

    const nameVal = String(responses[nameField?.id || "full_name"] || "Student").trim();
    const emailVal = String(responses[emailField?.id || "email"] || "").trim();

    if (!emailVal || !emailVal.includes("@")) {
      setErrorMsg("Please provide a valid email address.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/rsvp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId: event.id,
          eventTitle: event.title,
          name: nameVal,
          email: emailVal,
          responses,
          isTest: isPreviewMode,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMsg(data.message || "Could not submit RSVP. Please try again.");
        return;
      }
      setSubmittedRsvp(data.rsvp);
      setSheetSynced(Boolean(data.sheetSynced));
      onTestRsvpCreated?.(data.rsvp);
    } catch {
      setErrorMsg("Network error submitting RSVP. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadTicketPng = () => {
    if (!submittedRsvp) return;
    const canvas = document.createElement("canvas");
    canvas.width = 900;
    canvas.height = 1120;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Background
    ctx.fillStyle = "#FFFDF7";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Outer neo-brutalist border
    ctx.strokeStyle = "#000000";
    ctx.lineWidth = 8;
    ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48);

    // Google 4-color top bar
    const colors = ["#4285F4", "#EA4335", "#FBBC04", "#34A853"];
    const barW = (canvas.width - 56) / 4;
    colors.forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.fillRect(28 + i * barW, 28, barW, 14);
    });

    // Header text
    ctx.fillStyle = "#111827";
    ctx.font = "bold 26px system-ui, sans-serif";
    ctx.fillText("GDG ON CAMPUS • BPPIMT", 60, 100);

    ctx.fillStyle = "#1967D2";
    ctx.font = "bold 20px monospace";
    ctx.fillText("OFFICIAL EVENT ENTRY PASS", 60, 134);

    // Event Title
    ctx.fillStyle = "#000000";
    ctx.font = "bold 36px system-ui, sans-serif";
    const titleWords = event.title.split(" ");
    let line = "";
    let y = 200;
    for (const w of titleWords) {
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width > 770) {
        ctx.fillText(line, 60, y);
        line = w;
        y += 44;
      } else {
        line = test;
      }
    }
    if (line) ctx.fillText(line, 60, y);

    // Meta row
    y += 46;
    ctx.fillStyle = "#4B5563";
    ctx.font = "600 22px system-ui, sans-serif";
    ctx.fillText(`Date: ${event.displayDate}  •  ${event.time || "TBA"}`, 60, y);
    y += 34;
    ctx.fillText(`Venue: ${event.location}`, 60, y);

    // Attendee Box
    y += 44;
    ctx.fillStyle = "#E8F0FE";
    ctx.fillRect(60, y, 780, 130);
    ctx.strokeStyle = "#000000";
    ctx.lineWidth = 4;
    ctx.strokeRect(60, y, 780, 130);

    ctx.fillStyle = "#1967D2";
    ctx.font = "bold 18px monospace";
    ctx.fillText("ATTENDEE", 86, y + 40);
    ctx.fillStyle = "#000000";
    ctx.font = "bold 34px system-ui, sans-serif";
    ctx.fillText(submittedRsvp.name, 86, y + 84);
    ctx.fillStyle = "#374151";
    ctx.font = "500 20px monospace";
    ctx.fillText(submittedRsvp.email, 86, y + 114);

    // QR Code Matrix drawn crisp directly on canvas
    const payload = JSON.stringify({
      ticketId: submittedRsvp.ticketId,
      eventId: submittedRsvp.eventId,
      name: submittedRsvp.name,
    });
    const matrix = generateQrMatrix(payload);
    const qrSize = 360;
    const cell = Math.floor(qrSize / (matrix.length + 4));
    const actualQr = cell * (matrix.length + 4);
    const qrX = Math.floor((canvas.width - actualQr) / 2);
    const qrY = y + 170;

    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(qrX, qrY, actualQr, actualQr);
    ctx.strokeStyle = "#000000";
    ctx.lineWidth = 4;
    ctx.strokeRect(qrX, qrY, actualQr, actualQr);

    ctx.fillStyle = "#000000";
    for (let r = 0; r < matrix.length; r++) {
      for (let c = 0; c < matrix.length; c++) {
        if (matrix[r][c]) {
          ctx.fillRect(qrX + (c + 2) * cell, qrY + (r + 2) * cell, cell, cell);
        }
      }
    }

    // Ticket ID Footer
    ctx.fillStyle = "#000000";
    ctx.font = "bold 28px monospace";
    const idText = submittedRsvp.ticketId;
    const idWidth = ctx.measureText(idText).width;
    ctx.fillText(idText, (canvas.width - idWidth) / 2, qrY + actualQr + 52);

    ctx.fillStyle = "#6B7280";
    ctx.font = "500 18px system-ui, sans-serif";
    const note = "Present this QR at the venue check-in desk to mark your attendance.";
    const noteW = ctx.measureText(note).width;
    ctx.fillText(note, (canvas.width - noteW) / 2, qrY + actualQr + 88);

    const link = document.createElement("a");
    link.download = `GDG_Pass_${submittedRsvp.ticketId}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  const handleRemoveTest = async () => {
    if (!submittedRsvp || !onDeleteTestRsvp) return;
    setDeletingTest(true);
    try {
      await onDeleteTestRsvp(submittedRsvp.ticketId);
      setSubmittedRsvp(null);
    } finally {
      setDeletingTest(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Preview Mode Banner */}
      {isPreviewMode && (
        <div className="p-3.5 sm:p-4 rounded-xl border border-blue-200 dark:border-blue-800/60 bg-blue-50/80 dark:bg-blue-950/30 text-blue-900 dark:text-blue-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-medium">
            <Eye className="w-4 h-4 text-[#1a73e8] dark:text-[#8ab4f8] flex-shrink-0" />
            <span>
              Student preview mode — test the event page, RSVP form, and QR pass
            </span>
          </div>
          {submittedRsvp && onDeleteTestRsvp && (
            <button
              type="button"
              onClick={handleRemoveTest}
              disabled={deletingTest}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-red-300 dark:border-red-800 bg-white dark:bg-zinc-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 text-xs font-medium transition-colors cursor-pointer disabled:opacity-60"
            >
              {deletingTest ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Trash2 className="w-3.5 h-3.5" />
              )}
              <span>Delete test entry from sheet</span>
            </button>
          )}
        </div>
      )}

      {/* Event Preview Card */}
      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-sm overflow-hidden">
        {/* Thumbnail / Banner */}
        {event.thumbnailUrl ? (
          <div className="relative w-full h-48 sm:h-64 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={event.thumbnailUrl}
              alt={event.title}
              className="w-full h-full"
              style={{
                objectFit: event.thumbnailFit === "contain" ? "contain" : "cover",
                objectPosition: event.thumbnailPosition || "50% 50%",
              }}
            />
          </div>
        ) : (
          <EventCardBanner event={event} idx={0} isFeatured size="lg" />
        )}

        <div className="p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {event.tag && (
              <span className="px-2.5 py-0.5 rounded-md text-xs font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700">
                {event.tag}
              </span>
            )}
            <span
              className={`px-2.5 py-0.5 rounded-md text-xs font-medium border ${
                event.rsvpClosed || seatStats?.isFull
                  ? "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700"
                  : "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60"
              }`}
            >
              {event.rsvpClosed || seatStats?.isFull
                ? "Registrations closed"
                : event.rsvpPhase === "registration"
                ? "Registration open"
                : "RSVP open"}
            </span>
            {seatStats && seatStats.displayCap !== null && seatStats.seatsRemaining !== null && (
              <span className="px-2.5 py-0.5 rounded-md text-xs font-medium bg-blue-50 dark:bg-blue-950/40 text-[#1a73e8] dark:text-[#8ab4f8] border border-blue-200 dark:border-blue-800/60 tabular-nums">
                {seatStats.seatsRemaining} / {seatStats.displayCap} seats remaining
              </span>
            )}
            {event.isRunDev && countdownText && (
              <span className="px-2.5 py-0.5 rounded-md text-xs font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 tabular-nums">
                Starts in {countdownText}
              </span>
            )}
            {event.isRunDev && event.competitionLive && !countdownText && (
              <span className="px-2.5 py-0.5 rounded-md text-xs font-semibold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                Competition Live
              </span>
            )}
          </div>

          <h2 className="font-heading text-xl sm:text-2xl font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
            {event.title}
          </h2>

          <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
            {event.shortDescription}
          </p>

          {/* Info Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
            <div className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/40 flex items-center gap-2.5">
              <Calendar className="w-4 h-4 text-zinc-500 flex-shrink-0" />
              <span className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
                {event.displayDate}
              </span>
            </div>
            <div className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/40 flex items-center gap-2.5">
              <Clock className="w-4 h-4 text-zinc-500 flex-shrink-0" />
              <span className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
                {event.time || "TBA"}
              </span>
            </div>
            <div className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/40 flex items-center gap-2.5">
              <MapPin className="w-4 h-4 text-zinc-500 flex-shrink-0" />
              <span className="text-xs font-medium text-zinc-800 dark:text-zinc-200 truncate">
                {event.location}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Run Dev Competition Countdown + Open Relay Portal Card (only when scheduled or live) */}
      {event.isRunDev && (event.competitionLive || Boolean(event.competitionStartAt)) && (() => {
        const isRelayUnlocked = Boolean(event.competitionLive && !countdownText);
        return (
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-heading text-lg font-semibold text-zinc-900 dark:text-zinc-50">
                  {isRelayUnlocked
                    ? "4-Round Relay Contest is Live!"
                    : "4-Round Relay Contest"}
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {isRelayUnlocked
                    ? "Verified attendees can enter their Name/Email and Squad Team Code to start the 40-minute relay."
                    : "The Relay Portal unlocks automatically once the scheduled countdown reaches zero."}
                </p>
              </div>
              {countdownText && (
                <div className="px-4 py-2 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 text-center shrink-0">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                    Starts In
                  </p>
                  <p className="font-heading text-lg sm:text-xl font-bold text-amber-900 dark:text-amber-200 tabular-nums">
                    {countdownText}
                  </p>
                </div>
              )}
            </div>

            {isRelayUnlocked ? (
              <Link
                href={`/events/${event.id}/play`}
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#1a73e8] hover:bg-[#1557b0] text-white text-sm font-medium transition-colors"
              >
                <span>Open Relay Portal</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <button
                type="button"
                disabled
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-zinc-200 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 text-sm font-medium cursor-not-allowed"
              >
                <span>
                  {countdownText
                    ? `Open Relay Portal (Unlocks in ${countdownText})`
                    : "Open Relay Portal (Locked until Competition Starts)"}
                </span>
              </button>
            )}
          </div>
        );
      })()}

      {/* Either Generated QR Pass / Registration Confirmation OR Dynamic RSVP Form */}
      {submittedRsvp ? (
        event.rsvpPhase === "registration" ? (
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-7 shadow-sm space-y-4 text-center">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 text-xs font-medium">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Registration recorded</span>
            </div>
            <h3 className="font-heading text-xl sm:text-2xl font-semibold text-zinc-900 dark:text-zinc-50">
              {submittedRsvp.name}
            </h3>
            <p className="text-xs sm:text-sm font-mono text-zinc-600 dark:text-zinc-400">
              Registration ID:{" "}
              <span className="font-semibold text-[#1a73e8] dark:text-[#8ab4f8]">
                {submittedRsvp.ticketId}
              </span>
            </p>
            <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 max-w-md mx-auto">
              Your registration is confirmed. Randomized 4-member squads and your final QR Entry Pass will be unlocked once team allotment is published.
            </p>
          </div>
        ) : (
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-7 shadow-sm space-y-5 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 text-xs font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>RSVP confirmed — entry pass ready</span>
          </div>

          <div className="space-y-1">
            <h3 className="font-heading text-xl sm:text-2xl font-semibold text-zinc-900 dark:text-zinc-50">
              {submittedRsvp.name}
            </h3>
            <p className="text-xs sm:text-sm font-mono text-zinc-600 dark:text-zinc-400">
              Ticket ID:{" "}
              <span className="font-semibold text-[#1a73e8] dark:text-[#8ab4f8]">
                {submittedRsvp.ticketId}
              </span>
            </p>
            {sheetSynced && (
              <p className="text-xs text-emerald-600 dark:text-emerald-400">
                Synced to Google Sheets automatically
              </p>
            )}
          </div>

          {/* Crisp QR Code */}
          <div className="inline-block p-3 bg-white rounded-xl border border-zinc-200 shadow-xs">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qrSvgDataUrl}
              alt={`QR Pass for ${submittedRsvp.ticketId}`}
              className="w-48 h-48 sm:w-56 sm:h-56"
            />
          </div>

          <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 max-w-md mx-auto">
            Show this QR code at the venue check-in desk. Organizers will scan it to mark your attendance for your certificate.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={handleDownloadTicketPng}
              className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#1a73e8] hover:bg-[#1557b0] text-white text-sm font-medium transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Download QR pass (PNG)</span>
            </button>

            <button
              type="button"
              onClick={() => setSubmittedRsvp(null)}
              className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-700 text-sm font-medium transition-colors cursor-pointer"
            >
              <QrCode className="w-4 h-4" />
              <span>Register another</span>
            </button>
          </div>
        </div>
        )
      ) : event.rsvpClosed || seatStats?.isFull || isPhaseClosedBySchedule ? (
        <div className="p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 text-center space-y-1.5">
          <p className="font-heading font-semibold text-base text-zinc-900 dark:text-zinc-100">
            Registrations are currently closed for this event
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Turn on &quot;RSVP Open&quot; in the Events tab to accept or test registrations.
          </p>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 sm:p-6 shadow-sm space-y-4"
        >
          <div className="border-b border-zinc-200 dark:border-zinc-800 pb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-heading text-lg font-semibold text-zinc-900 dark:text-zinc-50 flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-[#1a73e8] dark:text-[#8ab4f8]" />
                <span>
                  {event.rsvpPhase === "registration"
                    ? "Event registration form"
                    : "Event RSVP & QR pass form"}
                </span>
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                {event.rsvpPhase === "registration"
                  ? "Register now — 4-member squads & QR passes will be issued after team allotment"
                  : "Fill your details to receive your QR entry pass"}
              </p>
            </div>
            {event.rsvpPhase === "registration" && phase1Timer.text && (
              <span className="px-2.5 py-1 rounded-md text-xs font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 tabular-nums">
                Closes in {phase1Timer.text}
              </span>
            )}
            {event.rsvpPhase === "rsvp_open" && phase2Timer.text && (
              <span className="px-2.5 py-1 rounded-md text-xs font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 tabular-nums">
                Closes in {phase2Timer.text}
              </span>
            )}
          </div>

          {event.isRunDev && event.rsvpPhase === "rsvp_open" && (
            <div className="p-3.5 rounded-xl border border-blue-200 dark:border-blue-800/60 bg-blue-50/60 dark:bg-blue-950/30 space-y-2.5">
              <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Enter your registered Full Name or Email to get your Squad &amp; QR Ticket:
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={lookupEmail}
                  onChange={(e) => setLookupEmail(e.target.value)}
                  placeholder="Enter your Name or Email (e.g. Sayim Mullick)..."
                  className="flex-1 min-h-[40px] px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs sm:text-sm"
                />
                <button
                  type="button"
                  onClick={handleSquadLookup}
                  disabled={lookingUp}
                  className="px-4 py-2 rounded-lg bg-[#1a73e8] hover:bg-[#1557b0] text-white text-xs font-medium cursor-pointer disabled:opacity-60"
                >
                  {lookingUp ? "Searching..." : "Get My Ticket"}
                </button>
              </div>
              {lookupError && (
                <p className="text-xs text-rose-600 dark:text-rose-400">{lookupError}</p>
              )}
              {foundSquad && (() => {
                const studentName = foundMember?.name || lookupEmail.trim();
                return (
                  <div className="p-4 rounded-lg bg-white dark:bg-zinc-900 border border-emerald-200 dark:border-emerald-800 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                        {foundSquad.teamName}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-mono text-xs font-semibold">
                        {foundSquad.teamCode}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {foundSquad.members.map((m, idx) => (
                        <span
                          key={`${m.name}-${idx}`}
                          className="px-2 py-0.5 rounded text-[11px] bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
                        >
                          {m.name}
                          {m.isLaptopBringer ? " (Laptop)" : ""}
                        </span>
                      ))}
                    </div>
                    <RunDevTicketCard
                      studentName={studentName}
                      ticketId={foundMember?.ticketId}
                      teamName={foundSquad.teamName}
                      teamCode={foundSquad.teamCode}
                      qrPayload={JSON.stringify({
                        ticketId: foundMember?.ticketId,
                        teamCode: foundSquad.teamCode,
                        teamName: foundSquad.teamName,
                        eventId: event.id,
                        name: studentName,
                        email: foundMember?.email,
                      })}
                    />
                  </div>
                );
              })()}
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 text-xs sm:text-sm flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {!(event.isRunDev && event.rsvpPhase === "rsvp_open") && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {fields.map((field) => {
              const isWide = field.type === "textarea" || field.type === "checkbox";
              const val = responses[field.id];

              return (
                <div key={field.id} className={isWide ? "sm:col-span-2" : ""}>
                  {field.type === "checkbox" ? (
                    <label className="flex items-center gap-3 p-3 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/40 cursor-pointer min-h-[44px]">
                      <input
                        type="checkbox"
                        checked={Boolean(val)}
                        onChange={(e) => handleFieldChange(field.id, e.target.checked)}
                        className="w-4 h-4 accent-[#1a73e8]"
                      />
                      <span className="text-xs sm:text-sm font-medium text-zinc-800 dark:text-zinc-200">
                        {field.label} {field.required && <span className="text-red-500">*</span>}
                      </span>
                    </label>
                  ) : (
                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        {field.label} {field.required && <span className="text-red-500">*</span>}
                      </label>
                      {field.type === "select" ? (
                        <CustomSelect
                          value={String(val || "")}
                          onChange={(nextVal) => handleFieldChange(field.id, nextVal)}
                          label={field.label}
                          placeholder={`Select ${field.label}`}
                          required={field.required}
                          className="min-h-[44px] px-3 py-2 text-sm"
                          options={[
                            { value: "", label: `Select ${field.label}` },
                            ...(field.options || []).map((opt) => ({
                              value: opt,
                              label: opt,
                            })),
                          ]}
                        />
                      ) : field.type === "textarea" ? (
                        <textarea
                          rows={3}
                          value={String(val || "")}
                          onChange={(e) => handleFieldChange(field.id, e.target.value)}
                          placeholder={field.placeholder || ""}
                          required={field.required}
                          className="w-full px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-[#1a73e8]"
                        />
                      ) : (
                        <input
                          type={field.type}
                          value={String(val || "")}
                          onChange={(e) => handleFieldChange(field.id, e.target.value)}
                          placeholder={field.placeholder || ""}
                          required={field.required}
                          className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-[#1a73e8]"
                        />
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#1a73e8] hover:bg-[#1557b0] text-white text-sm font-medium transition-colors cursor-pointer disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>
                  {event.rsvpPhase === "registration"
                    ? "Submitting registration..."
                    : "Generating QR pass..."}
                </span>
              </>
            ) : (
              <>
                <span>
                  {event.rsvpPhase === "registration"
                    ? "Submit Registration"
                    : "Submit RSVP & get QR pass"}
                </span>
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </button>
            </>
          )}
        </form>
      )}
    </div>
  );
}
