"use client";

import React from "react";
import { Clock } from "lucide-react";

interface PaperFoldCountdownProps {
  remainingMs: number;
  title?: string;
  subtitle?: string;
  badgeText?: string;
  accentColor?: "blue" | "amber" | "green";
}

function FoldDigitCard({
  value,
  label,
}: {
  value: string;
  label: string;
}) {
  return (
    <div className="flex flex-col items-center gap-1.5 sm:gap-2">
      <div className="relative w-full aspect-[4/4.2] max-w-[92px] sm:max-w-[108px] rounded-xl sm:rounded-2xl border-2 border-black dark:border-white/80 bg-white dark:bg-zinc-950 shadow-[3px_3px_0px_0px_#000] dark:shadow-[3px_3px_0px_0px_rgba(255,255,255,0.7)] overflow-hidden flex items-center justify-center select-none">
        {/* Top paper half tint */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-1/2 bg-[#F7F4EA] dark:bg-zinc-900/90 border-b border-black/15 dark:border-white/15"
        />
        {/* Bottom paper half */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-1/2 bg-white dark:bg-zinc-950"
        />
        {/* Center paper fold notches on left & right */}
        <div
          aria-hidden="true"
          className="absolute left-0 top-1/2 -translate-y-1/2 w-1.5 h-2.5 rounded-r-full bg-black/80 dark:bg-white/70 z-10"
        />
        <div
          aria-hidden="true"
          className="absolute right-0 top-1/2 -translate-y-1/2 w-1.5 h-2.5 rounded-l-full bg-black/80 dark:bg-white/70 z-10"
        />
        {/* Number */}
        <span
          key={value}
          className="relative z-10 font-mono text-2xl xs:text-3xl sm:text-4xl md:text-5xl font-black tracking-tight text-black dark:text-white tabular-nums animate-in fade-in duration-150"
        >
          {value}
        </span>
      </div>
      <span className="text-[10px] sm:text-xs font-mono font-black uppercase tracking-widest text-zinc-600 dark:text-zinc-400">
        {label}
      </span>
    </div>
  );
}

export function PaperFoldCountdown({
  remainingMs,
  title = "Event Starts In",
  subtitle,
  badgeText = "LIVE COUNTDOWN",
  accentColor = "blue",
}: PaperFoldCountdownProps) {
  const totalSeconds = Math.ceil(Math.max(0, remainingMs) / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, "0");

  const badgeBg =
    accentColor === "amber"
      ? "bg-[#FFE600] text-black"
      : accentColor === "green"
      ? "bg-[#34A853] text-white"
      : "bg-[#4285F4] text-white";

  return (
    <section className="rounded-2xl sm:rounded-3xl border-2 border-black dark:border-white/80 bg-[#FFFDF7] dark:bg-zinc-900 shadow-[5px_5px_0px_0px_#000] dark:shadow-[5px_5px_0px_0px_rgba(255,255,255,0.75)] p-5 sm:p-7 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[10px] sm:text-xs font-mono font-black uppercase border-[1.5px] border-black shadow-[1.5px_1.5px_0px_0px_#000] ${badgeBg}`}
          >
            <Clock className="w-3 h-3" />
            <span>{badgeText}</span>
          </span>
          <h2 className="font-heading text-lg sm:text-2xl font-black text-black dark:text-white uppercase tracking-tight">
            {title}
          </h2>
        </div>

        {subtitle && (
          <p className="text-xs sm:text-sm font-mono font-semibold text-zinc-700 dark:text-zinc-300 bg-white dark:bg-zinc-800 px-3 py-1.5 rounded-lg border-[1.5px] border-black/80 dark:border-zinc-700 shadow-[2px_2px_0px_0px_#000] dark:shadow-none">
            {subtitle}
          </p>
        )}
      </div>

      <div className="grid grid-cols-4 gap-2.5 sm:gap-5 max-w-xl mx-auto">
        <FoldDigitCard value={pad(days)} label="Days" />
        <FoldDigitCard value={pad(hours)} label="Hours" />
        <FoldDigitCard value={pad(minutes)} label="Mins" />
        <FoldDigitCard value={pad(seconds)} label="Secs" />
      </div>
    </section>
  );
}
