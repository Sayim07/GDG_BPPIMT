import { getPersistedRunDevEvent } from "@/lib/admin-store";
import type { RelayConfig } from "@/lib/admin-types";
import { getDb } from "@/lib/mongodb";
import { getRunDevStartState, type RunDevCompetitionSnapshot } from "@/lib/rundev-competition";
import {
  DEFAULT_RELAY_CONFIG,
  getPublicQuizQuestions,
  gradeQuizAnswers,
} from "@/lib/rundev-quiz";
import { RunDevSession, RunDevSquad } from "@/lib/rundev-types";
import {
  computeRelayElapsedSeconds,
  getRoundDeadlineMs,
  getRoundDurations,
  type RelayTimingView,
  type RoundDurations,
} from "@/lib/rundev-timing";

export interface RelayServiceResult {
  status: number;
  body: Record<string, unknown>;
}

/**
 * Shared 4-round relay engine used by both the student portal
 * (`/api/rundev/session`) and the private test console (`/api/sm/testrelay`).
 */
export interface RelayRequestOptions {
  /** Allow starting even when the organizer has not opened the competition. */
  allowBeforeStart?: boolean;
  /** Allow starting without a venue check-in (used by the test console). */
  allowWithoutCheckIn?: boolean;
  /** Name used when the squad record has to be created on the fly (test console). */
  fallbackTeamName?: string;
}

export const TEST_SQUAD_ID = "squad-sm07s";
export const TEST_MEMBER_TICKET_PREFIX = "GDG-RSVP-SM07S";

/**
 * Team names are the login key. Normalise case and collapse extra spaces so a
 * student typing "the  vibers" or "The Vibers" still finds their squad.
 */
export function normalizeTeamKey(raw: string | null | undefined): string {
  return (raw ?? "").trim().replace(/\s+/g, " ").toUpperCase();
}

function getTimingView(session: RunDevSession, relayConfig: RelayConfig): RelayTimingView {
  const durations = getRoundDurations(relayConfig);
  return {
    roundDeadlines: durations.map((_minutes, index) => {
      const deadline = getRoundDeadlineMs(session, (index + 1) as 1 | 2 | 3 | 4, durations);
      return Number.isFinite(deadline) ? deadline : null;
    }),
    roundMinutes: [...durations],
    totalMinutes: durations.reduce((sum, minutes) => sum + minutes, 0),
    elapsedSeconds: computeRelayElapsedSeconds(session, durations),
    serverNow: Date.now(),
  };
}

/**
 * Round 1 (design) accepts any valid design-tool link — Figma, Canva, Adobe XD,
 * Photoshop-in-the-cloud (e.g. Creative Cloud links), Penpot, Sketch, Miro,
 * Framer, Whimsical, Lucid, Google Slides/Drive mockups, etc. We only require
 * a well-formed http(s) URL on a real-looking host so a stray "abc" fails.
 */
function isValidDesignUrl(raw: string): boolean {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "https:" && u.protocol !== "http:") return false;
    const host = u.hostname.toLowerCase();
    // Must look like a real domain (has a dot, no spaces, not a bare intranet name)
    if (!host.includes(".") || /\s/.test(host)) return false;
    if (host === "localhost") return false;
    return true;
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

export async function readRelayStatus(eventId: string): Promise<RelayServiceResult> {
  try {
    const event = await getPersistedRunDevEvent(eventId);
    if (!event) {
      return { status: 404, body: { success: false, message: "Run Dev event not found." } };
    }
    const snapshot: RunDevCompetitionSnapshot = {
      competitionLive: Boolean(event.competitionLive),
      competitionStartAt: event.competitionStartAt,
      serverNow: Date.now(),
    };
    return { status: 200, body: { success: true, ...snapshot } };
  } catch (error) {
    console.error("Failed to read Run Dev competition status", error);
    return { status: 503, body: { success: false, message: "Relay status is unavailable." } };
  }
}

export async function readRelaySession(
  eventId: string,
  teamCode: string
): Promise<RelayServiceResult> {
  const db = await getDb();
  const session = await db
    .collection<RunDevSession>("rundev_sessions")
    .findOne({ eventId, teamCode }, { projection: { _id: 0 } });

  if (!session) {
    return { status: 404, body: { success: false, message: "Session not started." } };
  }

  const relayConfig = (await getPersistedRunDevEvent(eventId))?.relayConfig ?? DEFAULT_RELAY_CONFIG;
  return {
    status: 200,
    body: {
      success: true,
      session,
      timing: getTimingView(session, relayConfig),
      quizQuestions:
        session.currentRound >= 4 ? getPublicQuizQuestions(relayConfig.round4.questions) : [],
    },
  };
}

