"use client";

import React, { useMemo, useState, useRef, useCallback, useEffect } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  MapPin,
  Sparkles,
  Calendar,
  Clock,
  Award,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  History,
} from "lucide-react";
import { FoldText } from "@/components/ui/fold-text";
import { AdminEvent } from "@/lib/admin-types";
import {
  getEventRegistrationState,
  getEventStartCountdown,
  isRunDevTicketPhase,
} from "@/lib/rundev-competition";
import { useEventRefresh } from "@/lib/use-event-refresh";

type Tab = "upcoming" | "past";

export const BANNER_THEMES = [
  { bg: "bg-[#8ab4f8]", accent: "#4285F4" },
  { bg: "bg-[#81c995]", accent: "#34A853" },
  { bg: "bg-[#f28b82]", accent: "#EA4335" },
  { bg: "bg-[#fdd663]", accent: "#FBBC05" },
];

/* Rich Custom Banner matching GDG Event Aesthetics */
export function EventCardBanner({
  event,
  idx = 0,
  isFeatured = false,
  className = "",
  size = "sm",
}: {
  event: Partial<AdminEvent>;
  idx?: number;
  isFeatured?: boolean;
  className?: string;
  size?: "sm" | "lg";
}) {
  const theme = BANNER_THEMES[idx % BANNER_THEMES.length];
  const style = isFeatured ? "featured" : event.bannerStyle || "techsprint";
  const isLarge = size === "lg";

  if (event.thumbnailUrl) {
    return (
      <div
        className={`${theme.bg} ${
          isLarge ? "p-3 sm:p-5 md:p-6" : "p-2.5 sm:p-3"
        } border-b border-black/80 ${className}`}
      >
        <div
          className={`relative ${
            isLarge ? "h-40 sm:h-52 md:h-60" : "h-28 sm:h-32"
          } w-full rounded-xl sm:rounded-2xl border border-black/80 bg-zinc-900 overflow-hidden shadow-xs`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={event.thumbnailUrl}
            alt={event.title || "GDG Event Thumbnail"}
            className="w-full h-full"
            style={{
              objectFit: event.thumbnailFit === "contain" ? "contain" : "cover",
              objectPosition: event.thumbnailPosition || "50% 50%",
            }}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      className={`${theme.bg} ${
        isLarge ? "p-3 sm:p-5 md:p-6" : "p-2.5 sm:p-3"
      } border-b border-black/80 ${className}`}
    >
      {style === "techsprint" ? (
        <div
          className={`relative ${
            isLarge ? "h-40 sm:h-52 md:h-60" : "h-28 sm:h-32"
          } w-full rounded-xl sm:rounded-2xl border border-black/80 bg-[#18191c] overflow-hidden flex flex-col items-center justify-between ${
            isLarge ? "p-4 sm:p-6" : "p-2.5 sm:p-3"
          } shadow-xs`}
        >
          <div
            className={`relative z-10 flex items-center justify-center gap-1.5 ${
              isLarge ? "mt-1 sm:mt-2 scale-125" : "mt-0.5"
            }`}
          >
            <span className="inline-block w-5 h-2 rounded-full bg-[#EA4335] -rotate-35 translate-x-1" />
            <span className="inline-block w-5 h-2 rounded-full bg-[#34A853] rotate-35 -translate-x-1" />
          </div>
          <div
            className={`relative z-10 flex items-center justify-center gap-1.5 ${
              isLarge ? "-mt-0.5 scale-125" : "-mt-1"
            }`}
          >
            <span className="inline-block w-5 h-2 rounded-full bg-[#4285F4] rotate-35 translate-x-1" />
            <span className="inline-block w-5 h-2 rounded-full bg-[#FBBC05] -rotate-35 -translate-x-1" />
          </div>

          <p
            className={`relative z-10 ${
              isLarge ? "text-xs sm:text-sm md:text-base" : "text-[10.5px]"
            } font-bold text-white/95 tracking-tight text-center line-clamp-1 px-1`}
          >
            {event.tag || "GDG On Campus BPPIMT"}
          </p>

          <svg
            aria-hidden="true"
            viewBox="0 0 200 70"
            className={`${
              isLarge ? "w-44 sm:w-60 h-14 sm:h-20 -mb-3 sm:-mb-4" : "w-32 h-11 -mb-2.5"
            } text-[#4285F4] opacity-90`}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            <ellipse cx="100" cy="65" rx="85" ry="52" />
            <ellipse cx="100" cy="65" rx="52" ry="52" />
            <ellipse cx="100" cy="65" rx="20" ry="52" />
            <path d="M22 45 Q100 32 178 45" />
          </svg>
        </div>
      ) : style === "techfest" ? (
        <div
          className={`relative ${
            isLarge ? "h-40 sm:h-52 md:h-60" : "h-28 sm:h-32"
          } w-full rounded-xl sm:rounded-2xl border border-black/80 bg-[#18191c] overflow-hidden flex flex-col justify-between ${
            isLarge ? "p-4 sm:p-6" : "p-2.5 sm:p-3"
          } shadow-xs text-white`}
        >
          <div
            className={`flex items-center justify-between ${
              isLarge ? "text-[10px] sm:text-xs" : "text-[8.5px]"
            } font-mono font-bold uppercase tracking-wider text-zinc-400`}
          >
            <span>BPPIMT TechForum</span>
            <span className="px-2 py-0.5 rounded-full bg-white/10 text-zinc-200 font-mono text-[9px] sm:text-[10px]">
              {event.tag || "Competition"}
            </span>
          </div>

          <div className="text-center my-auto px-1">
            <p
              className={`font-heading ${
                isLarge ? "text-lg sm:text-2xl md:text-3xl" : "text-sm sm:text-base"
              } font-bold tracking-tight uppercase text-white line-clamp-2`}
            >
              {event.title}
            </p>
          </div>

          <div
            className={`flex items-center justify-center gap-1.5 ${
              isLarge ? "text-xs sm:text-sm" : "text-[9.5px]"
            } text-white/80`}
          >
            <span className="w-2 h-2 rounded-full bg-[#4285F4]" />
            <span className="w-2 h-2 rounded-full bg-[#EA4335]" />
            <span className="w-2 h-2 rounded-full bg-[#FBBC05]" />
            <span className="w-2 h-2 rounded-full bg-[#34A853]" />
            <span className="ml-1 font-medium">GDG On Campus</span>
          </div>
        </div>
      ) : (
        <div
          className={`relative ${
            isLarge ? "h-40 sm:h-52 md:h-60" : "h-28 sm:h-32"
          } w-full rounded-xl sm:rounded-2xl border border-black/80 bg-white overflow-hidden flex flex-col justify-between ${
            isLarge ? "p-4 sm:p-6" : "p-2.5 sm:p-3"
          } shadow-xs`}
        >
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute ${
              isLarge ? "-top-8 -left-8 w-20 h-20" : "-top-5 -left-5 w-12 h-12"
            } rounded-full bg-[#FBBC05]`}
          />
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute ${
              isLarge ? "-top-8 -right-8 w-20 h-20" : "-top-5 -right-5 w-12 h-12"
            } rounded-full bg-[#EA4335]`}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-2 right-3 flex items-center gap-1.5"
          >
            <span className={`${isLarge ? "w-3 h-3" : "w-2.5 h-2.5"} rounded-full bg-[#4285F4]`} />
            <span className={`${isLarge ? "w-2 h-2" : "w-1.5 h-1.5"} rounded-full bg-[#EA4335]`} />
            <span className={`${isLarge ? "w-2 h-2" : "w-1.5 h-1.5"} rounded-full bg-[#34A853]`} />
          </div>

          <div className="relative z-10 flex items-center justify-center gap-1.5 pt-0.5">
            <span
              className={`font-mono ${
                isLarge ? "text-base sm:text-lg" : "text-xs"
              } font-black tracking-tighter`}
            >
              <span className="text-[#EA4335]">&lt;</span>
              <span className="text-[#4285F4]">/</span>
              <span className="text-[#34A853]">&gt;</span>
            </span>
            <div className="text-left leading-tight">
              <p className={`${isLarge ? "text-xs sm:text-sm" : "text-[10px]"} font-bold text-gray-800`}>
                Google Developer Groups
              </p>
              <p className={`${isLarge ? "text-[10px] sm:text-xs" : "text-[8.5px]"} font-semibold text-[#4285F4]`}>
                On Campus • <span className="text-gray-600">BPPIMT</span>
              </p>
            </div>
          </div>

          {isFeatured ? (
            <div className="relative z-10 text-center my-auto">
              <p
                className={`${
                  isLarge ? "text-xs sm:text-sm" : "text-[9px]"
                } font-medium italic text-gray-500 mb-1`}
              >
                Get ready to
              </p>
              <div
                className={`flex items-center justify-center gap-2 font-heading ${
                  isLarge ? "text-xl sm:text-3xl md:text-4xl" : "text-sm sm:text-base"
                } font-black tracking-tight`}
              >
                <span className="text-[#4285F4]">BUILD.</span>
                <span className="text-[#EA4335]">LEARN.</span>
                <span className="text-[#34A853]">CONNECT.</span>
              </div>
            </div>
          ) : style === "genai" ? (
            <div className="relative z-10 text-center my-auto">
              <p
                className={`font-heading ${
                  isLarge ? "text-xl sm:text-3xl" : "text-base"
                } font-bold text-[#1a73e8] dark:text-[#8ab4f8] tracking-tight`}
              >
                GenAI Study Jams
              </p>
              <span className="inline-block mt-1 px-2.5 py-0.5 rounded bg-[#4285F4] text-white text-[10px] sm:text-xs font-bold uppercase tracking-wider">
                Build with AI
              </span>
            </div>
          ) : (
            <div className="relative z-10 text-center my-auto px-1">
              <p
                className={`${
                  isLarge ? "text-xs sm:text-sm" : "text-[9.5px]"
                } font-medium italic text-gray-500 mb-0.5`}
              >
                {event.tag || "Workshop"}
              </p>
              <p
                className={`font-heading ${
                  isLarge ? "text-base sm:text-xl md:text-2xl" : "text-xs sm:text-sm"
                } font-extrabold text-gray-900 line-clamp-2 tracking-tight`}
              >
                {event.title}
              </p>
            </div>
          )}

          <div className="relative z-10 flex items-center justify-center">
            <span
              className={`inline-flex items-center gap-1.5 ${
                isLarge ? "px-3 py-1 text-xs" : "px-2 py-0.5 text-[9px]"
              } rounded-full bg-gray-100 font-semibold text-gray-700`}
            >
              <MapPin className={`${isLarge ? "w-3.5 h-3.5" : "w-2.5 h-2.5"} text-[#EA4335]`} />
              {isFeatured ? "C BLOCK, BPPIMT" : "BPPIMT Campus"}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

/* Blank / Pulse Placeholder Slot for Right-Side Empty Slots */
function BlankBlinkEventCard({ slotIndex }: { slotIndex: number }) {
  const bannerTint =
    slotIndex % 2 === 0
      ? "bg-[#e6f4ea] dark:bg-[#1a2e20] border-b-2 border-dashed border-border-strong"
      : "bg-[#fce8e6] dark:bg-[#2e1a18] border-b-2 border-dashed border-border-strong";

  return (
    <div className="w-[280px] sm:w-[320px] md:w-[335px] flex-shrink-0 snap-start flex flex-col rounded-2xl border-2 border-dashed border-border-strong bg-surface-card shadow-xs overflow-hidden select-none">
      <div className={`${bannerTint} p-2.5 sm:p-3`}>
        <div className="h-28 sm:h-32 w-full rounded-xl border border-dashed border-border-strong bg-surface-card flex flex-col items-center justify-center p-3 text-center">
          <div className="flex items-center gap-1.5 mb-1.5">
            <span className="w-2 h-2 rounded-full bg-[#4285F4]" />
            <span className="w-2 h-2 rounded-full bg-[#EA4335]" />
            <span className="w-2 h-2 rounded-full bg-[#FBBC05]" />
            <span className="w-2 h-2 rounded-full bg-[#34A853]" />
          </div>
          <p className="font-heading text-xs sm:text-sm font-bold uppercase tracking-wider text-text-secondary">
            Next Event Dropping Soon
          </p>
          <p className="text-[10.5px] text-text-tertiary mt-0.5">
            Stay tuned for announcements
          </p>
        </div>
      </div>

      <div className="flex flex-col flex-1 justify-between p-3.5 sm:p-4 bg-surface-card animate-pulse">
        <div className="space-y-2">
          <div className="h-4 w-3/4 rounded-md bg-surface-subtle" />
          <div className="h-3 w-full rounded-md bg-surface-subtle/80" />
          <div className="h-3 w-5/6 rounded-md bg-surface-subtle/80" />
          <div className="pt-1.5 flex items-center gap-2">
            <div className="h-3.5 w-24 rounded bg-surface-subtle" />
          </div>
        </div>

        <div className="mt-4 pt-1">
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-dashed border-border-strong bg-surface-subtle text-text-tertiary text-xs font-semibold">
            <Sparkles className="w-3.5 h-3.5 text-primary" />
            <span>Coming Soon...</span>
          </div>
        </div>
      </div>
    </div>
  );
}

/* Retro Minimalist Vertical Divider Column separating Recent Events from Past Archives */
function SlimArchiveDivider({
  label = "PAST ARCHIVE",
  theme = "yellow",
}: {
  label?: string;
  theme?: "yellow" | "blue" | "green";
}) {
  const themeColors = {
    yellow: "bg-[#FFE600] text-black",
    blue: "bg-[#4285F4] text-white",
    green: "bg-[#34A853] text-white",
  }[theme];

  return (
    <div
      className="w-12 sm:w-14 flex-shrink-0 snap-start flex flex-col items-center justify-between py-6 select-none"
      aria-hidden="true"
    >
      {/* Top dashed line */}
      <div className="flex-1 w-0 border-r-2 border-dashed border-black/30 dark:border-white/20" />

      {/* Center badge */}
      <div className="my-3 flex flex-col items-center gap-2">
        <div
          className={`w-8 h-8 rounded-full border-2 border-black ${themeColors} shadow-[2px_2px_0px_0px_#000] flex items-center justify-center`}
          title={label}
        >
          <History className="w-4 h-4" />
        </div>
        <div className="py-2.5 px-1.5 rounded-md bg-white dark:bg-zinc-800 border-2 border-black/80 dark:border-border-strong shadow-[2px_2px_0px_0px_#000] dark:shadow-none flex items-center justify-center">
          <span className="[writing-mode:vertical-lr] rotate-180 text-[10px] font-mono font-black tracking-widest uppercase text-slate-800 dark:text-zinc-200">
            {label}
          </span>
        </div>
      </div>

      {/* Bottom dashed line */}
      <div className="flex-1 w-0 border-r-2 border-dashed border-black/30 dark:border-white/20" />
    </div>
  );
}

type PastFilter = "all" | "recent" | "2026" | "2025" | "2024";

type TrackItem =
  | { type: "event"; event: AdminEvent; isRecent: boolean; originalIndex: number }
  | { type: "divider"; key: string; label: string; theme: "yellow" | "blue" | "green" };

export function Events({
  isCard = false,
  initialEvents,
  initialNow,
}: {
  isCard?: boolean;
  initialEvents: AdminEvent[];
  initialNow: number;
}) {
  const [activeTab, setActiveTab] = useState<Tab>("upcoming");
  const [pastFilter, setPastFilter] = useState<PastFilter>("all");
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);
  const [refreshedEvents, setRefreshedEvents] = useState<AdminEvent[] | null>(null);
  const allEvents = refreshedEvents ?? initialEvents;
  const [now, setNow] = useState(initialNow);
  const hasUpcoming = allEvents.some((event) => event.status === "upcoming");

  useEffect(() => {
    if (!hasUpcoming) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [hasUpcoming]);

  const refreshEvents = useCallback(async (signal: AbortSignal) => {
    const res = await fetch("/api/events", { cache: "no-store", signal });
    if (!res.ok) return;
    const events = await res.json();
    if (!signal.aborted && Array.isArray(events)) {
      setRefreshedEvents(events);
      setNow(Date.now());
    }
  }, []);
  useEventRefresh(refreshEvents);

  const upcoming = useMemo(
    () =>
      allEvents
        .filter((e) => e.status === "upcoming")
        .sort((a, b) => (new Date(b.date).getTime() || 0) - (new Date(a.date).getTime() || 0)),
    [allEvents]
  );
  const past = useMemo(
    () =>
      allEvents
        .filter((e) => e.status === "past")
        .sort((a, b) => (new Date(b.date).getTime() || 0) - (new Date(a.date).getTime() || 0)),
    [allEvents]
  );

  const isPastTab = activeTab === "past";

  // Segment past events by timeframe
  const recentPastEvents = useMemo(
    () => past.filter((e) => e.date >= "2026-10-01"),
    [past]
  );
  const earlier2026Events = useMemo(
    () => past.filter((e) => e.date.startsWith("2026") && e.date < "2026-10-01"),
    [past]
  );
  const y2025Events = useMemo(
    () => past.filter((e) => e.date.startsWith("2025")),
    [past]
  );
  const y2024Events = useMemo(
    () => past.filter((e) => e.date.startsWith("2024")),
    [past]
  );

  const pastFilterOptions: { id: PastFilter; label: string; count: number }[] = [
    { id: "all", label: "All", count: past.length },
    { id: "recent", label: "Recent", count: recentPastEvents.length },
    { id: "2026", label: "2026", count: recentPastEvents.length + earlier2026Events.length },
    { id: "2025", label: "2025", count: y2025Events.length },
    { id: "2024", label: "2024", count: y2024Events.length },
  ];

  // Build the track items including the slim vertical divider columns matching the filter options
  const trackItems: TrackItem[] = useMemo(() => {
    if (!isPastTab) {
      return upcoming.map((e, idx) => ({
        type: "event" as const,
        event: e,
        isRecent: false,
        originalIndex: idx,
      }));
    }

    const items: TrackItem[] = [];

    if (pastFilter === "recent") {
      recentPastEvents.forEach((e, idx) => {
        items.push({
          type: "event",
          event: e,
          isRecent: true,
          originalIndex: idx,
        });
      });
      return items;
    }

    if (pastFilter === "2026") {
      recentPastEvents.forEach((e, idx) => {
        items.push({
          type: "event",
          event: e,
          isRecent: true,
          originalIndex: idx,
        });
      });
      if (recentPastEvents.length > 0 && earlier2026Events.length > 0) {
        items.push({
          type: "divider",
          key: "div-2026",
          label: "2026 ARCHIVE",
          theme: "yellow",
        });
      }
      earlier2026Events.forEach((e, idx) => {
        items.push({
          type: "event",
          event: e,
          isRecent: false,
          originalIndex: recentPastEvents.length + idx,
        });
      });
      return items;
    }

    if (pastFilter === "2025") {
      if (y2025Events.length > 0) {
        items.push({
          type: "divider",
          key: "div-2025",
          label: "2025 ARCHIVE",
          theme: "blue",
        });
      }
      y2025Events.forEach((e, idx) => {
        items.push({
          type: "event",
          event: e,
          isRecent: false,
          originalIndex: idx,
        });
      });
      return items;
    }

    if (pastFilter === "2024") {
      if (y2024Events.length > 0) {
        items.push({
          type: "divider",
          key: "div-2024",
          label: "2024 ARCHIVE",
          theme: "green",
        });
      }
      y2024Events.forEach((e, idx) => {
        items.push({
          type: "event",
          event: e,
          isRecent: false,
          originalIndex: idx,
        });
      });
      return items;
    }

    // Default "all" Past timeline: Full chronological flow with slim divider columns marking each era
    recentPastEvents.forEach((e, idx) => {
      items.push({
        type: "event",
        event: e,
        isRecent: true,
        originalIndex: idx,
      });
    });

    if (earlier2026Events.length > 0) {
      items.push({
        type: "divider",
        key: "div-2026",
        label: "2026 ARCHIVE",
        theme: "yellow",
      });
      earlier2026Events.forEach((e, idx) => {
        items.push({
          type: "event",
          event: e,
          isRecent: false,
          originalIndex: recentPastEvents.length + idx,
        });
      });
    }

    if (y2025Events.length > 0) {
      items.push({
        type: "divider",
        key: "div-2025",
        label: "2025 ARCHIVE",
        theme: "blue",
      });
      y2025Events.forEach((e, idx) => {
        items.push({
          type: "event",
          event: e,
          isRecent: false,
          originalIndex: recentPastEvents.length + earlier2026Events.length + idx,
        });
      });
    }

    if (y2024Events.length > 0) {
      items.push({
        type: "divider",
        key: "div-2024",
        label: "2024 ARCHIVE",
        theme: "green",
      });
      y2024Events.forEach((e, idx) => {
        items.push({
          type: "event",
          event: e,
          isRecent: false,
          originalIndex:
            recentPastEvents.length +
            earlier2026Events.length +
            y2025Events.length +
            idx,
        });
      });
    }

    return items;
  }, [
    isPastTab,
    upcoming,
    pastFilter,
    recentPastEvents,
    earlier2026Events,
    y2025Events,
    y2024Events,
  ]);

  const blankSlotsCount = !isPastTab ? Math.max(0, 3 - upcoming.length) : 0;

  const tabs: { key: Tab; label: string; count: number }[] = [
    { key: "upcoming", label: "Upcoming", count: upcoming.length },
    { key: "past", label: "Past", count: past.length },
  ];

  const checkScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    setCanScrollLeft(scrollLeft > 8);
    setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 12);
  }, []);

  const scrollByDirection = (direction: "left" | "right") => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const step = Math.max(300, Math.floor(el.clientWidth * 0.75));
    el.scrollBy({
      left: direction === "left" ? -step : step,
      behavior: "smooth",
    });
    setTimeout(checkScroll, 320);
  };

  useEffect(() => {
    checkScroll();
    const handleResize = () => checkScroll();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [checkScroll]);

  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({ left: 0, behavior: "smooth" });
    }
    checkScroll();
    const t1 = setTimeout(checkScroll, 60);
    const t2 = setTimeout(checkScroll, 200);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [activeTab, pastFilter, checkScroll, trackItems]);

  const content = (
    <div className="w-full">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-3 sm:mb-5 gap-2 sm:gap-4">
        <div>
          <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-widest text-text-tertiary">
            Community Calendar
          </p>
          <h2 className="font-heading text-2xl sm:text-3xl lg:text-4xl font-bold text-text-primary tracking-tight mt-0.5 sm:mt-1">
            <FoldText
              text="Events Hub"
              trigger="scroll"
              foldStyle="paper"
              hinge="top"
              hoverRefold={true}
              duration={0.65}
              stagger={0.04}
            />
          </h2>
          {!isCard && (
            <p className="text-xs sm:text-sm text-text-secondary mt-1 max-w-2xl leading-relaxed">
              Official events, technical workshops, study jams, and hackathons hosted by Google Developer Groups on Campus BPPIMT.
            </p>
          )}
        </div>

        {/* Action in Header */}
        {isCard && (
          /* Homepage: Button to view all events */
          <Link
            href="/events"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 sm:px-4 sm:py-2 rounded-full bg-primary text-white hover:bg-primary/90 text-xs sm:text-sm font-semibold transition-all shadow-xs flex-shrink-0"
          >
            <span>View All Events</span>
            <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </Link>
        )}
      </div>

      {/* Tabs & Horizontal Navigation Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 sm:mb-5">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          {/* Main Tablist */}
          <div
            role="tablist"
            aria-label="Event type"
            className="inline-flex p-1 rounded-full bg-surface-subtle border border-border-subtle"
          >
            {tabs.map((tab) => {
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setActiveTab(tab.key);
                    if (tab.key === "upcoming") setPastFilter("all");
                  }}
                  className={`flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-1 sm:py-1.5 rounded-full text-xs sm:text-sm font-medium transition-all cursor-pointer ${
                    active
                      ? "bg-primary text-white shadow-xs"
                      : "text-text-secondary hover:text-text-primary"
                  }`}
                >
                  <span>{tab.label} Events</span>
                  <span
                    className={`text-[10px] sm:text-xs px-1.5 py-0.5 rounded-full ${
                      active ? "bg-white/20 text-white" : "bg-surface-card text-text-secondary"
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Past Events Year/Era Filter Pills */}
          {isPastTab && (
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.15 }}
              role="group"
              aria-label="Filter past events by year"
              className="inline-flex items-center p-1 rounded-full bg-surface-subtle border border-border-subtle"
            >
              {pastFilterOptions.map((opt) => {
                const active = pastFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPastFilter(opt.id)}
                    className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                      active
                        ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-xs"
                        : "text-text-secondary hover:text-text-primary"
                    }`}
                  >
                    <span>{opt.label}</span>
                    <span
                      className={`text-[10px] font-mono px-1 py-0.2 rounded-full ${
                        active
                          ? "bg-white/20 dark:bg-slate-900/20 text-white dark:text-slate-900"
                          : "text-text-tertiary"
                      }`}
                    >
                      {opt.count}
                    </span>
                  </button>
                );
              })}
            </motion.div>
          )}
        </div>

        {/* Scroll Arrow Buttons for Easy Horizontal Browsing */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          {isPastTab && (
            <span className="hidden md:inline-flex items-center gap-1 text-xs font-medium text-text-secondary mr-2">
              <Award className="w-3.5 h-3.5 text-[#34A853]" />
              <span>{past.length} Completed Events</span>
            </span>
          )}
          <button
            type="button"
            onClick={() => scrollByDirection("left")}
            disabled={!canScrollLeft}
            aria-label="Scroll left"
            className="w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center rounded-full border border-black/70 dark:border-border-strong bg-surface-card hover:bg-surface-subtle active:scale-95 disabled:opacity-25 disabled:cursor-not-allowed transition-all shadow-xs cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4 text-text-primary" />
          </button>
          <button
            type="button"
            onClick={() => scrollByDirection("right")}
            disabled={!canScrollRight}
            aria-label="Scroll right"
            className="w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center rounded-full border border-black/70 dark:border-border-strong bg-surface-card hover:bg-surface-subtle active:scale-95 disabled:opacity-25 disabled:cursor-not-allowed transition-all shadow-xs cursor-pointer"
          >
            <ChevronRight className="w-4 h-4 text-text-primary" />
          </button>
        </div>
      </div>

      {/* Horizontal Scrolling Track */}
      <div
        ref={scrollContainerRef}
        onScroll={checkScroll}
        className="flex items-stretch gap-4 sm:gap-5 overflow-x-auto pb-2.5 pt-1 px-0.5 scroll-smooth snap-x snap-mandatory scrollbar-thin scrollbar-thumb-black/25 dark:scrollbar-thumb-white/25 select-none"
        style={{
          WebkitOverflowScrolling: "touch",
          scrollbarWidth: "thin",
        }}
      >
        {trackItems.map((item, idx) => {
          if (item.type === "divider") {
            return (
              <SlimArchiveDivider
                key={item.key}
                label={item.label}
                theme={item.theme}
              />
            );
          }

              const event = item.event;
              const formattedDate = event.displayDate || event.date || "Upcoming";
              const isFeatured = (!isPastTab && idx === 0) || (isPastTab && item.isRecent);
              const registration = isPastTab ? null : getEventRegistrationState(event, now);
              const registrationLabel = isRunDevTicketPhase(event) ? "Ticket lookup" : "Registration";
              const eventCountdown = registration &&
                (registration.status === "closed" || !registration.countdown)
                ? getEventStartCountdown(event, now)
                : null;

              return (
                <div
                  key={event.id || idx}
                  className="w-[280px] sm:w-[320px] md:w-[335px] flex-shrink-0 snap-start flex flex-col rounded-2xl border border-black/80 dark:border-border-strong bg-surface-subtle/70 overflow-hidden shadow-xs hover:shadow-md hover:-translate-y-1 transition-all duration-200 group"
                >
                  {/* Top Colored Banner */}
                  <EventCardBanner
                    event={event}
                    idx={item.originalIndex}
                    isFeatured={isFeatured}
                  />

                  {/* Bottom Content Body */}
                  <div className="flex flex-col flex-1 justify-between p-3.5 sm:p-4 bg-surface-card">
                    <div>
                      {/* Timeline Era Stamp for Recently Concluded Event */}
                      {isPastTab && item.isRecent && (
                        <div className="mb-2">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[10px] font-mono font-black uppercase bg-[#e6f4ea] dark:bg-[#132d18] text-[#137333] dark:text-[#81c995] border border-[#ceead6] dark:border-[#1e4624] shadow-2xs">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#34A853]" />
                            <span>Recently Concluded</span>
                          </span>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-1 mb-1.5">
                        <span className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-semibold text-text-secondary">
                          <Calendar className="w-3.5 h-3.5 text-primary flex-shrink-0" />
                          <span className="line-clamp-1">{formattedDate}</span>
                        </span>
                        {event.certificateAvailable ? (
                          <span className="text-[10px] font-bold text-white bg-[#34A853] px-2 py-0.5 rounded-md border border-black/20 flex items-center gap-1 shadow-2xs">
                            <Award className="w-3 h-3 text-yellow-300" />
                            <span>Certificates Open</span>
                          </span>
                        ) : event.registrationType ? (
                          <span className="text-[10px] font-bold text-text-primary bg-surface-subtle px-1.5 py-0.5 rounded-md border border-border-subtle line-clamp-1">
                            {event.registrationType}
                          </span>
                        ) : null}
                      </div>

                      {event.title && (
                        <h3 className="font-heading text-sm sm:text-base font-bold text-text-primary group-hover:text-primary transition-colors line-clamp-2 leading-snug">
                          <Link
                            href={`/events/${event.id}`}
                            className="hover:underline"
                          >
                            {event.title}
                          </Link>
                        </h3>
                      )}

                      {event.shortDescription && (
                        <p className="text-[11px] sm:text-xs text-text-secondary mt-1 line-clamp-2 leading-relaxed">
                          {event.shortDescription}
                        </p>
                      )}

                      <div className="mt-2.5 space-y-0.5">
                        {registration && (
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mb-1">
                            <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10.5px] font-semibold tabular-nums border ${
                              registration.status === "scheduled"
                                ? "bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/60"
                                : registration.status === "open"
                                  ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60"
                                  : "bg-surface-subtle text-text-secondary border-border-subtle"
                            }`}>
                              {registration.status === "scheduled" && <Clock className="w-3 h-3 shrink-0" />}
                              {registrationLabel} {registration.status === "scheduled"
                                ? `opens in ${registration.countdown.formatted}`
                                : registration.status}
                            </span>
                            {registration.status === "open" && registration.countdown && (
                              <span className="text-[10.5px] font-medium text-text-secondary tabular-nums">
                                Closes in {registration.countdown.formatted}
                              </span>
                            )}
                          </div>
                        )}
                        {eventCountdown && (
                          <p className="flex items-center gap-1.5 text-[10.5px] font-medium text-text-secondary tabular-nums">
                            <Clock className="w-3 h-3 text-text-tertiary shrink-0" />
                            {eventCountdown.status === "upcoming"
                              ? `Event in ${eventCountdown.formatted}`
                              : eventCountdown.formatted}
                          </p>
                        )}
                        {event.time && (
                          <p className="flex items-center gap-1.5 text-[10.5px] font-medium text-text-secondary">
                            <Clock className="w-3 h-3 text-text-tertiary flex-shrink-0" />
                            <span className="line-clamp-1">{event.time}</span>
                          </p>
                        )}
                        {event.location && (
                          <p className="flex items-center gap-1.5 text-[10.5px] font-medium text-text-tertiary">
                            <MapPin className="w-3 h-3 text-[#EA4335] flex-shrink-0" />
                            <span className="line-clamp-1">{event.location}</span>
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Button Area:
                        - On Homepage (isCard = true): NO RSVP or About button as requested (details in brief only)
                        - On Events Page (isCard = false): "About this event" button linking to /events/[id]
                    */}
                    {!isCard && (
                      <div className="mt-3.5 pt-1 flex items-center gap-2">
                        <Link
                          href={`/events/${event.id}`}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-primary hover:bg-primary/90 text-white text-xs sm:text-sm font-semibold transition-colors shadow-xs"
                        >
                          <span>About this event</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                        {event.certificateAvailable && (
                          <Link
                            href={`/certificate?eventId=${event.id}`}
                            className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-[#34A853] hover:bg-[#2d9249] text-white text-xs sm:text-sm font-semibold transition-colors shadow-xs"
                            title="Get Your Certificate"
                          >
                            <Award className="w-3.5 h-3.5 text-yellow-300" />
                            <span className="hidden xs:inline">Certificate</span>
                          </Link>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Right-Side Blink / Blank Slots on Upcoming Tab (No "About this event" or RSVP buttons) */}
            {Array.from({ length: blankSlotsCount }).map((_, slotIdx) => (
              <BlankBlinkEventCard
                key={`blank-slot-${slotIdx}`}
                slotIndex={upcoming.length + slotIdx}
              />
            ))}
          </div>

          {/* Bottom helper swipe text for mobile */}
          <div className="flex items-center justify-end text-[11px] text-text-tertiary mt-2 px-1">
            <span className="sm:hidden text-center w-full text-text-secondary font-medium">
              ← Swipe horizontally to explore events →
            </span>
            {isPastTab && (
              <span className="hidden sm:inline-flex items-center gap-1 font-medium text-[#34A853]">
                <Award className="w-3.5 h-3.5" />
                {past.length} Completed
              </span>
            )}
          </div>
      </div>
    );

  if (isCard) {
    return <div className="p-4 sm:p-6 lg:p-7">{content}</div>;
  }

  return (
    <section id="events" className="w-full py-8 sm:py-16 px-4 sm:px-6 lg:px-8 bg-transparent transition-colors">
      <div className="max-w-6xl mx-auto">{content}</div>
    </section>
  );
}
