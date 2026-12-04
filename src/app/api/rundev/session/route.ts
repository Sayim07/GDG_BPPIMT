import { NextResponse } from "next/server";
import { ALL_EVENTS } from "@/data/all-events";
import { readAdminStore } from "@/lib/admin-store";
import { RelayConfig } from "@/lib/admin-types";
import { getDb } from "@/lib/mongodb";
import {
  DEFAULT_RELAY_CONFIG,
  getPublicQuizQuestions,
  gradeQuizAnswers,
} from "@/lib/rundev-quiz";
import { RunDevSession, RunDevSquad } from "@/lib/rundev-types";

function getEventRelayConfig(eventId: string): RelayConfig {
  const store = readAdminStore();
  const ev = store.events.find((e) => e.id === eventId);
  return ev?.relayConfig || DEFAULT_RELAY_CONFIG;
}

function isValidDesignUrl(raw: string): boolean {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "https:" && u.protocol !== "http:") return false;
    const host = u.hostname.toLowerCase();
    return host.includes("figma.com") || host.includes("excalidraw.com");
  } catch {
    return false;
  }
}

async function checkLiveUrlReachable(raw: string): Promise<{ ok: boolean; status?: number }> {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "https:") return { ok: false };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    try {
      let res = await fetch(u.toString(), {
        method: "HEAD",
        redirect: "follow",
        signal: controller.signal,
      });
      if (res.status === 405 || res.status === 501) {
        res = await fetch(u.toString(), {
          method: "GET",
          redirect: "follow",
          signal: controller.signal,
        });
      }
      return { ok: res.status >= 200 && res.status < 400, status: res.status };
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return { ok: false };
  }
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const eventId = searchParams.get("eventId")?.trim();
  const teamCode = searchParams.get("teamCode")?.trim().toUpperCase();

  if (!eventId || !teamCode) {
    return NextResponse.json(
      { success: false, message: "eventId and teamCode are required." },
      { status: 400 }
    );
  }

  const db = await getDb();
  const session = await db
    .collection<RunDevSession>("rundev_sessions")
    .findOne({ eventId, teamCode }, { projection: { _id: 0 } });

  if (!session) {
    return NextResponse.json({ success: false, message: "Session not started." }, { status: 404 });
  }

  const relayConfig = getEventRelayConfig(eventId);
  const durationMs = (relayConfig.durationMinutes || 40) * 60 * 1000;
  const startedMs = new Date(session.startedAt).getTime();
  const expiresAt = startedMs + durationMs;

  return NextResponse.json({
    success: true,
    session,
    expiresAt,
    quizQuestions:
      session.currentRound >= 4
        ? getPublicQuizQuestions(relayConfig.round4.questions)
        : [],
  });
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ success: false, message: "Invalid JSON" }, { status: 400 });
  }

  const action = typeof body.action === "string" ? body.action.trim() : "";
  const eventId = typeof body.eventId === "string" ? body.eventId.trim() : "";
  const teamCode = typeof body.teamCode === "string" ? body.teamCode.trim().toUpperCase() : "";

  if (!eventId || !teamCode) {
    return NextResponse.json(
      { success: false, message: "eventId and teamCode are required." },
      { status: 400 }
    );
  }

  const db = await getDb();
  const squadsCol = db.collection<RunDevSquad>("rundev_squads");
  const sessionsCol = db.collection<RunDevSession>("rundev_sessions");

  if (action === "start") {
    const store = readAdminStore();
    const ev =
      store.events.find((e) => e.id === eventId) ||
      ALL_EVENTS.find((e) => e.id === eventId);
    if (ev && ev.isRunDev) {
      const scheduledInFuture =
        ev.competitionStartAt && Date.now() < new Date(ev.competitionStartAt).getTime();
      if (!ev.competitionLive || scheduledInFuture) {
        return NextResponse.json(
          {
            success: false,
            message: scheduledInFuture
              ? "Competition countdown is still running. Wait until the scheduled start time."
              : "Competition has not started yet. Wait for the organizer to start the relay.",
          },
          { status: 403 }
        );
      }
    }

    const squad = await squadsCol.findOne({ eventId, teamCode }, { projection: { _id: 0 } });
    if (!squad) {
      return NextResponse.json(
        { success: false, message: "Invalid Team Code for this event." },
        { status: 404 }
      );
    }

    if (!squad.attended) {
      return NextResponse.json(
        {
          success: false,
          message: "Venue check-in required. Ask an organizer to mark your squad present first.",
        },
        { status: 403 }
      );
    }

    const existing = await sessionsCol.findOne({ eventId, teamCode }, { projection: { _id: 0 } });
    let activeSession: RunDevSession;
    if (!existing) {
      const created: RunDevSession = {
        teamCode,
        teamName: squad.teamName,
        eventId,
        startedAt: new Date().toISOString(),
        penaltySeconds: 0,
        currentRound: 1,
      };
      await sessionsCol.insertOne(created);
      activeSession = created;
    } else {
      activeSession = existing;
    }

    const relayConfig = getEventRelayConfig(eventId);
    const durationMs = (relayConfig.durationMinutes || 40) * 60 * 1000;
    const expiresAt = new Date(activeSession.startedAt).getTime() + durationMs;
    return NextResponse.json({
      success: true,
      squad,
      session: activeSession,
      expiresAt,
      quizQuestions:
        activeSession.currentRound >= 4
          ? getPublicQuizQuestions(relayConfig.round4.questions)
          : [],
    });
  }

  if (action === "submitRound") {
    const session = await sessionsCol.findOne({ eventId, teamCode }, { projection: { _id: 0 } });
    if (!session) {
      return NextResponse.json(
        { success: false, message: "Relay session not found. Please log in with Team Code." },
        { status: 404 }
      );
    }

    if (session.finishedAt) {
      return NextResponse.json({
        success: true,
        session,
        message: "Relay already completed.",
      });
    }

    const relayConfig = getEventRelayConfig(eventId);
    const durationMs = (relayConfig.durationMinutes || 40) * 60 * 1000;
    const nowMs = Date.now();
    const expiresAt = new Date(session.startedAt).getTime() + durationMs;
    if (nowMs > expiresAt) {
      return NextResponse.json(
        {
          success: false,
          message: `${relayConfig.durationMinutes || 40}-minute contest time cap has expired.`,
        },
        { status: 400 }
      );
    }

    const round = Number(body.round);
    if (round !== session.currentRound) {
      return NextResponse.json(
        { success: false, message: `You are currently on Round ${session.currentRound}.` },
        { status: 400 }
      );
    }

    // Round 1: Material Sketch (Figma / Excalidraw URL)
    if (round === 1) {
      const round1Url = typeof body.round1Url === "string" ? body.round1Url.trim() : "";
      if (!isValidDesignUrl(round1Url)) {
        return NextResponse.json(
          {
            success: false,
            message: "Please enter a valid Figma (figma.com) or Excalidraw (excalidraw.com) link.",
          },
          { status: 400 }
        );
      }

      const updated = await sessionsCol.findOneAndUpdate(
        { eventId, teamCode },
        {
          $set: {
            round1Url,
            round1SubmittedAt: new Date().toISOString(),
            currentRound: 2,
          },
        },
        { returnDocument: "after", projection: { _id: 0 } }
      );
      return NextResponse.json({ success: true, session: updated, expiresAt });
    }

    // Round 2: Gemini Forge (Prototype confirmation + notes)
    if (round === 2) {
      const round2Notes = typeof body.round2Notes === "string" ? body.round2Notes.trim() : "";
      const confirmed = Boolean(body.confirmed);
      if (!confirmed || round2Notes.length < 5) {
        return NextResponse.json(
          {
            success: false,
            message: "Please confirm your local prototype is running and add brief build notes.",
          },
          { status: 400 }
        );
      }

      const updated = await sessionsCol.findOneAndUpdate(
        { eventId, teamCode },
        {
          $set: {
            round2Notes: round2Notes.slice(0, 600),
            round2SubmittedAt: new Date().toISOString(),
            currentRound: 3,
          },
        },
        { returnDocument: "after", projection: { _id: 0 } }
      );
      return NextResponse.json({ success: true, session: updated, expiresAt });
    }

    // Round 3: Cloud Run (Live https:// URL reachability check -> unlocks Round 4 Quiz)
    if (round === 3) {
      const round3LiveUrl =
        typeof body.round3LiveUrl === "string" ? body.round3LiveUrl.trim() : "";
      const check = await checkLiveUrlReachable(round3LiveUrl);
      if (!check.ok) {
        return NextResponse.json(
          {
            success: false,
            message:
              "Live URL must start with https:// and return a live 2xx/3xx response. Please verify your deployment.",
          },
          { status: 400 }
        );
      }

      const updated = await sessionsCol.findOneAndUpdate(
        { eventId, teamCode },
        {
          $set: {
            round3LiveUrl,
            round3HttpOk: true,
            round3SubmittedAt: new Date().toISOString(),
            currentRound: 4,
          },
        },
        { returnDocument: "after", projection: { _id: 0 } }
      );
      return NextResponse.json({
        success: true,
        session: updated,
        expiresAt,
        quizQuestions: getPublicQuizQuestions(relayConfig.round4.questions),
      });
    }

    // Round 4: GCP Gauntlet (Auto-graded quiz — submits silently without revealing score)
    if (round === 4) {
      const answers =
        body.answers && typeof body.answers === "object"
          ? (body.answers as Record<string, number>)
          : {};
      const graded = gradeQuizAnswers(
        answers,
        relayConfig.round4.questions,
        relayConfig.round4.passScore
      );
      const attempts = (session.round4Attempts || 0) + 1;

      const finishedAt = new Date().toISOString();
      const updated = await sessionsCol.findOneAndUpdate(
        { eventId, teamCode },
        {
          $set: {
            round4Score: graded.score,
            round4Passed: true,
            round4Attempts: attempts,
            lockUntil: 0,
            finishedAt,
          },
        },
        { returnDocument: "after", projection: { _id: 0 } }
      );
      return NextResponse.json({
        success: true,
        session: updated,
        expiresAt,
      });
    }

    return NextResponse.json({ success: false, message: "Invalid round number" }, { status: 400 });
  }

  return NextResponse.json({ success: false, message: "Unsupported action" }, { status: 400 });
}