async function ensureTestSquad(
  eventId: string,
  teamCode: string,
  teamName: string
): Promise<RunDevSquad> {
  const db = await getDb();
  const col = db.collection<RunDevSquad>("rundev_squads");
  const existing = await col.findOne({ eventId, teamCode }, { projection: { _id: 0 } });
  if (existing) return existing;

  const created: RunDevSquad = {
    squadId: TEST_SQUAD_ID,
    teamCode,
    teamName,
    eventId,
    members: [
      {
        ticketId: `${TEST_MEMBER_TICKET_PREFIX}01`,
        name: teamName,
        email: "smrelaytest@gdgbppimt.local",
        isLaptopBringer: true,
      },
    ],
    attended: true,
    checkedInAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
  };
  await col.updateOne({ eventId, teamCode }, { $setOnInsert: created }, { upsert: true });
  return (await col.findOne({ eventId, teamCode }, { projection: { _id: 0 } })) ?? created;
}

export async function startRelaySession(
  eventId: string,
  teamCode: string,
  options: RelayRequestOptions = {}
): Promise<RelayServiceResult> {
  const event = await getPersistedRunDevEvent(eventId);
  if (!event) {
    return { status: 404, body: { success: false, message: "Run Dev event not found." } };
  }

  if (!options.allowBeforeStart) {
    const state = getRunDevStartState(event, Date.now());
    if (state.phase !== "live") {
      const message =
        state.phase === "scheduled"
          ? "Competition countdown is still running. Wait until the scheduled start time."
          : state.phase === "invalid"
            ? "The scheduled start is invalid. Ask the organizer to correct it."
            : "Competition has not started yet. Wait for the organizer to start the relay.";
      return { status: 403, body: { success: false, message } };
    }
  }

  const db = await getDb();
  const squadsCol = db.collection<RunDevSquad>("rundev_squads");
  const sessionsCol = db.collection<RunDevSession>("rundev_sessions");

  let squad: RunDevSquad | null = await squadsCol.findOne(
    { eventId, $or: [{ teamCode }, { teamCode: teamCode.toUpperCase() }] },
    { projection: { _id: 0 } }
  );
  if (!squad && options.allowWithoutCheckIn) {
    squad = await ensureTestSquad(eventId, teamCode, options.fallbackTeamName || teamCode);
  }
  if (!squad) {
    return { status: 404, body: { success: false, message: "No team found with that name. Check the exact team name you registered with." } };
  }
  if (!squad.attended && !options.allowWithoutCheckIn) {
    return {
      status: 403,
      body: {
        success: false,
        message: "Venue check-in required. Ask an organizer to mark your squad present first.",
      },
    };
  }

  const existing = await sessionsCol.findOne({ eventId, teamCode }, { projection: { _id: 0 } });
  let activeSession: RunDevSession;
  if (!existing) {
    const created: RunDevSession = {
      teamCode,
      teamName: squad.teamName,
      eventId,
      startedAt: new Date().toISOString(),
      round1StartedAt: new Date().toISOString(),
      penaltySeconds: 0,
      currentRound: 1,
    };
    await sessionsCol.insertOne(created);
    activeSession = created;
  } else {
    activeSession = existing;
  }

  const relayConfig = event.relayConfig ?? DEFAULT_RELAY_CONFIG;
  return {
    status: 200,
    body: {
      success: true,
      squad,
      session: activeSession,
      timing: getTimingView(activeSession, relayConfig),
      quizQuestions:
        activeSession.currentRound >= 4
          ? getPublicQuizQuestions(relayConfig.round4.questions)
          : [],
    },
  };
}

