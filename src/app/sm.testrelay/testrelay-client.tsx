"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  RotateCcw,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { RelayPortal } from "@/components/sections/relay-portal";
import { RunDevSession, RunDevSquad } from "@/lib/rundev-types";
import { SM_TESTRELAY_EVENT_ID, SM_TESTRELAY_TEAM_CODE } from "@/lib/rundev-testrelay";

interface EnrichedTestSession extends RunDevSession {
  totalSeconds: number;
  roundMinutes?: number[];
  roundRemainingSeconds?: number;
}

const CARD = "rounded-2xl border border-border-subtle bg-surface-card";
const FIELD =
  "w-full h-11 px-3.5 rounded-[10px] border border-border-strong bg-surface-page text-sm text-text-primary placeholder:text-text-tertiary focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1a73e8] focus-visible:ring-offset-2 focus-visible:ring-offset-surface-card";
const PRIMARY =
  "inline-flex items-center justify-center gap-2 h-11 px-5 rounded-[10px] bg-[#1a73e8] text-white text-sm font-medium transition-colors hover:bg-[#1557b0] disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1a73e8] focus-visible:ring-offset-2 focus-visible:ring-offset-surface-card";

function formatClock(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

function Leaderboard({ refreshKey }: { refreshKey: number }) {
  const [sessions, setSessions] = useState<EnrichedTestSession[]>([]);
  const [squads, setSquads] = useState<RunDevSquad[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/sm/testrelay/leaderboard", { cache: "no-store" });
      const data = await res.json();
      if (data?.success) {
        setSessions(Array.isArray(data.sessions) ? data.sessions : []);
        setSquads(Array.isArray(data.squads) ? data.squads : []);
      }
    } catch {
      // transient
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 8000);
    return () => clearInterval(timer);
  }, [load, refreshKey]);

  return (
    <div className={`${CARD} p-5`}>
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-medium text-text-primary">Database check</h2>
          <p className="mt-0.5 text-xs text-text-tertiary">
            Written to the same collections the student portal uses
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-border-subtle bg-surface-page text-[11px] font-medium text-text-secondary transition-colors hover:text-text-primary disabled:opacity-50"
        >
          <RotateCcw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {sessions.length === 0 ? (
        <p className="mt-4 text-xs text-text-tertiary">No session recorded yet.</p>
      ) : (
        <div className="mt-4 divide-y divide-border-subtle rounded-xl border border-border-subtle overflow-hidden">
          {sessions.map((s, idx) => (
            <div key={s.teamCode} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-3">
              <span className="font-mono text-xs text-text-tertiary tabular-nums">
                {String(idx + 1).padStart(2, "0")}
              </span>
              <span className="font-mono text-xs font-medium text-text-primary">{s.teamCode}</span>
              <span className="text-xs text-text-secondary">{s.teamName}</span>
              <span className="ml-auto flex items-center gap-3 text-[11px] tabular-nums">
                <span className="text-text-tertiary">
                  R{s.currentRound}/4 {s.roundMinutes ? `(${s.roundMinutes.join("+")})` : ""}
                </span>
                <span className="font-mono text-text-secondary">
                  {formatClock(s.totalSeconds)}
                </span>
                <span
                  className={
                    s.finishedAt ? "text-[#137333] dark:text-[#81c995]" : "text-text-tertiary"
                  }
                >
                  {s.finishedAt ? "Finished" : "Running"}
                </span>
              </span>
            </div>
          ))}
        </div>
      )}

      {squads.length > 0 && (
        <p className="mt-3 text-[11px] text-text-tertiary">
          Squads in event <span className="font-mono">{SM_TESTRELAY_EVENT_ID}</span>:{" "}
          <span className="font-mono">{squads.map((sq) => sq.teamCode).join(", ")}</span>
        </p>
      )}
    </div>
  );
}

export function SmTestRelayClient() {
  const [checking, setChecking] = useState(true);
  const [authed, setAuthed] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/sm/testrelay/auth", { cache: "no-store" });
        const data = await res.json();
        if (!cancelled) setAuthed(Boolean(data?.authenticated));
      } catch {
        if (!cancelled) setAuthed(false);
      } finally {
        if (!cancelled) setChecking(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoggingIn(true);
    try {
      const res = await fetch("/api/sm/testrelay/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setLoginError(data.message || "Invalid credentials.");
        setPassword("");
        return;
      }
      setAuthed(true);
      setPassword("");
    } catch {
      setLoginError("Unable to reach the authentication server.");
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    try {
      await fetch("/api/sm/testrelay/auth", { method: "DELETE" });
    } catch {
      // ignore
    }
    setAuthed(false);
  };

  if (checking) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center gap-2 text-sm text-text-tertiary">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span className="font-mono text-xs">Checking session</span>
      </div>
    );
  }

  if (!authed) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center px-4 py-10">
        <div className={`${CARD} w-full max-w-md p-6 sm:p-8`}>
          <p className="text-xs font-mono text-text-tertiary">GDG BPPIMT</p>
          <h1 className="mt-2 font-heading text-xl font-medium tracking-tight text-text-primary">
            Relay test console
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-text-secondary">
            Sign in to rehearse the four-round relay before the event.
          </p>

          {loginError && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2.5 rounded-xl border border-border-subtle bg-surface-subtle p-3 text-sm text-text-primary"
            >
              <XCircle className="w-4 h-4 mt-0.5 flex-shrink-0 text-[#c5221f]" />
              <span>{loginError}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="mt-5 space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="sm-name" className="block text-xs font-medium text-text-secondary">
                Name
              </label>
              <input
                id="sm-name"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                autoComplete="username"
                className={FIELD}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="sm-pass" className="block text-xs font-medium text-text-secondary">
                Password
              </label>
              <div className="relative">
                <input
                  id="sm-pass"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="current-password"
                  className={`${FIELD} pr-11`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-text-tertiary transition-colors hover:text-text-primary"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button type="submit" disabled={loggingIn} className={`${PRIMARY} w-full`}>
              {loggingIn ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <KeyRound className="w-4 h-4" />
              )}
              <span>{loggingIn ? "Verifying" : "Sign in"}</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-2 h-8 px-2.5 rounded-lg border border-border-subtle bg-surface-subtle text-[11px] font-mono text-text-secondary">
          <ShieldAlert className="w-3.5 h-3.5" />
          Test console
          <span className="text-text-primary">{SM_TESTRELAY_TEAM_CODE}</span>
        </div>
        <button
          type="button"
          onClick={() => void handleLogout()}
          className="h-8 px-2.5 rounded-lg border border-border-subtle bg-surface-page text-xs font-medium text-text-secondary transition-colors hover:text-text-primary"
        >
          Lock console
        </button>
      </div>

      <RelayPortal
        eventId={SM_TESTRELAY_EVENT_ID}
        mode="test"
        lockedTeamCode={SM_TESTRELAY_TEAM_CODE}
        onSessionChange={() => setRefreshKey((k) => k + 1)}
      />

      <Leaderboard refreshKey={refreshKey} />
    </div>
  );
}
