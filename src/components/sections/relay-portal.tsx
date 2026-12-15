"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  ExternalLink,
  Loader2,
  RotateCcw,
  ShieldAlert,
  SkipForward,
} from "lucide-react";
import { generateQrMatrix, qrMatrixToSvg } from "@/lib/qr-code";
import { formatRunDevCountdown } from "@/lib/rundev-competition";
import {
  computeRelayElapsedSeconds,
  getRoundDeadlineMs,
  getRoundDurations,
  type RelayTimingView,
  type RoundDurations,
} from "@/lib/rundev-timing";
import { useRunDevCompetition } from "@/lib/use-rundev-competition";
import {
  RunDevQuizQuestionPublic,
  RunDevSession,
  RunDevSquad,
} from "@/lib/rundev-types";

const ROUND_NAMES = [
  { num: 1, title: "Material sketch", detail: "UI/UX wireframe" },
  { num: 2, title: "Gemini Forge", detail: "Vibecoding" },
  { num: 3, title: "Cloud Run", detail: "Deploy and ship" },
  { num: 4, title: "GCP Gauntlet", detail: "Tech quiz" },
] as const;

const CARD = "rounded-2xl border border-border-subtle bg-surface-card";
const FIELD =
  "w-full h-11 px-3.5 rounded-[10px] border border-border-strong bg-surface-page text-sm text-text-primary placeholder:text-text-tertiary focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1a73e8] focus-visible:ring-offset-2 focus-visible:ring-offset-surface-card";
const PRIMARY =
  "inline-flex items-center justify-center gap-2 h-11 px-5 rounded-[10px] bg-[#1a73e8] text-white text-sm font-medium transition-colors hover:bg-[#1557b0] disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1a73e8] focus-visible:ring-offset-2 focus-visible:ring-offset-surface-card";

