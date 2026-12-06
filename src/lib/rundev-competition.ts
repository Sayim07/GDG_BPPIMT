import type { DetailedEvent } from "@/data/all-events";
import type { AdminEvent } from "@/lib/admin-types";

export type RunDevCompetitionSettings = Pick<DetailedEvent, "competitionLive" | "competitionStartAt">;

export type RunDevCompetitionSnapshot = RunDevCompetitionSettings & { serverNow: number };

export function getRunDevStartState(settings: RunDevCompetitionSettings, nowMs: number) {
  if (settings.competitionStartAt) {
    const startsAt = Date.parse(settings.competitionStartAt);
    if (!Number.isFinite(startsAt)) return { phase: "invalid" } as const;
    if (startsAt > nowMs) return { phase: "scheduled", remainingMs: startsAt - nowMs } as const;
  }
  return { phase: settings.competitionLive ? "live" : "waiting" } as const;
}

export function formatRunDevCountdown(remainingMs: number): string {
  const totalSeconds = Math.ceil(Math.max(0, remainingMs) / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${days > 0 ? `${days}d ` : ""}${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`;
}

type RegistrationControls = Pick<AdminEvent, "registrationPaused" | "rsvpClosed" | "registrationStartAt">;

type RegistrationEvent = RegistrationControls & RunDevCompetitionSettings & Pick<
  AdminEvent,
  "status" | "rsvpEnabled" | "isRunDev" | "rsvpPhase" | "registrationEndAt" | "phase1EndAt" | "phase2EndAt"
>;

type RegistrationCountdown = { remainingMs: number; formatted: string; targetIso: string };

type EventRegistrationState =
  | { status: "scheduled"; countdown: RegistrationCountdown }
  | { status: "open"; countdown?: RegistrationCountdown }
  | { status: "closed"; reason: "past" | "paused" | "ended" | "competition" };

export function isRunDevTicketPhase(event: Pick<DetailedEvent, "isRunDev" | "rsvpPhase">): boolean {
  return Boolean(event.isRunDev && event.rsvpPhase === "rsvp_open");
}

export function isRegistrationPaused(event: RegistrationControls): boolean {
  // A saved start takes over the legacy manual switch until an organizer explicitly pauses it.
  return event.registrationPaused === true || (
    !Number.isFinite(Date.parse(event.registrationStartAt ?? "")) && Boolean(event.rsvpClosed)
  );
}

export function getEventRegistrationState(event: RegistrationEvent, nowMs: number): EventRegistrationState {
  const startIso = event.registrationStartAt;
  const startMs = Date.parse(startIso ?? "");
  if (event.status === "past" && (Number.isFinite(startMs) || !event.rsvpEnabled)) {
    return { status: "closed", reason: "past" };
  }
  if (event.isRunDev && getRunDevStartState(event, nowMs).phase === "live") {
    return { status: "closed", reason: "competition" };
  }

  const endIso = event.isRunDev
    ? (isRunDevTicketPhase(event) ? event.phase2EndAt : event.phase1EndAt)
    : event.registrationEndAt;
  const endMs = Date.parse(endIso ?? "");
  if (endMs <= nowMs) return { status: "closed", reason: "ended" };
  if (isRegistrationPaused(event)) return { status: "closed", reason: "paused" };

  const countdown = (targetIso: string, targetMs: number): RegistrationCountdown => ({
    targetIso,
    remainingMs: targetMs - nowMs,
    formatted: formatRunDevCountdown(targetMs - nowMs),
  });
  if (startIso && startMs > nowMs) return { status: "scheduled", countdown: countdown(startIso, startMs) };
  return endIso && endMs > nowMs
    ? { status: "open", countdown: countdown(endIso, endMs) }
    : { status: "open" };
}

export function formatRegistrationTime(iso: string): string {
  return new Date(iso).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata", day: "numeric", month: "short",
    hour: "numeric", minute: "2-digit", timeZoneName: "short",
  });
}

export type EventStartCountdownInfo =
  | {
      status: "upcoming";
      remainingMs: number;
      formatted: string;
      daysLeft: number;
    }
  | {
      status: "today";
      formatted: string;
    };

/**
 * Computes live countdown from `nowMs` to when the event itself starts
 * (`competitionStartAt` if set, otherwise `event.date` in campus time).
 */
export function getEventStartCountdown(
  event: Pick<DetailedEvent, "status" | "date" | "competitionStartAt">,
  nowMs: number
): EventStartCountdownInfo | null {
  if (event.status !== "upcoming") return null;

  let targetMs = Number.NaN;
  if (event.competitionStartAt) {
    targetMs = Date.parse(event.competitionStartAt);
  } else if (event.date) {
    const trimmed = event.date.trim();
    targetMs = Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? `${trimmed}T00:00:00+05:30` : trimmed);
  }

  if (!Number.isFinite(targetMs)) return null;
  const diff = targetMs - nowMs;
  if (diff > 0) {
    return {
      status: "upcoming",
      remainingMs: diff,
      formatted: formatRunDevCountdown(diff),
      daysLeft: Math.ceil(diff / 86_400_000),
    };
  }
  return {
    status: "today",
    formatted: "Happening Today",
  };
}
