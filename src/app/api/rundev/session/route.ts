import { NextResponse } from "next/server";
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

function toPublicRelayConfig(cfg: RelayConfig) {
  return {
    durationMinutes: cfg.durationMinutes || 40,
    rounds: (cfg.rounds || []).map((r) => ({
      id: r.id,
      title: r.title,
      type: r.type,
      brief: r.brief,
      hint: r.hint,
      passScore: r.passScore,
      lockSeconds: r.lockSeconds,
      publicQuestions:
        r.type === "quiz" ? getPublicQuizQuestions(r.questions || []) : undefined,
    })),
  };
}

function isValidDesignUrl(raw: string): boolean {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "https:" && u.protocol !== "http:") return false;
    const host = u.hostname.toLowerCase();
    return (
      host.includes("figma.com") ||
      host.includes("excalidraw.com")
    );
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
    relayConfig: toPublicRelayConfig(relayConfig),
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
      relayConfig: toPublicRelayConfig(relayConfig),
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

    const rounds = relayConfig.rounds || [];
    const roundCfg = rounds[round - 1];
    if (!roundCfg) {
      return NextResponse.json(
        { success: false, message: "Round configuration not found for this event." },
        { status: 400 }
      );
    }

    const isLastRound = round >= rounds.length;
    const nextRound = isLastRound ? round : round + 1;
    const nowIso = new Date().toISOString();

    if (roundCfg.type === "design_url") {
      const url = typeof body.url === "string" ? body.url.trim() : "";
      if (!isValidDesignUrl(url)) {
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
            [`submissions.${roundCfg.id}`]: { url, submittedAt: nowIso },
            currentRound: nextRound,
            ...(isLastRound ? { finishedAt: nowIso } : {}),
          },
        },
        { returnDocument: "after", projection: { _id: 0 } }
      );
      return NextResponse.json({ success: true, session: updated, expiresAt });
    }

    if (roundCfg.type === "notes_confirm") {
      const notes = typeof body.notes === "string" ? body.notes.trim() : "";
      const confirmed = Boolean(body.confirmed);
      if (!confirmed || notes.length < 5) {
        return NextResponse.json(
          {
            success: false,
            message: "Please confirm your local build is ready and add brief notes.",
          },
          { status: 400 }
        );
      }
      const updated = await sessionsCol.findOneAndUpdate(
        { eventId, teamCode },
        {
          $set: {
            [`submissions.${roundCfg.id}`]: {
              notes: notes.slice(0, 600),
              submittedAt: nowIso,
            },
            currentRound: nextRound,
            ...(isLastRound ? { finishedAt: nowIso } : {}),
          },
        },
        { returnDocument: "after", projection: { _id: 0 } }
      );
      return NextResponse.json({ success: true, session: updated, expiresAt });
    }

    if (roundCfg.type === "live_url") {
      const url = typeof body.url === "string" ? body.url.trim() : "";
      const check = await checkLiveUrlReachable(url);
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
            [`submissions.${roundCfg.id}`]: { url, submittedAt: nowIso },
            round3LiveUrl: url,
            round3HttpOk: true,
            currentRound: nextRound,
            ...(isLastRound ? { finishedAt: nowIso } : {}),
          },
        },
        { returnDocument: "after", projection: { _id: 0 } }
      );
      return NextResponse.json({ success: true, session: updated, expiresAt });
    }

    if (roundCfg.type === "quiz") {
      if (session.lockUntil && nowMs < session.lockUntil) {
        const waitSec = Math.ceil((session.lockUntil - nowMs) / 1000);
        return NextResponse.json(
          {
            success: false,
            locked: true,
            lockUntil: session.lockUntil,
            message: `Cooldown active. Retry in ${waitSec}s.`,
          },
          { status: 429 }
        );
      }

      const answers =
        body.answers && typeof body.answers === "object"
          ? (body.answers as Record<string, number>)
          : {};
      const graded = gradeQuizAnswers(
        answers,
        roundCfg.questions || [],
        roundCfg.passScore
      );
      const prevAttempts = session.submissions?.[roundCfg.id]?.attempts || 0;
      const attempts = prevAttempts + 1;

      if (!graded.passed) {
        const lockMs = (roundCfg.lockSeconds || 20) * 1000;
        const lockUntil = nowMs + lockMs;
        const updated = await sessionsCol.findOneAndUpdate(
          { eventId, teamCode },
          {
            $set: {
              [`submissions.${roundCfg.id}`]: {
                score: graded.score,
                passed: false,
                attempts,
                submittedAt: nowIso,
              },
              round4Score: graded.score,
              round4Passed: false,
              round4Attempts: attempts,
              lockUntil,
            },
          },
          { returnDocument: "after", projection: { _id: 0 } }
        );
        return NextResponse.json(
          {
            success: false,
            locked: true,
            lockUntil,
            score: graded.score,
            total: graded.total,
            session: updated,
            message: `Scored ${graded.score}/${graded.total}. Need ${roundCfg.passScore || graded.total} to pass. Locked for ${roundCfg.lockSeconds || 20}s.`,
          },
          { status: 200 }
        );
      }

      const updated = await sessionsCol.findOneAndUpdate(
        { eventId, teamCode },
        {
          $set: {
            [`submissions.${roundCfg.id}`]: {
              score: graded.score,
              passed: true,
              attempts,
              submittedAt: nowIso,
            },
            round4Score: graded.score,
            round4Passed: true,
            round4Attempts: attempts,
            lockUntil: 0,
            currentRound: nextRound,
            ...(isLastRound ? { finishedAt: nowIso } : {}),
          },
        },
        { returnDocument: "after", projection: { _id: 0 } }
      );
      return NextResponse.json({
        success: true,
        passed: true,
        score: graded.score,
        total: graded.total,
        session: updated,
        expiresAt,
      });
    }

    return NextResponse.json({ success: false, message: "Invalid round number" }, { status: 400 });
  }

  return NextResponse.json({ success: false, message: "Unsupported action" }, { status: 400 });
}
