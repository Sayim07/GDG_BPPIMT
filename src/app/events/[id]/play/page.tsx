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
import { RelayRoundType } from "@/lib/admin-types";
import { GridBackground } from "@/components/ui/grid-background";
import { generateQrMatrix, qrMatrixToSvg } from "@/lib/qr-code";
import {
  RunDevQuizQuestionPublic,
  RunDevSession,
  RunDevSquad,
} from "@/lib/rundev-types";

interface PublicRelayRound {
  id: string;
  title: string;
  type: RelayRoundType;
  brief: string;
  hint?: string;
  passScore?: number;
  lockSeconds?: number;
  publicQuestions?: RunDevQuizQuestionPublic[];
}

interface PublicRelayConfig {
  durationMinutes: number;
  rounds: PublicRelayRound[];
}

const ROUND_ICONS: Record<RelayRoundType, React.ComponentType<{ className?: string }>> = {
  design_url: Figma,
  notes_confirm: Code2,
  live_url: Rocket,
  quiz: HelpCircle,
};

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
  const [relayConfig, setRelayConfig] = useState<PublicRelayConfig | null>(null);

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
        body: JSON.stringify({ action: "start", eventId, teamCode: code }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMsg(data.message || "Unable to start relay session.");
        return;
      }
      setSquad(data.squad);
      setSession(data.session);
      setExpiresAt(data.expiresAt);
      if (data.relayConfig) {
        setRelayConfig(data.relayConfig);
      }
    } catch {
      setErrorMsg("Network error starting relay session.");
    } finally {
      setStarting(false);
    }
  };

  const handleSubmitRound = async (roundNum: number, roundType: RelayRoundType) => {
    if (!session) return;
    setErrorMsg(null);
    setSubmitting(true);

    try {
      const payload: Record<string, unknown> = {
        action: "submitRound",
        eventId,
        teamCode: session.teamCode,
        round: roundNum,
      };
      if (roundType === "design_url") payload.url = round1Url;
      if (roundType === "notes_confirm") {
        payload.notes = round2Notes;
        payload.confirmed = round2Confirmed;
      }
      if (roundType === "live_url") payload.url = round3LiveUrl;
      if (roundType === "quiz") payload.answers = quizAnswers;

      const res = await fetch("/api/rundev/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (data.session) {
        setSession(data.session);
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
        <div className="flex items-center justify-between gap-4">
          <Link
            href={`/events/${eventId}`}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-text-secondary hover:text-text-primary transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Event</span>
          </Link>

          {session && !session.finishedAt && (
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-surface-card border border-border-subtle text-sm font-heading font-semibold tabular-nums text-text-primary shadow-xs">
              <Clock className="w-4 h-4 text-[#4285F4]" />
              <span>{formatSeconds(remainingSeconds)}</span>
            </div>
          )}
        </div>

        {/* Header */}
        <div className="rounded-2xl border border-border-subtle bg-surface-card p-6 sm:p-8 shadow-xs">
          <p className="text-xs font-medium uppercase tracking-wider text-text-tertiary">
            GDG on Campus BPPIMT • Single-Laptop Relay
          </p>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-text-primary tracking-tight mt-1">
            GDG Run Dev — Contest Portal
          </h1>
          <p className="text-sm text-text-secondary mt-1.5">
            Complete all 4 rounds sequentially on your squad&apos;s designated laptop within the 40-minute cap.
          </p>
        </div>

        {errorMsg && (
          <div className="p-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 text-sm flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 mt-0.5 flex-shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Team Code Login */}
        {!session ? (
          <form
            onSubmit={handleStart}
            className="rounded-2xl border border-border-subtle bg-surface-card p-6 sm:p-8 shadow-xs space-y-4"
          >
            <div>
              <label className="block text-sm font-medium text-text-primary mb-1.5">
                Squad Team Code
              </label>
              <input
                type="text"
                value={teamCodeInput}
                onChange={(e) => setTeamCodeInput(e.target.value.toUpperCase())}
                placeholder="e.g. RUN-A1B2"
                className="w-full sm:max-w-xs px-4 py-2.5 rounded-lg border border-border-strong bg-surface-page text-text-primary font-mono text-sm uppercase focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
              <p className="text-xs text-text-tertiary mt-1.5">
                Your squad must be checked in at the venue desk before starting the clock.
              </p>
            </div>
            <button
              type="submit"
              disabled={starting}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1a73e8] hover:bg-[#1557b0] text-white text-sm font-medium transition-colors cursor-pointer disabled:opacity-60"
            >
              {starting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
              <span>Start / Resume Relay</span>
            </button>
          </form>
        ) : session.finishedAt ? (
          /* Completed Summary */
          <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800/60 bg-surface-card p-6 sm:p-8 shadow-xs space-y-6 text-center">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 text-xs font-medium">
              <Trophy className="w-4 h-4" />
              <span>Relay Completed</span>
            </div>

            <div>
              <h2 className="font-heading text-2xl sm:text-3xl font-bold text-text-primary">
                {session.teamName} ({session.teamCode})
              </h2>
              <p className="text-sm text-text-secondary mt-1">
                Official Time:{" "}
                <span className="font-semibold text-text-primary tabular-nums">
                  {formatSeconds(finishedDurationSec)}
                </span>{" "}
                • Quiz Score: {session.round4Score}/10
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
                {(relayConfig?.rounds || []).map((r, idx) => {
                  const roundNum = idx + 1;
                  const Icon = ROUND_ICONS[r.type] || HelpCircle;
                  const done = session.currentRound > roundNum;
                  const active = session.currentRound === roundNum;
                  return (
                    <div
                      key={r.id}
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
                          Round {roundNum}
                        </span>
                        {done ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Icon className="w-3.5 h-3.5 text-text-secondary" />
                        )}
                      </div>
                      <p className="text-xs font-semibold text-text-primary">{r.title}</p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Active Round Panel */}
            {(() => {
              const activeRound = relayConfig?.rounds?.[session.currentRound - 1];
              if (!activeRound) {
                return (
                  <div className="rounded-2xl border border-border-subtle bg-surface-card p-6 text-sm text-text-secondary">
                    No rounds configured for this event yet.
                  </div>
                );
              }
              const isLast =
                session.currentRound >= (relayConfig?.rounds?.length || 1);
              const nextLabel = isLast
                ? "Submit & Finish Relay"
                : `Submit & Unlock Round ${session.currentRound + 1}`;
              const questions = activeRound.publicQuestions || [];

              return (
                <div className="rounded-2xl border border-border-subtle bg-surface-card p-6 sm:p-8 shadow-xs space-y-5">
                  <div>
                    <h3 className="font-heading text-xl font-bold text-text-primary">
                      Round {session.currentRound}: {activeRound.title}
                    </h3>
                    {activeRound.brief && (
                      <p className="text-sm text-text-secondary mt-1 whitespace-pre-line">
                        {activeRound.brief}
                      </p>
                    )}
                    {activeRound.hint && (
                      <p className="text-xs text-text-tertiary mt-1.5">
                        Hint: {activeRound.hint}
                      </p>
                    )}
                  </div>

                  {activeRound.type === "design_url" && (
                    <>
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
                        onClick={() => handleSubmitRound(session.currentRound, "design_url")}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1a73e8] hover:bg-[#1557b0] text-white text-sm font-medium transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                        <span>{nextLabel}</span>
                      </button>
                    </>
                  )}

                  {activeRound.type === "notes_confirm" && (
                    <>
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
                        <span>I confirm the prototype is ready on this laptop.</span>
                      </label>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleSubmitRound(session.currentRound, "notes_confirm")}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1a73e8] hover:bg-[#1557b0] text-white text-sm font-medium transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                        <span>{nextLabel}</span>
                      </button>
                    </>
                  )}

                  {activeRound.type === "live_url" && (
                    <>
                      <div className="flex items-center gap-2">
                        <Globe className="w-4 h-4 text-text-tertiary shrink-0" />
                        <input
                          type="url"
                          value={round3LiveUrl}
                          onChange={(e) => setRound3LiveUrl(e.target.value)}
                          placeholder="https://your-app.vercel.app"
                          className="w-full px-4 py-2.5 rounded-lg border border-border-strong bg-surface-page text-text-primary text-sm"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleSubmitRound(session.currentRound, "live_url")}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1a73e8] hover:bg-[#1557b0] text-white text-sm font-medium transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {submitting ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <QrCode className="w-4 h-4" />
                        )}
                        <span>{nextLabel}</span>
                      </button>
                    </>
                  )}

                  {activeRound.type === "quiz" && (
                    <div className="relative space-y-5">
                      {lockRemainingSec > 0 && (
                        <div className="p-5 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 flex items-center gap-3">
                          <Lock className="w-5 h-5 shrink-0" />
                          <div>
                            <p className="text-sm font-semibold">
                              Quiz locked — retry in {lockRemainingSec}s
                            </p>
                            <p className="text-xs opacity-80">
                              Review your answers while the cooldown timer clears.
                            </p>
                          </div>
                        </div>
                      )}

                      <div className="space-y-4">
                        {questions.map((q, idx) => (
                          <div
                            key={q.id}
                            className="p-4 rounded-xl border border-border-subtle bg-surface-page space-y-2.5"
                          >
                            {q.topic && (
                              <p className="text-xs font-medium text-text-tertiary">
                                Q{idx + 1} • {q.topic}
                              </p>
                            )}
                            <p className="text-sm font-semibold text-text-primary">
                              {!q.topic ? `Q${idx + 1}. ` : ""}
                              {q.question}
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {q.options.map((opt, oIdx) => {
                                const selected = quizAnswers[q.id] === oIdx;
                                return (
                                  <button
                                    key={oIdx}
                                    type="button"
                                    disabled={lockRemainingSec > 0}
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
                        disabled={submitting || lockRemainingSec > 0}
                        onClick={() => handleSubmitRound(session.currentRound, "quiz")}
                        className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[#34A853] hover:bg-[#2d9249] text-white text-sm font-medium transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                        <span>{nextLabel}</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        )}
      </div>
    </div>
  );
}
