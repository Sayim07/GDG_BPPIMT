"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Gavel,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Users,
} from "lucide-react";
import { AdminEvent } from "@/lib/admin-types";
import { RunDevSession, RunDevSquad } from "@/lib/rundev-types";
import { CustomSelect } from "@/components/ui/custom-select";

interface EnrichedSession extends RunDevSession {
  totalSeconds: number;
  roundMinutes?: number[];
  roundRemainingSeconds?: number;
}

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

export function RunDevAdminPanel({ events }: { events: AdminEvent[] }) {
  const runDevEvents = events.filter((e) => e.isRunDev);
  const selectableEvents = runDevEvents.length > 0 ? runDevEvents : events;

  const [selectedEventId, setSelectedEventId] = useState<string>(
    selectableEvents[0]?.id || ""
  );
  const [laptopFieldId, setLaptopFieldId] = useState("laptop_bringer");
  const [squads, setSquads] = useState<RunDevSquad[]>([]);
  const [sessions, setSessions] = useState<EnrichedSession[]>([]);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const fetchAll = useCallback(async () => {
    if (!selectedEventId) return;
    setLoading(true);
    try {
      const [sqRes, jRes] = await Promise.all([
        fetch(`/api/admin/rundev/squads?eventId=${encodeURIComponent(selectedEventId)}`),
        fetch(`/api/admin/rundev/judge?eventId=${encodeURIComponent(selectedEventId)}`),
      ]);
      const sqData = await sqRes.json();
      const jData = await jRes.json();
      if (sqData?.success && Array.isArray(sqData.squads)) setSquads(sqData.squads);
      if (jData?.success && Array.isArray(jData.sessions)) setSessions(jData.sessions);
    } catch {
      // ignore transient error
    } finally {
      setLoading(false);
    }
  }, [selectedEventId]);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  const handleGenerateSquads = async () => {
    if (!selectedEventId) return;
    setGenerating(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/admin/rundev/squads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId: selectedEventId, laptopFieldId }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setStatusMsg(data.message || "Failed to generate squads.");
      } else {
        setSquads(data.squads || []);
        setStatusMsg(
          data.stats.addedSquads === 0
            ? "All registered participants already have squads. Existing Team IDs are unchanged."
            : `Added ${data.stats.addedSquads} new squad(s). ${data.stats.totalSquads} squads now have ${data.stats.totalParticipants} participants (${data.stats.laptopBringers} Laptop Bringers).`
        );
      }
    } catch {
      setStatusMsg("Network error generating squads.");
    } finally {
      setGenerating(false);
    }
  };

  const handleToggleAttended = async (teamCode: string, nextAttended: boolean) => {
    try {
      const res = await fetch("/api/admin/rundev/squads", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId: selectedEventId,
          teamCode,
          attended: nextAttended,
        }),
      });
      const data = await res.json();
      if (data?.success && data.squad) {
        setSquads((prev) =>
          prev.map((s) => (s.teamCode === teamCode ? data.squad : s))
        );
      }
    } catch {
      // ignore
    }
  };

  const handleJudgeAction = async (
    action: "addPenalty" | "verifyTeam",
    teamCode: string
  ) => {
    try {
      const res = await fetch("/api/admin/rundev/judge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          eventId: selectedEventId,
          teamCode,
          seconds: 60,
        }),
      });
      const data = await res.json();
      if (data?.success) {
        void fetchAll();
      }
    } catch {
      // ignore
    }
  };

  const handleExportCsv = () => {
    if (squads.length === 0) return;
    const rows = [["Team Code", "Team Name", "Checked In", "Member Name", "Email", "Laptop Bringer"]];
    for (const sq of squads) {
      for (const m of sq.members) {
        rows.push([
          sq.teamCode,
          sq.teamName,
          sq.attended ? "YES" : "NO",
          m.name,
          m.email,
          m.isLaptopBringer ? "YES" : "NO",
        ]);
      }
    }
    const csv = rows
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `rundev-squads-${selectedEventId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Controls Card */}
      <div className="rounded-xl border-[1.5px] border-zinc-800/20 dark:border-zinc-700 bg-[#FFFEFA] dark:bg-[#18191d] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-heading text-base sm:text-lg font-semibold text-zinc-900 dark:text-zinc-50">
              GDG Run Dev — Squads &amp; Live Judge
            </h2>
            <p className="text-xs text-zinc-500">
              Generate randomized 4-member squads (1 Laptop Bringer + 3 teammates), mark venue check-in, and judge live relay rounds.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void fetchAll()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-800/20 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-medium cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
              Target Event
            </label>
            <CustomSelect
              variant="retro"
              label="Target Event"
              value={selectedEventId}
              onChange={(nextVal) => setSelectedEventId(nextVal)}
              className="min-h-[38px] px-3 py-2 text-xs"
              options={selectableEvents.map((ev) => ({
                value: ev.id,
                label: ev.title,
              }))}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
              Laptop Question (RSVP Form)
            </label>
            {(() => {
              const selectedEv = events.find((e) => e.id === selectedEventId);
              const fields = selectedEv?.rsvpFields || [];
              if (fields.length > 0) {
                return (
                  <CustomSelect
                    variant="retro"
                    label="Laptop Question (RSVP Form)"
                    value={laptopFieldId}
                    onChange={(nextVal) => setLaptopFieldId(nextVal)}
                    className="min-h-[38px] px-3 py-2 text-xs"
                    options={fields.map((f) => ({
                      value: f.id,
                      label: `${f.label} (${f.id})`,
                    }))}
                  />
                );
              }
              return (
                <input
                  type="text"
                  value={laptopFieldId}
                  onChange={(e) => setLaptopFieldId(e.target.value)}
                  placeholder="laptop_bringer"
                  className="w-full px-3 py-2 rounded-lg border border-zinc-800/20 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-mono"
                />
              );
            })()}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleGenerateSquads}
              disabled={generating || !selectedEventId}
              title="Only unassigned registrations are grouped. Existing squads keep their Team IDs."
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#2b6cb0] hover:bg-[#1e5799] text-white text-xs font-medium cursor-pointer disabled:opacity-60"
            >
              {generating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Users className="w-3.5 h-3.5" />
              )}
              <span>Generate Squads</span>
            </button>
            {squads.length > 0 && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-zinc-800/20 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-medium cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>CSV</span>
              </button>
            )}
          </div>
        </div>

        {statusMsg && (
          <p className="text-xs font-medium text-[#1a73e8] dark:text-[#8ab4f8]">{statusMsg}</p>
        )}
      </div>

      {/* Live Judge Leaderboard */}
      <div className="rounded-xl border-[1.5px] border-zinc-800/20 dark:border-zinc-700 bg-[#FFFEFA] dark:bg-[#18191d] p-4 sm:p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Gavel className="w-4 h-4 text-[#EA4335]" />
          <h3 className="font-heading text-sm sm:text-base font-semibold text-zinc-900 dark:text-zinc-50">
            Live Relay Leaderboard ({sessions.length} active/finished)
          </h3>
        </div>

        {sessions.length === 0 ? (
          <p className="text-xs text-zinc-500">
            No teams have started their relay session yet.
          </p>
        ) : (
          <div className="space-y-2.5">
            {sessions.map((s, idx) => (
              <div
                key={s.teamCode}
                className="p-3 rounded-lg border border-zinc-800/15 dark:border-zinc-700 bg-[#F9F8F4] dark:bg-zinc-900/60 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-zinc-900 dark:text-zinc-100">
                      #{idx + 1} · {s.teamCode}
                    </span>
                    <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      {s.teamName}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/40 text-[#1a73e8] dark:text-[#8ab4f8] text-[11px] font-mono">
                      Round {s.currentRound}/4
                    </span>
                    <span className="px-2 py-0.5 rounded bg-zinc-200/70 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 text-[11px] font-mono tabular-nums">
                      Official {formatDuration(s.totalSeconds)}
                      {s.penaltySeconds > 0 ? ` (+${s.penaltySeconds}s)` : ""}
                    </span>
                    {!s.finishedAt && (
                      <span className="px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-[11px] font-mono tabular-nums">
                        R{s.currentRound} left {formatDuration(s.roundRemainingSeconds ?? 0)}
                      </span>
                    )}
                    {s.roundMinutes && (
                      <span className="text-[11px] font-mono text-zinc-500">
                        rounds {s.roundMinutes.join("-")} min
                      </span>
                    )}
                    {s.round4Score !== undefined && (
                      <span className="text-[11px] font-mono text-zinc-600 dark:text-zinc-400">
                        Quiz: {s.round4Score}/10
                      </span>
                    )}
                    {s.verifiedBy && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-medium">
                        <ShieldCheck className="w-3 h-3" />
                        Verified by {s.verifiedBy}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-500">
                    {s.round1Url && (
                      <a
                        href={s.round1Url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[#1a73e8] hover:underline"
                      >
                        <span>R1 Design</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    {s.round2Notes && (
                      <span className="text-zinc-600 dark:text-zinc-400">
                        R2 Notes: {s.round2Notes}
                      </span>
                    )}
                    {s.round3LiveUrl && (
                      <a
                        href={s.round3LiveUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[#34A853] hover:underline"
                      >
                        <span>R3 Live URL</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleJudgeAction("addPenalty", s.teamCode)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-xs font-medium cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>+60s Penalty</span>
                  </button>
                  {!s.verifiedBy && (
                    <button
                      type="button"
                      onClick={() => void handleJudgeAction("verifyTeam", s.teamCode)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#34A853] hover:bg-[#2d9249] text-white text-xs font-medium cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Verify Finish</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Squad Roster & Venue Check-In */}
      <div className="rounded-xl border-[1.5px] border-zinc-800/20 dark:border-zinc-700 bg-[#FFFEFA] dark:bg-[#18191d] p-4 sm:p-5 space-y-3">
        <h3 className="font-heading text-sm sm:text-base font-semibold text-zinc-900 dark:text-zinc-50">
          Allotted Squads &amp; Venue Check-In ({squads.length})
        </h3>

        {squads.length === 0 ? (
          <p className="text-xs text-zinc-500">
            No squads generated for this event yet.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {squads.map((sq) => (
              <div
                key={sq.teamCode}
                className="p-3.5 rounded-lg border border-zinc-800/15 dark:border-zinc-700 bg-[#F9F8F4] dark:bg-zinc-900/60 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs font-bold text-[#1a73e8] dark:text-[#8ab4f8]">
                      {sq.teamCode}
                    </span>
                    <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 ml-2">
                      {sq.teamName}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleToggleAttended(sq.teamCode, !sq.attended)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium border cursor-pointer ${
                      sq.attended
                        ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-300"
                        : "bg-white dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border-zinc-300 dark:border-zinc-700"
                    }`}
                  >
                    {sq.attended ? "Checked In" : "Mark Present"}
                  </button>
                </div>

                <ul className="space-y-1 text-xs text-zinc-700 dark:text-zinc-300">
                  {sq.members.map((m) => (
                    <li key={m.email} className="flex items-center justify-between gap-2">
                      <span className="truncate">
                        {m.name} ({m.email})
                      </span>
                      {m.isLaptopBringer && (
                        <span className="px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/40 text-[#1a73e8] dark:text-[#8ab4f8] text-[10px] font-medium flex-shrink-0">
                          Laptop
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
