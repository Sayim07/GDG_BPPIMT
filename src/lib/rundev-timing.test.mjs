import assert from "node:assert/strict";
import { test } from "node:test";
import {
  computeRelayElapsedSeconds,
  getRoundDeadlineMs,
  getRoundDurations,
} from "./rundev-timing.ts";

const usedRounds = { round1: 20, round2: 20, round3: 10, round4: 10 };

function at(minutesFromStart) {
  return Date.parse("2026-12-16T09:00:00.000Z") + minutesFromStart * 60_000;
}

function sessionAt(rounds) {
  const session = {
    teamCode: "SM07S",
    teamName: "SM07S",
    eventId: "gdg-run-dev-2026",
    startedAt: new Date(at(0)).toISOString(),
    penaltySeconds: 0,
    currentRound: 1,
  };
  for (const [round, minutes] of Object.entries(rounds)) {
    session[`round${round}StartedAt`] = new Date(at(minutes[0])).toISOString();
  }
  return session;
}

test("each round is capped at its own window instead of one 60-minute block", () => {
  const durations = getRoundDurations();
  assert.deepEqual(durations, [20, 20, 10, 10]);

  const session = sessionAt({ 1: [0, 0] });
  assert.equal(getRoundDeadlineMs(session, 1, durations), at(20));
  // Rounds 2-4 have not started yet, so they must not expose a deadline.
  assert.ok(Number.isNaN(getRoundDeadlineMs(session, 2, durations)));
});

test("overrunning round 1 does not eat into round 2's window", () => {
  const durations = getRoundDurations();
  const session = sessionAt({ 1: [0, 0], 2: [35, 35] });
  // Round 1 ran 20 min over its limit; only 20 minutes can count.
  assert.equal(
    computeRelayElapsedSeconds(session, durations, at(35)),
    20 * 60 + 0
  );
  assert.equal(getRoundDeadlineMs(session, 2, durations), at(55));
});

test("official time counts submitted rounds plus the in-flight round only", () => {
  const durations = getRoundDurations();
  const session = {
    ...sessionAt({ 1: [0, 0], 2: [18, 20], 3: [40, 45] }),
    round1SubmittedAt: new Date(at(18)).toISOString(),
    round2SubmittedAt: new Date(at(40)).toISOString(),
    currentRound: 3,
  };
  // R1 18m + R2 20m (22m spent, capped) + R3 10m (capped at its 10m window).
  assert.equal(computeRelayElapsedSeconds(session, durations, at(50)), (18 + 20 + 10) * 60);
});

test("judge penalties are added to the per-round official time", () => {
  const durations = getRoundDurations();
  const session = {
    ...sessionAt({ 1: [0, 0], 2: [12, 12], 3: [30, 30], 4: [38, 38] }),
    round1SubmittedAt: new Date(at(12)).toISOString(),
    round2SubmittedAt: new Date(at(30)).toISOString(),
    round3SubmittedAt: new Date(at(38)).toISOString(),
    finishedAt: new Date(at(45)).toISOString(),
    penaltySeconds: 60,
    currentRound: 4,
  };
  // 12 + 18 + 8 + 7 minutes of round windows + 60s penalty.
  assert.equal(computeRelayElapsedSeconds(session, durations, at(60)), (12 + 18 + 8 + 7) * 60 + 60);
});

test("custom per-round durations from the organizer config are honoured", () => {
  const durations = getRoundDurations({
    durationMinutes: 60,
    round1: { title: "", brief: "", durationMinutes: 15 },
    round2: { title: "", brief: "", durationMinutes: 25 },
    round3: { title: "", brief: "", durationMinutes: 5 },
    round4: { title: "", brief: "", passScore: 8, lockSeconds: 20, questions: [], durationMinutes: 15 },
  });
  assert.deepEqual(durations, [15, 25, 5, 15]);
});