function formatClock(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export interface RelayPortalProps {
  eventId: string;
  /** "student" hits /api/rundev/session; "test" hits the fixed-team private console API. */
  mode?: "student" | "test";
  /** Test mode: the team code that is locked in and cannot be typed. */
  lockedTeamCode?: string;
  /** Test mode only: called after a successful reset / jump so parents can refresh. */
  onSessionChange?: () => void;
}

export function RelayPortal({
  eventId,
  mode = "student",
  lockedTeamCode,
  onSessionChange,
}: RelayPortalProps) {
  const isTest = mode === "test";
  const endpoint = isTest ? "/api/sm/testrelay/session" : "/api/rundev/session";
  const fixedCode = lockedTeamCode;

  const [teamCodeInput, setTeamCodeInput] = useState(fixedCode ?? "");
  const [starting, setStarting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [squad, setSquad] = useState<RunDevSquad | null>(null);
  const [session, setSession] = useState<RunDevSession | null>(null);
  const [timing, setTiming] = useState<RelayTimingView | null>(null);
  const [quizQuestions, setQuizQuestions] = useState<RunDevQuizQuestionPublic[]>([]);
  const { state: competition, statusUnavailable } = useRunDevCompetition(
    eventId,
    !isTest && !session
  );

  const [round1Url, setRound1Url] = useState("");
  const [round2Notes, setRound2Notes] = useState("");
  const [round2Confirmed, setRound2Confirmed] = useState(false);
  const [round3LiveUrl, setRound3LiveUrl] = useState("");
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [submitting, setSubmitting] = useState(false);

  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // Test mode resumes an in-progress session on reload so a refresh does not lose progress.
  useEffect(() => {
    if (!isTest) return;
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch(endpoint, { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled || !data?.success) return;
        setSession(data.session);
        setTiming(data.timing ?? null);
        if (Array.isArray(data.quizQuestions)) setQuizQuestions(data.quizQuestions);
      } catch {
        // No resumable session yet.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isTest, endpoint]);

  const roundDurations: RoundDurations = useMemo(
    () => (timing ? ([...timing.roundMinutes] as RoundDurations) : getRoundDurations()),
    [timing]
  );

  // Only the current round's own window counts; the relay runs 20-20-10-10, not one block.
  const roundRemainingSec = useMemo(() => {
    if (!session) return 0;
    const deadlineMs =
      timing?.roundDeadlines[session.currentRound - 1] ??
      getRoundDeadlineMs(session, session.currentRound, roundDurations);
    if (!Number.isFinite(deadlineMs)) return 0;
    return Math.max(0, Math.floor((deadlineMs - nowMs) / 1000));
  }, [session, timing, roundDurations, nowMs]);

  const officialElapsedSec = useMemo(() => {
    if (!session) return 0;
    return computeRelayElapsedSeconds(session, roundDurations, nowMs);
  }, [session, roundDurations, nowMs]);

  const liveQrDataUrl = useMemo(() => {
    if (!session?.round3LiveUrl) return "";
    const matrix = generateQrMatrix(session.round3LiveUrl);
    return `data:image/svg+xml;utf8,${encodeURIComponent(
      qrMatrixToSvg(matrix, "#202124", "#FFFFFF")
    )}`;
  }, [session?.round3LiveUrl]);

  const handleStart = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setErrorMsg(null);
    const code = (fixedCode ?? teamCodeInput).trim().toUpperCase();
    if (!code) {
      setErrorMsg("Enter your Team Name.");
      return;
    }

    setStarting(true);
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "start", eventId, teamCode: code }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMsg(data.message || "Unable to start the relay.");
        return;
      }
      setSquad(data.squad);
      setSession(data.session);
      setTiming(data.timing ?? null);
      if (Array.isArray(data.quizQuestions)) setQuizQuestions(data.quizQuestions);
    } catch {
      setErrorMsg("Network error starting the relay.");
    } finally {
      setStarting(false);
    }
  };

  const handleSubmitRound = async (round: 1 | 2 | 3 | 4) => {
    if (!session) return;
    setErrorMsg(null);
    setSubmitting(true);

    try {
      const payload: Record<string, unknown> = {
        action: "submitRound",
        eventId,
        teamCode: session.teamCode,
        round,
      };
      if (round === 1) payload.round1Url = round1Url;
      if (round === 2) {
        payload.round2Notes = round2Notes;
        payload.confirmed = round2Confirmed;
      }
      if (round === 3) payload.round3LiveUrl = round3LiveUrl;
      if (round === 4) payload.answers = quizAnswers;

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (data.session) setSession(data.session);
      if (data.timing) setTiming(data.timing);
      if (Array.isArray(data.quizQuestions)) setQuizQuestions(data.quizQuestions);
      if (!data.success) setErrorMsg(data.message || "That submission could not be verified.");
    } catch {
      setErrorMsg("Network error submitting the round.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleTestAction = async (action: "reset" | "jump", round?: number) => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, round }),
      });
      const data = await res.json();
      if (!data.success) {
        setErrorMsg(data.message || "Test action failed.");
        return;
      }
      if (action === "reset") {
        setSquad(null);
        setSession(null);
        setTiming(null);
        setQuizQuestions([]);
        setRound1Url("");
        setRound2Notes("");
        setRound2Confirmed(false);
        setRound3LiveUrl("");
        setQuizAnswers({});
      } else if (data.session) {
        setSession(data.session);
        setTiming(data.timing ?? null);
        if (Array.isArray(data.quizQuestions)) setQuizQuestions(data.quizQuestions);
      }
      onSessionChange?.();
    } catch {
      setErrorMsg("Network error running the test action.");
    } finally {
      setSubmitting(false);
    }
  };

  const activeRound = session ? ROUND_NAMES[session.currentRound - 1] : null;
  const lastRound = (session?.currentRound ?? 1) >= 4;
  const roundIsTight = roundRemainingSec > 0 && roundRemainingSec <= 60;

  return (
    <div className="space-y-5">
      {!isTest && (
        <div className="flex items-center">
          <Link
            href={`/events/${eventId}`}
            className="inline-flex items-center gap-1.5 h-8 text-sm font-medium text-text-secondary transition-colors hover:text-text-primary"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to event</span>
          </Link>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2.5 p-3.5 rounded-xl border border-border-subtle bg-surface-card text-sm text-text-primary"
        >
          <ShieldAlert className="w-4 h-4 mt-0.5 flex-shrink-0 text-[#c5221f]" />
          <span>{errorMsg}</span>
        </div>
      )}

      {!session ? (
        /* ---------- Entry gate ---------- */
        <div className={`${CARD} p-6 sm:p-8`}>
          <p className="text-xs font-mono text-text-tertiary">GDG Run Dev</p>
          <h1 className="mt-2 font-heading text-xl sm:text-2xl font-medium tracking-tight text-text-primary">
            {isTest ? "Rehearse the full four-round relay" : "Enter your Team Name"}
          </h1>
          <p className="mt-2 max-w-prose text-sm leading-relaxed text-text-secondary">
            {isTest
              ? "This runs the same rounds, checks and database writes as the student portal, using the fixed test code."
              : "One laptop per squad signs in with your registered Team Name. An organizer must mark your squad present at the venue before the first round opens."}
          </p>

          {isTest ? (
            <div className="mt-6 space-y-3">
              <div className="flex flex-col gap-3 sm:flex-row">
                <input
                  type="text"
                  aria-label="Team Code"
                  value={fixedCode ?? ""}
                  readOnly
                  className={`${FIELD} font-mono text-text-secondary sm:flex-1`}
                />
                <button
                  type="button"
                  onClick={() => void handleStart()}
                  disabled={starting}
                  className={PRIMARY}
                >
                  {starting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <SkipForward className="w-4 h-4" />
                  )}
                  <span>Start relay</span>
                </button>
              </div>
              <p className="text-xs text-text-tertiary">
                No countdown and no venue check-in here. Progress is saved to MongoDB exactly like a
                real squad.
              </p>
            </div>
          ) : (
            <>
              <p className="mt-6 flex flex-wrap items-baseline gap-x-2 text-sm text-text-secondary">
                <span role="status">
                  {statusUnavailable
                    ? "Could not reach relay status. Retrying"
                    : competition?.phase === "scheduled"
                      ? "Relay opens in"
                      : competition?.phase === "live"
                        ? "Relay is live"
                        : competition?.phase === "invalid"
                          ? "The scheduled start time is invalid. Ask an organizer to fix it"
                          : competition
                            ? "Waiting for the organizer to open the relay"
                            : "Checking relay status"}
                </span>
                {!statusUnavailable && competition?.phase === "scheduled" && (
                  <span role="timer" className="font-mono tabular-nums text-text-primary">
                    {formatRunDevCountdown(competition.remainingMs)}
                  </span>
                )}
              </p>

              <form onSubmit={handleStart} className="mt-4 flex flex-col gap-3 sm:flex-row">
                <input
                  type="text"
                  aria-label="Team Name"
                  value={teamCodeInput}
                  onChange={(e) => setTeamCodeInput(e.target.value)}
                  placeholder="Enter your Team Name"
                  autoComplete="off"
                  spellCheck={false}
                  className={`${FIELD} font-semibold tracking-wide sm:flex-1`}
                />
                <button
                  type="submit"
                  disabled={starting || statusUnavailable || competition?.phase !== "live"}
                  className={PRIMARY}
                >
                  {starting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Start relay</span>
                </button>
              </form>
            </>
          )}
        </div>
      ) : session.finishedAt ? (
        /* ---------- Finished ---------- */
        <div className="space-y-4">
          <div className={`${CARD} p-6 sm:p-8`}>
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-[#e6f4ea] dark:bg-[#0f2a19] text-[#137333] dark:text-[#81c995]">
                <Check className="w-4 h-4" />
              </span>
              <p className="text-xs font-mono text-text-tertiary">Relay complete</p>
            </div>

            <h2 className="mt-4 font-heading text-xl sm:text-2xl font-medium tracking-tight text-text-primary">
              {session.teamName}
            </h2>
            <p className="mt-1 text-sm text-text-secondary">
              Team Name <span className="font-semibold text-text-primary">{session.teamName}</span>
              {isTest
                ? " - saved to MongoDB like a real squad"
                : " - your submissions are recorded for the judges"}
            </p>

            <div className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border-subtle bg-border-subtle sm:grid-cols-4">
              <div className="bg-surface-card px-4 py-3.5">
                <p className="text-[11px] text-text-tertiary">Official time</p>
                <p className="mt-1 font-mono text-lg tabular-nums text-text-primary">
                  {formatClock(officialElapsedSec)}
                </p>
              </div>
              <div className="bg-surface-card px-4 py-3.5">
                <p className="text-[11px] text-text-tertiary">Penalty</p>
                <p className="mt-1 font-mono text-lg tabular-nums text-text-primary">
                  {session.penaltySeconds > 0 ? `+${session.penaltySeconds}s` : "None"}
                </p>
              </div>
              <div className="bg-surface-card px-4 py-3.5">
                <p className="text-[11px] text-text-tertiary">Round windows</p>
                <p className="mt-1 font-mono text-lg tabular-nums text-text-primary">
                  {roundDurations.join("+")}
                </p>
              </div>
              <div className="bg-surface-card px-4 py-3.5">
                <p className="text-[11px] text-text-tertiary">Quiz score</p>
                <p className="mt-1 font-mono text-lg tabular-nums text-text-primary">
                  {typeof session.round4Score === "number"
                    ? `${session.round4Score}/${quizQuestions.length || 10}`
                    : "Not scored"}
                </p>
              </div>
            </div>

            {session.round3LiveUrl && (
              <div className="mt-6 flex flex-wrap items-center gap-4 border-t border-border-subtle pt-6">
                <div className="p-2.5 rounded-xl border border-border-subtle bg-white">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={liveQrDataUrl} alt="QR code for the deployed app" className="w-32 h-32" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-text-tertiary">Deployed app</p>
                  <a
                    href={session.round3LiveUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-flex items-center gap-1.5 max-w-full text-sm font-medium text-[#1a73e8] hover:underline"
                  >
                    <span className="truncate">{session.round3LiveUrl}</span>
                    <ExternalLink className="w-3.5 h-3.5 flex-shrink-0" />
                  </a>
                </div>
              </div>
            )}
          </div>

          {isTest && (
            <button
              type="button"
              onClick={() => void handleTestAction("reset")}
              disabled={submitting}
              className="inline-flex items-center gap-2 h-10 px-3.5 rounded-[10px] border border-border-strong bg-surface-card text-sm font-medium text-text-primary transition-colors hover:bg-surface-subtle disabled:opacity-50"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reset and run again</span>
            </button>
          )}
        </div>
      ) : (
        /* ---------- Running ---------- */
        <div className="space-y-4">
          {/* The clock: the one rich element on the screen. */}
          <div className={`${CARD} p-5 sm:p-6`}>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-[11px] font-mono text-text-tertiary">
                  Round {session.currentRound} of 4
                </p>
                <p className="mt-1 text-sm font-medium text-text-primary">{activeRound?.title}</p>
              </div>
              <div className="text-right">
                <p className="text-[11px] text-text-tertiary">Time in this round</p>
                <p
                  aria-live="off"
                  className={`mt-0.5 font-mono text-3xl sm:text-4xl font-medium leading-none tabular-nums ${
                    roundIsTight ? "text-[#c5221f] dark:text-[#f28b82]" : "text-text-primary"
                  }`}
                >
                  {formatClock(roundRemainingSec)}
                </p>
              </div>
            </div>

            {/* Signature detail: one lane per round. */}
            <div className="mt-5 grid grid-cols-4 gap-2">
              {ROUND_NAMES.map((r) => {
                const done = session.currentRound > r.num;
                const active = session.currentRound === r.num;
                return (
                  <div key={r.num}>
                    <div
                      className={`h-1.5 rounded-full ${
                        done
                          ? "bg-[#34a853]"
                          : active
                            ? roundIsTight
                              ? "bg-[#c5221f]"
                              : "bg-[#1a73e8]"
                            : "bg-border-subtle"
                      }`}
                    />
                    <p
                      className={`mt-2 text-[11px] tabular-nums ${
                        active ? "font-medium text-text-primary" : "text-text-tertiary"
                      }`}
                    >
                      R{r.num} - {roundDurations[r.num - 1]}m
                    </p>
                    <p className="mt-0.5 text-[11px] text-text-tertiary">
                      {done ? "Done" : active ? "Running" : "Locked"}
                    </p>
                  </div>
                );
              })}
            </div>

            <p className="mt-5 flex flex-wrap items-baseline gap-x-2 border-t border-border-subtle pt-3 text-xs text-text-tertiary tabular-nums">
              <span>Official time</span>
              <span className="font-mono text-sm text-text-primary">
                {formatClock(officialElapsedSec)}
              </span>
              <span className="text-text-tertiary">
                (rounds {roundDurations.join("+")} min)
              </span>
            </p>
          </div>

          {/* Squad */}
          <div className={`${CARD} p-5`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-mono text-[11px] text-text-tertiary">Team</p>
                <p className="mt-0.5 text-sm font-medium text-text-primary">{session.teamName}</p>
                {squad && squad.members.length > 0 && (
                  <p className="mt-1 text-xs text-text-secondary">
                    {squad.members.map((m) => m.name).join(", ")}
                  </p>
                )}
              </div>
            </div>

            {isTest && (
              <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-border-subtle pt-4">
                <span className="mr-1 text-[11px] text-text-tertiary">Jump to</span>
                {[1, 2, 3, 4].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => void handleTestAction("jump", n)}
                    disabled={submitting}
                    className="h-8 px-2.5 rounded-lg border border-border-subtle bg-surface-page text-[11px] font-medium text-text-secondary transition-colors hover:text-text-primary disabled:opacity-50"
                  >
                    Round {n}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => void handleTestAction("reset")}
                  disabled={submitting}
                  className="ml-auto inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-border-subtle bg-surface-page text-[11px] font-medium text-text-secondary transition-colors hover:text-text-primary disabled:opacity-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset
                </button>
              </div>
            )}
          </div>

          {/* Current round task */}
          <div className={`${CARD} p-5 sm:p-6`}>
            {session.currentRound === 1 && (
              <div className="space-y-4">
                <div>
                  <h2 className="font-heading text-base font-medium text-text-primary">
                    Material sketch
                  </h2>
                  <p className="mt-1 text-sm leading-relaxed text-text-secondary">
                    Design the two screens for your idea in any tool you like — Figma, Canva,
                    Adobe XD, Penpot, Miro, Photoshop cloud link, whatever your team prefers —
                    then submit the share link. A valid link unlocks round 2.
                  </p>
                </div>
                <input
                  type="url"
                  value={round1Url}
                  onChange={(e) => setRound1Url(e.target.value)}
                  placeholder="https://figma.com/... or https://canva.com/..."
                  className={FIELD}
                />
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSubmitRound(1)}
                  className={PRIMARY}
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Submit and unlock round 2</span>
                </button>
              </div>
            )}

            {session.currentRound === 2 && (
              <div className="space-y-4">
                <div>
                  <h2 className="font-heading text-base font-medium text-text-primary">
                    Gemini Forge
                  </h2>
                  <p className="mt-1 text-sm leading-relaxed text-text-secondary">
                    Build the working prototype on this laptop from the round 1 sketch.
                  </p>
                </div>
                <textarea
                  rows={3}
                  value={round2Notes}
                  onChange={(e) => setRound2Notes(e.target.value)}
                  placeholder="What did you build?"
                  className={`${FIELD} h-auto py-2.5 resize-y`}
                />
                <label className="flex items-start gap-2.5 text-sm text-text-secondary">
                  <input
                    type="checkbox"
                    checked={round2Confirmed}
                    onChange={(e) => setRound2Confirmed(e.target.checked)}
                    className="mt-0.5 rounded border-border-strong"
                  />
                  <span>The prototype runs locally and matches the round 1 sketch.</span>
                </label>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSubmitRound(2)}
                  className={PRIMARY}
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Confirm and unlock round 3</span>
                </button>
              </div>
            )}

            {session.currentRound === 3 && (
              <div className="space-y-4">
                <div>
                  <h2 className="font-heading text-base font-medium text-text-primary">
                    Cloud Run
                  </h2>
                  <p className="mt-1 text-sm leading-relaxed text-text-secondary">
                    Deploy the prototype to a live HTTPS URL. We check that it responds before
                    unlocking the final quiz. Vercel, Netlify, Cloudflare Pages, Firebase Hosting,
                    GitHub Pages, Render, Cloud Run — any host works.
                  </p>
                </div>
                <input
                  type="url"
                  value={round3LiveUrl}
                  onChange={(e) => setRound3LiveUrl(e.target.value)}
                  placeholder="https://your-app.vercel.app or https://your-app.netlify.app"
                  className={FIELD}
                />
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSubmitRound(3)}
                  className={PRIMARY}
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Verify and unlock the final quiz</span>
                </button>
              </div>
            )}

            {session.currentRound === 4 && (
              <div className="space-y-5">
                <div>
                  <h2 className="font-heading text-base font-medium text-text-primary">
                    GCP Gauntlet
                  </h2>
                  <p className="mt-1 text-sm leading-relaxed text-text-secondary">
                    Answer all {quizQuestions.length || 10} questions. Submitting stops your clock.
                  </p>
                </div>

                <div className="divide-y divide-border-subtle rounded-xl border border-border-subtle overflow-hidden">
                  {quizQuestions.map((q, idx) => (
                    <fieldset key={q.id} className="p-4">
                      <legend className="mb-2.5 p-0">
                        <span className="text-[11px] font-mono text-text-tertiary">
                          Q{idx + 1} - {q.topic}
                        </span>
                        <span className="mt-1 block text-sm font-medium text-text-primary">
                          {q.question}
                        </span>
                      </legend>
                      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                        {q.options.map((opt, oIdx) => {
                          const selected = quizAnswers[q.id] === oIdx;
                          return (
                            <label
                              key={oIdx}
                              className={`flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2 text-xs leading-relaxed transition-colors ${
                                selected
                                  ? "border-[#1a73e8] bg-[#e8f0fe] text-text-primary dark:bg-[#152238]"
                                  : "border-border-subtle bg-surface-page text-text-secondary hover:border-border-strong"
                              }`}
                            >
                              <input
                                type="radio"
                                name={q.id}
                                checked={selected}
                                onChange={() =>
                                  setQuizAnswers((prev) => ({ ...prev, [q.id]: oIdx }))
                                }
                                className="mt-0.5 accent-[#1a73e8]"
                              />
                              <span>{opt}</span>
                            </label>
                          );
                        })}
                      </div>
                    </fieldset>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSubmitRound(4)}
                  className={PRIMARY}
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{lastRound ? "Submit quiz and stop the clock" : "Submit quiz"}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

