"use client";

import React, { use, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Code2,
  ExternalLink,
  Figma,
  Globe,
  HelpCircle,
  Loader2,
  Lock,
  Play,
  QrCode,
  Rocket,
  ShieldAlert,
  Trophy,
} from "lucide-react";
import { GridBackground } from "@/components/ui/grid-background";
import { generateQrMatrix, qrMatrixToSvg } from "@/lib/qr-code";
import { formatRunDevCountdown } from "@/lib/rundev-competition";
import { ROUND_DURATION_MINUTES } from "@/lib/rundev-quiz";
import { useRunDevCompetition } from "@/lib/use-rundev-competition";
import {
  RunDevQuizQuestionPublic,
  RunDevSession,
  RunDevSquad,
} from "@/lib/rundev-types";

const ROUND_META = [
  { num: 1, title: "Material Sketch", subtitle: "UI/UX Wireframe", icon: Figma },
  { num: 2, title: "Gemini Forge", subtitle: "Vibecoding", icon: Code2 },
  { num: 3, title: "Cloud Run", subtitle: "Deploy & Ship", icon: Rocket },
  { num: 4, title: "GCP Gauntlet", subtitle: "Tech Quiz", icon: HelpCircle },
] as const;

function formatSeconds(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export default function RunDevPlayPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: eventId } = use(params);

  const [teamCodeInput, setTeamCodeInput] = useState("");
  const [starting, setStarting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [squad, setSquad] = useState<RunDevSquad | null>(null);
  const [session, setSession] = useState<RunDevSession | null>(null);
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [quizQuestions, setQuizQuestions] = useState<RunDevQuizQuestionPublic[]>([]);
  const { state: competition, statusUnavailable } = useRunDevCompetition(eventId, !session);

  // Round inputs
  const [round1Url, setRound1Url] = useState("");
  const [round2Notes, setRound2Notes] = useState("");
  const [round2Confirmed, setRound2Confirmed] = useState(false);
  const [round3LiveUrl, setRound3LiveUrl] = useState("");
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [submitting, setSubmitting] = useState(false);

  // Live clock & 20s lock countdown
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 500);
    return () => clearInterval(t);
  }, []);

  const remainingSeconds = useMemo(() => {
    if (!expiresAt || session?.finishedAt) return 0;
    return Math.max(0, Math.floor((expiresAt - nowMs) / 1000));
  }, [expiresAt, nowMs, session?.finishedAt]);

  const lockRemainingSec = useMemo(() => {
    if (!session?.lockUntil || nowMs >= session.lockUntil) return 0;
    return Math.ceil((session.lockUntil - nowMs) / 1000);
  }, [session?.lockUntil, nowMs]);

  // Per-round remaining time
  const roundRemainingSec = useMemo(() => {
    if (!session) return 0;
    const roundStartKey = `round${session.currentRound}StartedAt` as keyof RunDevSession;
    const roundStartRaw = session[roundStartKey];
    const roundStartMs = roundStartRaw
      ? Date.parse(String(roundStartRaw))
      : Date.parse(session.startedAt);
    const roundDurationMs = ROUND_DURATION_MINUTES[session.currentRound] * 60_000;
    return Math.max(0, Math.floor((roundStartMs + roundDurationMs - nowMs) / 1000));
  }, [session, nowMs]);

  const finishedDurationSec = useMemo(() => {
    if (!session?.startedAt || !session?.finishedAt) return 0;
    const base = Math.round(
      (new Date(session.finishedAt).getTime() - new Date(session.startedAt).getTime()) / 1000
    );
    return Math.max(0, base + (session.penaltySeconds || 0));
  }, [session]);

  const liveQrDataUrl = useMemo(() => {
    if (!session?.round3LiveUrl) return "";
    const matrix = generateQrMatrix(session.round3LiveUrl);
    const svg = qrMatrixToSvg(matrix, "#111827", "#FFFFFF");
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  }, [session?.round3LiveUrl]);

  const handleStart = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const code = teamCodeInput.trim().toUpperCase();
    if (!code) {
      setErrorMsg("Enter your squad Team Code (e.g. RUN-A1B2).");
      return;
    }

    setStarting(true);
    try {
      const res = await fetch("/api/rundev/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "start",
          eventId,
          teamCode: code,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMsg(data.message || "Unable to start relay session.");
        return;
      }
      setSquad(data.squad);
      setSession(data.session);
      setExpiresAt(data.expiresAt);
      if (Array.isArray(data.quizQuestions)) {
        setQuizQuestions(data.quizQuestions);
      }
    } catch {
      setErrorMsg("Network error starting relay session.");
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

      const res = await fetch("/api/rundev/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (data.session) {
        setSession(data.session);
      }
      if (Array.isArray(data.quizQuestions)) {
        setQuizQuestions(data.quizQuestions);
      }

      if (!data.success) {
        setErrorMsg(data.message || "Submission could not be verified.");
      }
    } catch {
      setErrorMsg("Network error submitting round.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative w-full min-h-screen py-8 sm:py-12 bg-surface-page transition-colors overflow-hidden">
      <GridBackground variant="default" />

      <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <Link
            href={`/events/${eventId}`}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-text-secondary hover:text-text-primary transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Event</span>
          </Link>

          {session && !session.finishedAt && (
            <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
              <div
                className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-semibold tabular-nums border ${
                  remainingSeconds <= 300
                    ? "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800"
                    : "bg-surface-card text-text-primary border-border-subtle"
                }`}
              >
                <Clock className="w-4 h-4 text-[#1a73e8]" />
                <span>{formatSeconds(remainingSeconds)} total remaining</span>
              </div>
              <div
                className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-semibold tabular-nums border ${
                  roundRemainingSec <= 60
                    ? "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800"
                    : "bg-surface-card text-text-primary border-border-subtle"
              }`}
              >
                <Clock className="w-4 h-4 text-[#1a73e8]" />
                <span>Round {session.currentRound}: {formatSeconds(roundRemainingSec)}</span>
              </div>
            </div>
          )}
        </div>

        {errorMsg && (
          <div className="p-4 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50/90 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 text-sm flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 mt-0.5 flex-shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {!session ? (
          /* Team Code Login Gate */
          <div className="rounded-2xl border border-border-subtle bg-surface-card p-6 sm:p-8 shadow-xs space-y-5">
            <div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-blue-50 dark:bg-blue-950/50 text-[#1a73e8] dark:text-[#8ab4f8] border border-blue-200 dark:border-blue-900">
                GDG Run Dev • 4-Round Relay Portal
              </span>
              <h1 className="font-heading text-2xl sm:text-3xl font-bold text-text-primary mt-3">
                Enter Your Squad Team Code
              </h1>
              <p className="text-sm text-text-secondary mt-1.5">
                Only 1 laptop per squad should log in. Your organizer must mark your squad as checked in at the venue before the 60-minute relay clock starts (2:30 – 3:30 PM).
              </p>
            </div>

            <div className="flex flex-wrap items-baseline gap-x-2 text-sm text-text-secondary">
              <span role="status">
                {statusUnavailable
                  ? "Could not check relay status. Retrying..."
                  : competition?.phase === "scheduled"
                    ? "Competition starts in"
                    : competition?.phase === "live"
                      ? "Competition is live."
                      : competition?.phase === "invalid"
                        ? "The organizer needs to correct the scheduled start time."
                        : competition
                          ? "Waiting for the organizer to start the relay."
                          : "Checking relay status..."}
              </span>
              {!statusUnavailable && competition?.phase === "scheduled" && (
                <span role="timer" className="font-semibold text-text-primary tabular-nums">
                  {formatRunDevCountdown(competition.remainingMs)}
                </span>
              )}
            </div>

            <form onSubmit={handleStart} className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                aria-label="Team Code"
                value={teamCodeInput}
                onChange={(e) => setTeamCodeInput(e.target.value.toUpperCase())}
                placeholder="Team Code (e.g. RUN-4A9B)"
                className="flex-1 px-4 py-2.5 rounded-lg border border-border-strong bg-surface-page text-text-primary text-sm font-mono uppercase tracking-wider"
              />
              <button
                type="submit"
                disabled={starting || statusUnavailable || competition?.phase !== "live"}
                className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg bg-[#1a73e8] hover:bg-[#1557b0] text-white text-sm font-medium transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {starting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Play className="w-4 h-4" />
                )}
                <span>Start / Resume Relay</span>
              </button>
            </form>
          </div>
        ) : session.finishedAt ? (
          /* Relay Completed Summary */
          <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900 bg-surface-card p-6 sm:p-8 shadow-xs text-center space-y-5">
            <div className="w-14 h-14 mx-auto rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
              <Trophy className="w-7 h-7" />
            </div>
            <div>
              <h2 className="font-heading text-2xl font-bold text-text-primary">
                Relay Completed — {session.teamName}
              </h2>
              <p className="text-sm text-text-secondary mt-1">
                Team Code: <span className="font-mono font-semibold">{session.teamCode}</span> •
                Your submissions have been recorded for organizer evaluation.
              </p>
              <p className="text-lg font-heading font-bold text-[#34A853] mt-2 tabular-nums">
                Official Time: {formatSeconds(finishedDurationSec)}
                {session.penaltySeconds > 0 ? ` (includes +${session.penaltySeconds}s penalty)` : ""}
              </p>
            </div>

            {liveQrDataUrl && (
              <div className="space-y-2">
                <div className="inline-block p-3 bg-white rounded-xl border border-border-subtle">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={liveQrDataUrl} alt="Deployed App QR" className="w-40 h-40" />
                </div>
                <p className="text-xs text-text-secondary">
                  Judge Verification QR —{" "}
                  <a
                    href={session.round3LiveUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#1a73e8] underline inline-flex items-center gap-1"
                  >
                    <span>Open Live App</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </p>
              </div>
            )}
          </div>
        ) : (
          /* Active 4-Round Relay */
          <div className="space-y-6">
            {/* Squad Info + Stepper */}
            <div className="rounded-2xl border border-border-subtle bg-surface-card p-5 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-mono text-text-tertiary">{session.teamCode}</span>
                  <h2 className="font-heading text-lg font-bold text-text-primary">
                    {session.teamName}
                  </h2>
                </div>
                {squad && (
                  <div className="flex flex-wrap gap-1.5">
                    {squad.members.map((m) => (
                      <span
                        key={m.email}
                        className="px-2.5 py-1 rounded-md text-xs bg-surface-subtle text-text-secondary border border-border-subtle"
                      >
                        {m.name}
                        {m.isLaptopBringer ? " (Laptop)" : ""}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {ROUND_META.map((r) => {
                  const Icon = r.icon;
                  const done = session.currentRound > r.num;
                  const active = session.currentRound === r.num;
                  return (
                    <div
                      key={r.num}
                      className={`p-3 rounded-xl border text-left transition-colors ${
                        done
                          ? "border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30"
                          : active
                          ? "border-[#4285F4] bg-blue-50/70 dark:bg-blue-950/30"
                          : "border-border-subtle bg-surface-subtle/50 opacity-60"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[11px] font-medium text-text-tertiary">
                          Round {r.num}
                        </span>
                        {done ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Icon className="w-3.5 h-3.5 text-text-secondary" />
                        )}
                      </div>
                      <p className="text-xs font-semibold text-text-primary">{r.title}</p>
                      <p className="text-[11px] text-text-secondary">{r.subtitle}</p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Active Round Panel */}
            <div className="rounded-2xl border border-border-subtle bg-surface-card p-6 sm:p-8 shadow-xs space-y-5">
              {session.currentRound === 1 && (
                <>
                  <div>
                    <h3 className="font-heading text-xl font-bold text-text-primary">
                      Round 1: Material Sketch (UI/UX Wireframe)
                    </h3>
                    <p className="text-sm text-text-secondary mt-1">
                      20 minutes — Design your 2-screen clickable wireframe in Figma or Excalidraw and paste the link below to unlock Round 2.
                    </p>
                  </div>
                  <input
                    type="url"
                    value={round1Url}
                    onChange={(e) => setRound1Url(e.target.value)}
                    placeholder="https://www.figma.com/file/... or https://excalidraw.com/..."
                    className="w-full px-4 py-2.5 rounded-lg border border-border-strong bg-surface-page text-text-primary text-sm"
                  />
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleSubmitRound(1)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1a73e8] hover:bg-[#1557b0] text-white text-sm font-medium transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>Verify Design &amp; Unlock Round 2</span>
                  </button>
                </>
              )}

              {session.currentRound === 2 && (
                <>
                  <div>
                    <h3 className="font-heading text-xl font-bold text-text-primary">
                      Round 2: Gemini Forge (Vibecoding)
                    </h3>
                    <p className="text-sm text-text-secondary mt-1">
                      20 minutes — Build the functional frontend + mock API prototype on this laptop from Round 1&apos;s wireframe.
                    </p>
                  </div>
                  <textarea
                    rows={3}
                    value={round2Notes}
                    onChange={(e) => setRound2Notes(e.target.value)}
                    placeholder="Briefly describe your implemented components / local build..."
                    className="w-full px-4 py-2.5 rounded-lg border border-border-strong bg-surface-page text-text-primary text-sm"
                  />
                  <label className="flex items-center gap-2 text-sm text-text-secondary cursor-pointer">
                    <input
                      type="checkbox"
                      checked={round2Confirmed}
                      onChange={(e) => setRound2Confirmed(e.target.checked)}
                      className="rounded border-border-strong"
                    />
                    <span>I confirm the prototype runs locally and matches the 4 wireframe specs.</span>
                  </label>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleSubmitRound(2)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1a73e8] hover:bg-[#1557b0] text-white text-sm font-medium transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>Confirm Prototype &amp; Unlock Round 3</span>
                  </button>
                </>
              )}

              {session.currentRound === 3 && (
                <>
                  <div>
                    <h3 className="font-heading text-xl font-bold text-text-primary">
                      Round 3: Cloud Run (Deploy &amp; Ship)
                    </h3>
                    <p className="text-sm text-text-secondary mt-1">
                      10 minutes — Deploy your prototype live (Vercel, Firebase Hosting, or Cloud Run). We automatically verify live HTTP reachability before unlocking the Final Quiz.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Globe className="w-4 h-4 text-text-tertiary flex-shrink-0" />
                    <input
                      type="url"
                      value={round3LiveUrl}
                      onChange={(e) => setRound3LiveUrl(e.target.value)}
                      placeholder="https://your-prototype.vercel.app"
                      className="w-full px-4 py-2.5 rounded-lg border border-border-strong bg-surface-page text-text-primary text-sm"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleSubmitRound(3)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1a73e8] hover:bg-[#1557b0] text-white text-sm font-medium transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {submitting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <QrCode className="w-4 h-4" />
                    )}
                    <span>Verify Live URL &amp; Unlock Final Quiz</span>
                  </button>
                </>
              )}

              {session.currentRound === 4 && (
                <div className="relative space-y-5">
                  <div>
                    <h3 className="font-heading text-xl font-bold text-text-primary">
                      Round 4: GCP Gauntlet (Final Tech Quiz)
                    </h3>
                    <p className="text-sm text-text-secondary mt-1">
                      10 minutes — Answer all 10 questions and submit to stop your official relay clock.
                    </p>
                  </div>

                  <div className="space-y-4">
                    {quizQuestions.map((q, idx) => (
                      <div
                        key={q.id}
                        className="p-4 rounded-xl border border-border-subtle bg-surface-page space-y-2.5"
                      >
                        <p className="text-xs font-medium text-text-tertiary">
                          Q{idx + 1} • {q.topic}
                        </p>
                        <p className="text-sm font-semibold text-text-primary">{q.question}</p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {q.options.map((opt, oIdx) => {
                            const selected = quizAnswers[q.id] === oIdx;
                            return (
                              <button
                                key={oIdx}
                                type="button"
                                onClick={() =>
                                  setQuizAnswers((prev) => ({ ...prev, [q.id]: oIdx }))
                                }
                                className={`p-2.5 rounded-lg border text-left text-xs transition-colors cursor-pointer ${
                                  selected
                                    ? "border-[#1a73e8] bg-blue-50 dark:bg-blue-950/40 text-[#1a73e8] dark:text-[#8ab4f8] font-medium"
                                    : "border-border-subtle bg-surface-card text-text-secondary hover:border-border-strong"
                                }`}
                              >
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleSubmitRound(4)}
                    className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[#34A853] hover:bg-[#2d9249] text-white text-sm font-medium transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>Submit Final Quiz &amp; Stop Clock</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
