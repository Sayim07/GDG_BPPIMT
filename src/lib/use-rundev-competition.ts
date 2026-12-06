"use client";

import { useEffect, useState } from "react";
import { getRunDevStartState, type RunDevCompetitionSnapshot } from "@/lib/rundev-competition";

export function useRunDevCompetition(eventId: string, enabled = true) {
  const [snapshot, setSnapshot] = useState<(RunDevCompetitionSnapshot & {
    eventId: string;
    receivedAt: number;
  }) | null>(null);
  const [failedEventId, setFailedEventId] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let refreshTimer: number | undefined;

    const refresh = async () => {
      try {
        const res = await fetch(`/api/rundev/session?status=1&eventId=${encodeURIComponent(eventId)}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const data: ({ success: true } & RunDevCompetitionSnapshot) | { success: false } = await res.json();
        if (controller.signal.aborted) return;
        if (res.ok && data.success) {
          const receivedAt = performance.now();
          setSnapshot({ ...data, eventId, receivedAt });
          setTick(receivedAt);
          setFailedEventId(null);
        } else {
          setFailedEventId(eventId);
        }
      } catch {
        if (!controller.signal.aborted) setFailedEventId(eventId);
      } finally {
        if (!controller.signal.aborted) refreshTimer = window.setTimeout(refresh, 10_000);
      }
    };

    void refresh();
    return () => {
      controller.abort();
      window.clearTimeout(refreshTimer);
    };
  }, [enabled, eventId]);

  const current = snapshot?.eventId === eventId ? snapshot : null;
  const state = current && getRunDevStartState(
    current,
    current.serverNow + Math.max(0, tick - current.receivedAt)
  );
  const counting = enabled && state?.phase === "scheduled";

  useEffect(() => {
    if (!counting) return;
    const timer = window.setInterval(() => setTick(performance.now()), 500);
    return () => window.clearInterval(timer);
  }, [counting]);

  return {
    state,
    hasSchedule: Boolean(current?.competitionStartAt),
    statusUnavailable: failedEventId === eventId,
  };
}
