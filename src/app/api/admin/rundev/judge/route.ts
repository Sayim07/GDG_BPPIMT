import { NextResponse } from "next/server";
import { getAdminSession, isSameOriginRequest } from "@/lib/admin-auth";
import { getPersistedRunDevEvent } from "@/lib/admin-store";
import { getDb } from "@/lib/mongodb";
import { DEFAULT_RELAY_CONFIG } from "@/lib/rundev-quiz";
import {
  computeRelayElapsedSeconds,
  getRoundDeadlineMs,
  getRoundDurations,
} from "@/lib/rundev-timing";
import { RunDevSession } from "@/lib/rundev-types";

export async function GET(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const eventId = searchParams.get("eventId")?.trim();
  if (!eventId) {
    return NextResponse.json({ success: false, message: "eventId is required" }, { status: 400 });
  }

  const db = await getDb();
  const sessions = await db
    .collection<RunDevSession>("rundev_sessions")
    .find({ eventId }, { projection: { _id: 0 } })
    .toArray();

  // Same per-round clock the student portal shows (20-20-10-10, capped per round).
  const relayConfig = (await getPersistedRunDevEvent(eventId))?.relayConfig ?? DEFAULT_RELAY_CONFIG;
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

  // Sort: finished teams first (lowest totalSeconds), then highest currentRound
  enriched.sort((a, b) => {
    if (Boolean(a.finishedAt) !== Boolean(b.finishedAt)) {
      return a.finishedAt ? -1 : 1;
    }
    if (a.finishedAt && b.finishedAt) {
      return a.totalSeconds - b.totalSeconds;
    }
    if (a.currentRound !== b.currentRound) {
      return b.currentRound - a.currentRound;
    }
    return a.totalSeconds - b.totalSeconds;
  });

  return NextResponse.json({ success: true, sessions: enriched });
}

export async function POST(request: Request) {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
  }
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ success: false, message: "Invalid origin" }, { status: 403 });
  }

  let body: { action?: string; eventId?: string; teamCode?: string; seconds?: number };
  try {
    body = (await request.json()) as {
      action?: string;
      eventId?: string;
      teamCode?: string;
      seconds?: number;
    };
  } catch {
    return NextResponse.json({ success: false, message: "Invalid JSON" }, { status: 400 });
  }

  const action = typeof body.action === "string" ? body.action.trim() : "";
  const eventId = typeof body.eventId === "string" ? body.eventId.trim() : "";
  const teamCode = typeof body.teamCode === "string" ? body.teamCode.trim().toUpperCase() : "";

  if (!eventId || !teamCode) {
    return NextResponse.json(
      { success: false, message: "eventId and teamCode are required" },
      { status: 400 }
    );
  }

  const db = await getDb();
  const col = db.collection<RunDevSession>("rundev_sessions");

  if (action === "addPenalty") {
    const delta = typeof body.seconds === "number" && body.seconds > 0 ? Math.floor(body.seconds) : 60;
    const updated = await col.findOneAndUpdate(
      { eventId, teamCode },
      { $inc: { penaltySeconds: delta } },
      { returnDocument: "after", projection: { _id: 0 } }
    );
    if (!updated) {
      return NextResponse.json({ success: false, message: "Session not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true, session: updated });
  }

  if (action === "verifyTeam") {
    const updated = await col.findOneAndUpdate(
      { eventId, teamCode },
      {
        $set: {
          verifiedBy: admin.name,
          verifiedAt: new Date().toISOString(),
        },
      },
      { returnDocument: "after", projection: { _id: 0 } }
    );
    if (!updated) {
      return NextResponse.json({ success: false, message: "Session not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true, session: updated });
  }

  return NextResponse.json({ success: false, message: "Unsupported action" }, { status: 400 });
}
