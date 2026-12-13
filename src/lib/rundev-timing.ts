import type { RelayConfig } from "@/lib/admin-types";
import type { RunDevSession } from "@/lib/rundev-types";

export type RelayRound = 1 | 2 | 3 | 4;
export type RoundDurations = [number, number, number, number];

/** Client-safe shape returned by the relay APIs for timer rendering. */
export interface RelayTimingView {
  /** Round window ends (ms) for each round, or null if that round has not started. */
  roundDeadlines: (number | null)[];
  /** Per-round window length in minutes (20, 20, 10, 10 by default). */
  roundMinutes: number[];
  /** Sum of the four round windows, in minutes. */
  totalMinutes: number;
  /** Official relay time used so far (sum of capped round windows + penalty). */
  elapsedSeconds: number;
  serverNow: number;
}

/** Fallback when an event has no per-round durations saved: 20-20-10-10. */
export const DEFAULT_ROUND_MINUTES: RoundDurations = [20, 20, 10, 10];

function normalizeMinutes(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? Math.round(value)
    : fallback;
}

export function getRoundDurations(config?: RelayConfig): RoundDurations {
  return [
    normalizeMinutes(config?.round1.durationMinutes, DEFAULT_ROUND_MINUTES[0]),
    normalizeMinutes(config?.round2.durationMinutes, DEFAULT_ROUND_MINUTES[1]),
    normalizeMinutes(config?.round3.durationMinutes, DEFAULT_ROUND_MINUTES[2]),
    normalizeMinutes(config?.round4.durationMinutes, DEFAULT_ROUND_MINUTES[3]),
  ];
}

export function getRelayTotalMinutes(durations: RoundDurations): number {
  return durations[0] + durations[1] + durations[2] + durations[3];
}

export function formatRoundDurations(durations: RoundDurations): string {
  return durations.join(" + ");
}

export function getRoundStartMs(session: RunDevSession, round: RelayRound): number {
  const raw = session[`round${round}StartedAt` as keyof RunDevSession];
  if (raw) {
    const parsed = Date.parse(String(raw));
    if (Number.isFinite(parsed)) return parsed;
  }
  return round === 1 ? Date.parse(session.startedAt) : Number.NaN;
}

export function getRoundDeadlineMs(
  session: RunDevSession,
  round: RelayRound,
  durations: RoundDurations
): number {
  const startMs = getRoundStartMs(session, round);
  return Number.isFinite(startMs) ? startMs + durations[round - 1] * 60_000 : Number.NaN;
}

/**
 * Official relay time: the sum of the round windows the squad actually used
 * (each capped at its own 20/20/10/10 limit) plus any judge penalty.
 */
export function computeRelayElapsedSeconds(
  session: RunDevSession,
  durations: RoundDurations,
  nowMs: number = Date.now()
): number {
  let totalMs = 0;
  for (const round of [1, 2, 3, 4] as const) {
    const startMs = getRoundStartMs(session, round);
    if (!Number.isFinite(startMs)) continue;

    const submittedRaw =
      round === 4
        ? session.finishedAt
        : session[`round${round}SubmittedAt` as keyof RunDevSession];
    const submittedMs = submittedRaw ? Date.parse(String(submittedRaw)) : Number.NaN;
    const endMs = Number.isFinite(submittedMs)
      ? submittedMs
      : Math.min(nowMs, getRoundDeadlineMs(session, round, durations));

    totalMs += Math.max(0, Math.min(endMs - startMs, durations[round - 1] * 60_000));
  }
  return Math.max(0, Math.round(totalMs / 1000) + (session.penaltySeconds || 0));
}
