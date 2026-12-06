"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { formatRunDevCountdown } from "@/lib/rundev-competition";
import { useRunDevCompetition } from "@/lib/use-rundev-competition";

export function RunDevCompetitionCard({ eventId }: { eventId: string }) {
  const { state, hasSchedule, statusUnavailable } = useRunDevCompetition(eventId);
  if (!statusUnavailable && (!state || (state.phase === "waiting" && !hasSchedule))) return null;

  const isLive = !statusUnavailable && state?.phase === "live";
  const countdown = !statusUnavailable && state?.phase === "scheduled"
    ? formatRunDevCountdown(state.remainingMs)
    : null;
  const description = statusUnavailable
    ? "Could not check relay status. Retrying..."
    : isLive
      ? "Checked-in squads can start the relay with their Team Code."
      : countdown
        ? "The relay opens at the scheduled time if the organizer has enabled it."
        : state?.phase === "invalid"
          ? "The organizer needs to correct the scheduled start time."
          : "Waiting for the organizer to start the relay.";

  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-6 shadow-sm space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="font-heading text-lg font-semibold text-zinc-900 dark:text-zinc-50">
            {isLive ? "4-Round Relay Contest is Live!" : "4-Round Relay Contest"}
          </h3>
          <p role="status" className="text-sm text-zinc-600 dark:text-zinc-400">{description}</p>
        </div>
        {countdown && (
          <div className="px-4 py-2 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 text-center shrink-0">
            <p className="text-xs font-medium text-amber-800 dark:text-amber-300">Starts in</p>
            <p role="timer" className="font-heading text-lg sm:text-xl font-bold text-amber-900 dark:text-amber-200 tabular-nums">
              {countdown}
            </p>
          </div>
        )}
      </div>

      {!statusUnavailable && (isLive || (hasSchedule && state?.phase !== "invalid")) && (
        <Link
          href={`/events/${eventId}/play`}
          className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#1a73e8] hover:bg-[#1557b0] text-white text-sm font-medium transition-colors"
        >
          <span>Open Relay Portal</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      )}
    </div>
  );
}
