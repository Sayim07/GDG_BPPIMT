import { NextResponse } from "next/server";
import { getSmTestRelaySession } from "@/lib/sm-testrelay-auth";
import { getPersistedRunDevEvent } from "@/lib/admin-store";
import { getDb } from "@/lib/mongodb";
import { DEFAULT_RELAY_CONFIG } from "@/lib/rundev-quiz";
import {
  computeRelayElapsedSeconds,
  getRoundDeadlineMs,
  getRoundDurations,
} from "@/lib/rundev-timing";
import { RunDevSession, RunDevSquad } from "@/lib/rundev-types";
import { SM_TESTRELAY_EVENT_ID } from "@/lib/rundev-testrelay";

export async function GET() {
  const auth = await getSmTestRelaySession();
  if (!auth) {
    return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
  }

  try {
    const db = await getDb();
    const eventId = SM_TESTRELAY_EVENT_ID;
    const [sessions, squads] = await Promise.all([
      db
        .collection<RunDevSession>("rundev_sessions")
        .find({ eventId }, { projection: { _id: 0 } })
        .toArray(),
      db
        .collection<RunDevSquad>("rundev_squads")
        .find({ eventId }, { projection: { _id: 0 } })
        .sort({ createdAt: 1, squadId: 1 })
        .toArray(),
    ]);

    // Enrich test leaderboard with the same per-round official clock.
    const relayConfig =
      (await getPersistedRunDevEvent(eventId))?.relayConfig ?? DEFAULT_RELAY_CONFIG;
    const durations = getRoundDurations(relayConfig);
    const nowMs = Date.now();
    const enriched = sessions.map((s) => ({
      ...s,
      totalSeconds: computeRelayElapsedSeconds(s, durations, nowMs),
      roundMinutes: [...durations],
      roundRemainingSeconds: Number.isFinite(getRoundDeadlineMs(s, s.currentRound, durations))
        ? Math.max(0, Math.floor((getRoundDeadlineMs(s, s.currentRound, durations) - nowMs) / 1000))
        : 0,
    }));

    enriched.sort((a, b) => {
      if (Boolean(a.finishedAt) !== Boolean(b.finishedAt)) return a.finishedAt ? -1 : 1;
      if (a.finishedAt && b.finishedAt) return a.totalSeconds - b.totalSeconds;
      if (a.currentRound !== b.currentRound) return b.currentRound - a.currentRound;
      return a.totalSeconds - b.totalSeconds;
    });

    return NextResponse.json(
      { success: true, sessions: enriched, squads },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      { success: false, message: err instanceof Error ? err.message : "Failed to load test data" },
      { status: 500 }
    );
  }
}
