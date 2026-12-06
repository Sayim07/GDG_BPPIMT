import assert from "node:assert/strict";
import { test } from "node:test";
import { getEventRegistrationState, isRunDevTicketPhase } from "./rundev-competition.ts";

const start = "2026-12-06T09:00:00.000Z";
const end = "2026-12-07T09:00:00.000Z";
const startMs = Date.parse(start);
const endMs = Date.parse(end);
const event = { status: "upcoming", rsvpClosed: true };

test("a saved start overrides a legacy closed switch, with exact start and end boundaries", () => {
  const scheduled = { ...event, registrationStartAt: start, registrationEndAt: end };
  assert.equal(getEventRegistrationState(scheduled, startMs - 1).status, "scheduled");
  assert.equal(getEventRegistrationState(scheduled, startMs).status, "open");
  assert.equal(getEventRegistrationState(scheduled, endMs - 1).status, "open");
  assert.deepEqual(getEventRegistrationState(scheduled, endMs), { status: "closed", reason: "ended" });
  assert.deepEqual(getEventRegistrationState({ ...scheduled, status: "past" }, startMs), { status: "closed", reason: "past" });
});

test("an explicit pause wins over the schedule and clearing a start restores manual control", () => {
  const scheduled = { ...event, registrationStartAt: start };
  assert.deepEqual(getEventRegistrationState({ ...scheduled, registrationPaused: true }, startMs), { status: "closed", reason: "paused" });
  assert.equal(getEventRegistrationState({ ...scheduled, registrationPaused: false }, startMs).status, "open");
  assert.equal(getEventRegistrationState({ ...scheduled, registrationStartAt: "" }, startMs).status, "closed");
  assert.equal(getEventRegistrationState({ ...event, rsvpClosed: false }, startMs).status, "open");
});

test("switching to Run Dev Phase B uses its deadline, not the expired Phase A deadline", () => {
  const phaseA = {
    ...event,
    isRunDev: true,
    registrationStartAt: start,
    rsvpPhase: "registration",
    phase1EndAt: end,
    phase2EndAt: "2026-12-08T09:00:00.000Z",
  };
  const phaseB = { ...phaseA, rsvpPhase: "rsvp_open" };
  assert.equal(getEventRegistrationState(phaseA, endMs).status, "closed");
  assert.ok(isRunDevTicketPhase(phaseB));
  const lookup = getEventRegistrationState(phaseB, endMs);
  assert.equal(lookup.status, "open");
  if (lookup.status === "open") assert.equal(lookup.countdown?.targetIso, phaseB.phase2EndAt);
  assert.equal(getEventRegistrationState(phaseB, Date.parse(phaseB.phase2EndAt)).status, "closed");
});

test("an enabled relay only closes registration when it starts", () => {
  const runDev = { ...event, isRunDev: true, registrationStartAt: start, competitionLive: true, competitionStartAt: end };
  assert.equal(getEventRegistrationState(runDev, endMs - 1).status, "open");
  assert.deepEqual(getEventRegistrationState(runDev, endMs), { status: "closed", reason: "competition" });
});