export async function submitRelayRound(
  eventId: string,
  teamCode: string,
  round: number,
  payload: Record<string, unknown>
): Promise<RelayServiceResult> {
  const db = await getDb();
  const sessionsCol = db.collection<RunDevSession>("rundev_sessions");
  const session = await sessionsCol.findOne({ eventId, teamCode }, { projection: { _id: 0 } });
  if (!session) {
    return {
      status: 404,
      body: {
        success: false,
        message: "Relay session not found. Please log in with Team Code.",
      },
    };
  }

  if (session.finishedAt) {
    return { status: 200, body: { success: true, session, message: "Relay already completed." } };
  }

  const relayConfig = (await getPersistedRunDevEvent(eventId))?.relayConfig ?? DEFAULT_RELAY_CONFIG;
  const nowMs = Date.now();
  const durations = getRoundDurations(relayConfig);

  if (round !== session.currentRound) {
    return {
      status: 400,
      body: { success: false, message: `You are currently on Round ${session.currentRound}.` },
    };
  }

  const roundNumber = round as 1 | 2 | 3 | 4;
  const roundDeadlineMs = getRoundDeadlineMs(session, roundNumber, durations);

  // Auto-advance: if the current round's time has expired, move to the next round
  // so the squad is never stuck. Round 4 expiry finishes the relay.
  if (Number.isFinite(roundDeadlineMs) && nowMs > roundDeadlineMs) {
    if (roundNumber >= 4) {
      const finished = await sessionsCol.findOneAndUpdate(
        { eventId, teamCode },
        {
          $set: {
            finishedAt: new Date().toISOString(),
            round4Passed: false,
            lockUntil: 0,
          },
        },
        { returnDocument: "after", projection: { _id: 0 } }
      );
      const updatedCfg =
        (await getPersistedRunDevEvent(eventId))?.relayConfig ?? DEFAULT_RELAY_CONFIG;
      return {
        status: 200,
        body: {
          success: true,
          session: finished,
          timing: finished ? getTimingView(finished, updatedCfg) : undefined,
          message: "Round 4 time expired. Relay finished.",
        },
      };
    }

    const nextRound = (roundNumber + 1) as 1 | 2 | 3 | 4;
    const now = new Date().toISOString();
    const set: Record<string, unknown> = {
      currentRound: nextRound,
      [`round${nextRound}StartedAt`]: now,
    };
    const unset: Record<string, ""> = {
      [`round${roundNumber}SubmittedAt`]: "",
    };
    for (let n = nextRound + 1; n <= 4; n += 1) unset[`round${n}StartedAt`] = "";

    const advanced = await sessionsCol.findOneAndUpdate(
      { eventId, teamCode },
      { $set: set, $unset: unset },
      { returnDocument: "after", projection: { _id: 0 } }
    );
    const updatedCfg =
      (await getPersistedRunDevEvent(eventId))?.relayConfig ?? DEFAULT_RELAY_CONFIG;
    return {
      status: 200,
      body: {
        success: true,
        session: advanced,
        timing: advanced ? getTimingView(advanced, updatedCfg) : undefined,
        message: `Round ${roundNumber} time expired. Auto-advanced to Round ${nextRound}.`,
      },
    };
  }

  if (!Number.isFinite(roundDeadlineMs) || nowMs > roundDeadlineMs) {
    return {
      status: 400,
      body: {
        success: false,
        message: `Round ${roundNumber} time limit (${durations[roundNumber - 1]} mins) has expired.`,
      },
    };
  }

  if (round === 1) {
    const round1Url = typeof payload.round1Url === "string" ? payload.round1Url.trim() : "";
    if (!isValidDesignUrl(round1Url)) {
      return {
        status: 400,
        body: {
          success: false,
          message:
            "That does not look like a valid design link. Use the share link from your design tool (Figma, Canva, Adobe XD, Penpot, Miro, Sketch, Photoshop cloud link, etc.) — it should start with https://.",
        },
      };
    }

    const updated = await sessionsCol.findOneAndUpdate(
      { eventId, teamCode },
      {
        $set: {
          round1Url,
          round1SubmittedAt: new Date().toISOString(),
          round2StartedAt: new Date().toISOString(),
          currentRound: 2,
        },
      },
      { returnDocument: "after", projection: { _id: 0 } }
    );
    return { status: 200, body: { success: true, session: updated, timing: updated ? getTimingView(updated, relayConfig) : undefined } };
  }

  if (round === 2) {
    const round2Notes = typeof payload.round2Notes === "string" ? payload.round2Notes.trim() : "";
    const confirmed = Boolean(payload.confirmed);
    if (!confirmed || round2Notes.length < 5) {
      return {
        status: 400,
        body: {
          success: false,
          message: "Please confirm your local prototype is running and add brief build notes.",
        },
      };
    }

    const updated = await sessionsCol.findOneAndUpdate(
      { eventId, teamCode },
      {
        $set: {
          round2Notes: round2Notes.slice(0, 600),
          round2SubmittedAt: new Date().toISOString(),
          round3StartedAt: new Date().toISOString(),
          currentRound: 3,
        },
      },
      { returnDocument: "after", projection: { _id: 0 } }
    );
    return { status: 200, body: { success: true, session: updated, timing: updated ? getTimingView(updated, relayConfig) : undefined } };
  }

  if (round === 3) {
    const round3LiveUrl =
      typeof payload.round3LiveUrl === "string" ? payload.round3LiveUrl.trim() : "";
    const check = await checkLiveUrlReachable(round3LiveUrl);
    if (!check.ok) {
      return {
        status: 400,
        body: {
          success: false,
          message:
            "We could not open that link. Make sure your site is live, starts with https:// and loads in a browser (Vercel, Netlify, Cloudflare Pages, Firebase Hosting, GitHub Pages, Render, Cloud Run — all fine). If it just went live, wait a few seconds and try again.",
        },
      };
    }

    const updated = await sessionsCol.findOneAndUpdate(
      { eventId, teamCode },
      {
        $set: {
          round3LiveUrl,
          round3HttpOk: true,
          round3SubmittedAt: new Date().toISOString(),
          round4StartedAt: new Date().toISOString(),
          currentRound: 4,
        },
      },
      { returnDocument: "after", projection: { _id: 0 } }
    );
    return {
      status: 200,
      body: {
        success: true,
        session: updated,
        timing: updated ? getTimingView(updated, relayConfig) : undefined,
        quizQuestions: getPublicQuizQuestions(relayConfig.round4.questions),
      },
    };
  }

  if (round === 4) {
    const answers =
      payload.answers && typeof payload.answers === "object"
        ? (payload.answers as Record<string, number>)
        : {};
    const graded = gradeQuizAnswers(
      answers,
      relayConfig.round4.questions,
      relayConfig.round4.passScore
    );
    const attempts = (session.round4Attempts || 0) + 1;

    const updated = await sessionsCol.findOneAndUpdate(
      { eventId, teamCode },
      {
        $set: {
          round4Score: graded.score,
          round4Passed: true,
          round4Attempts: attempts,
          lockUntil: 0,
          finishedAt: new Date().toISOString(),
        },
      },
      { returnDocument: "after", projection: { _id: 0 } }
    );
    return { status: 200, body: { success: true, session: updated, timing: updated ? getTimingView(updated, relayConfig) : undefined } };
  }

  return { status: 400, body: { success: false, message: "Invalid round number" } };
}

