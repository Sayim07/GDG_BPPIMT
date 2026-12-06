import type { DetailedEvent } from "@/data/all-events";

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

export type RegistrationCountdownInfo =
  | {
      status: "before_open";
      label: string;
      remainingMs: number;
      formatted: string;
      targetIso: string;
    }
  | {
      status: "open_countdown";
      label: string;
      remainingMs: number;
      formatted: string;
      targetIso: string;
    }
  | {
      status: "ended";
      label: string;
      targetIso: string;
    };

/**
 * Computes the live registration countdown state for any event.
 * Checks `registrationStartAt` first, then the active closing timestamp
 * (`phase1EndAt` / `phase2EndAt` for RunDev, or `registrationEndAt` for general events).
 */
export function getRegistrationCountdownState(
  event: Pick<
    DetailedEvent,
    "isRunDev" | "rsvpPhase" | "registrationStartAt" | "registrationEndAt" | "phase1EndAt" | "phase2EndAt"
  >,
  nowMs: number
): RegistrationCountdownInfo | null {
  if (event.registrationStartAt) {
    const startMs = Date.parse(event.registrationStartAt);
    if (Number.isFinite(startMs) && startMs > nowMs) {
      const remainingMs = startMs - nowMs;
      return {
        status: "before_open",
        label: "Opens in",
        remainingMs,
        formatted: formatRunDevCountdown(remainingMs),
        targetIso: event.registrationStartAt,
      };
    }
  }

  const endIso = event.isRunDev
    ? event.rsvpPhase === "rsvp_open"
      ? event.phase2EndAt
      : event.phase1EndAt
    : event.registrationEndAt;

  if (endIso) {
    const endMs = Date.parse(endIso);
    if (Number.isFinite(endMs)) {
      if (endMs > nowMs) {
        const remainingMs = endMs - nowMs;
        return {
          status: "open_countdown",
          label: "Closes in",
          remainingMs,
          formatted: formatRunDevCountdown(remainingMs),
          targetIso: endIso,
        };
      }
      return {
        status: "ended",
        label: "Registration ended",
        targetIso: endIso,
      };
    }
  }

  return null;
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
 * (`competitionStartAt` if set, otherwise `event.date` in local time).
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
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      const [y, m, d] = trimmed.split("-").map(Number);
      targetMs = new Date(y, m - 1, d, 0, 0, 0).getTime();
    } else {
      targetMs = Date.parse(trimmed);
    }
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
