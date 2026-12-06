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