/** Test-console helper: wipe the squad + session so the relay can be replayed. */
export async function resetRelayTeam(eventId: string, teamCode: string): Promise<RelayServiceResult> {
  const db = await getDb();
  await db.collection<RunDevSession>("rundev_sessions").deleteOne({ eventId, teamCode });
  await db.collection<RunDevSquad>("rundev_squads").deleteOne({ eventId, teamCode });
  return { status: 200, body: { success: true, message: "Test session reset." } };
}

/** Test-console helper: jump straight to a round so every screen can be verified. */
export async function jumpRelayRound(
  eventId: string,
  teamCode: string,
  round: number
): Promise<RelayServiceResult> {
  if (![1, 2, 3, 4].includes(round)) {
    return { status: 400, body: { success: false, message: "Invalid round number" } };
  }
  const db = await getDb();
  const sessionsCol = db.collection<RunDevSession>("rundev_sessions");
  const session = await sessionsCol.findOne({ eventId, teamCode }, { projection: { _id: 0 } });
  if (!session) {
    return { status: 404, body: { success: false, message: "Start the relay first." } };
  }
  const now = new Date().toISOString();
  const set: Record<string, unknown> = {
    currentRound: round,
  };
  const unset: Record<string, ""> = {
    finishedAt: "",
    round4Score: "",
    round4Passed: "",
    lockUntil: "",
  };
  for (let n = 1; n <= round; n += 1) {
    const key = `round${n}StartedAt`;
    if (!session[key as keyof RunDevSession]) set[key] = now;
  }
  // Give the jumped-to round a fresh window and clear stale submissions ahead of it.
  set[`round${round}StartedAt`] = now;
  for (let n = round + 1; n <= 4; n += 1) unset[`round${n}StartedAt`] = "";
  unset[`round${round}SubmittedAt`] = "";

  const updated = await sessionsCol.findOneAndUpdate(
    { eventId, teamCode },
    { $set: set, $unset: unset },
    { returnDocument: "after", projection: { _id: 0 } }
  );
  const relayConfig = (await getPersistedRunDevEvent(eventId))?.relayConfig ?? DEFAULT_RELAY_CONFIG;
  return {
    status: 200,
    body: {
      success: true,
      session: updated,
      timing: updated ? getTimingView(updated, relayConfig) : undefined,
      quizQuestions:
        updated && updated.currentRound >= 4
          ? getPublicQuizQuestions(relayConfig.round4.questions)
          : [],
    },
  };
}


