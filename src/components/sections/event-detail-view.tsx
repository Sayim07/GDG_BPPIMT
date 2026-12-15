"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowUpRight,
  Calendar,
  Clock,
  MapPin,
  Sparkles,
  CheckCircle2,
  Building,
  Tag,
  AlertCircle,
  FileText,
  ListChecks,
  Award,
  XCircle,
} from "lucide-react";
import { DIRECT_EVENT_RSVP_URL } from "@/data/all-events";
import { AdminEvent } from "@/lib/admin-types";
import { EventCardBanner } from "@/components/sections/events";
import { RunDevCompetitionCard } from "@/components/sections/rundev-competition-card";
import { StudentRsvpFlow } from "@/components/sections/student-rsvp-flow";
import { GridBackground } from "@/components/ui/grid-background";
import { PaperFoldCountdown } from "@/components/ui/paper-fold-countdown";
import { EventDayBanner } from "@/components/ui/event-day-banner";
import {
  formatRegistrationTime,
  getEventRegistrationState,
  getEventStartCountdown,
  isRunDevTicketPhase,
} from "@/lib/rundev-competition";
import { useEventRefresh } from "@/lib/use-event-refresh";

interface EventDetailViewProps {
  event: AdminEvent;
  initialNow: number;
}

type TabKey = "about" | "highlights" | "prerequisites" | "venue";

export function EventDetailView({ event, initialNow }: EventDetailViewProps) {
  const router = useRouter();
  const refreshEvent = useCallback(() => router.refresh(), [router]);
  useEventRefresh(refreshEvent);

  const ticketPhase = isRunDevTicketPhase(event);
  const registrationLabel = ticketPhase ? "Ticket lookup" : "Registration";
  const isPast = event.status === "past";
  const hasCertificate = Boolean(event.certificateAvailable);

  const [activeTab, setActiveTab] = useState<TabKey>("about");
  const [showRsvpForm, setShowRsvpForm] = useState(false);
  const [countdownNow, setCountdownNow] = useState<number | null>(null);

  useEffect(() => {
    setCountdownNow(Date.now());
    if (
      event.status !== "upcoming" &&
      !event.registrationStartAt &&
      !event.registrationEndAt &&
      !event.phase1EndAt &&
      !event.phase2EndAt &&
      !event.competitionStartAt
    ) {
      return;
    }
    const t = window.setInterval(() => setCountdownNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [
    event.status,
    event.registrationStartAt,
    event.registrationEndAt,
    event.phase1EndAt,
    event.phase2EndAt,
    event.competitionStartAt,
  ]);

  const now = countdownNow ?? initialNow;
  const registration = getEventRegistrationState(event, now);
  const eventCountdown =
    countdownNow !== null ? getEventStartCountdown(event, now) : null;
  // The hype banner is for event day only — not the days after.
  const eventDayMs = (() => {
    const raw = (event.date || "").trim();
    if (!raw) return Number.NaN;
    return Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T00:00:00+05:30` : raw);
  })();
  const isEventDay =
    Number.isFinite(eventDayMs) &&
    now >= eventDayMs &&
    now < eventDayMs + 24 * 60 * 60 * 1000;
  const opensAt = registration.status === "scheduled"
    ? formatRegistrationTime(registration.countdown.targetIso)
    : null;
  const registrationStatusLabel = `${registrationLabel} ${registration.status === "scheduled" ? "opens soon" : registration.status}`;
  const recapUrl = event.recapUrl || (registration.status === "open" ? DIRECT_EVENT_RSVP_URL : null);

  const actionTitle = isPast
    ? "Official Event Recap & Details"
    : registration.status === "open"
      ? ticketPhase ? "Find Your Squad & QR Ticket" : "Secure Your Seat Today"
      : `${registrationLabel} ${registration.status === "scheduled" ? "Opening Soon" : "Closed"}`;
  const actionDescription = isPast
    ? hasCertificate
      ? "Attendees who checked in can now verify and download their event certificate."
      : "This event has concluded. Explore the highlights and event details above."
    : registration.status === "scheduled"
      ? `${registrationLabel} opens on ${opensAt}.`
      : registration.status === "closed"
        ? registration.reason === "ended"
          ? `The ${registrationLabel.toLowerCase()} deadline has passed.`
          : registration.reason === "competition"
            ? "The Run Dev relay has started."
            : `${registrationLabel} is not available right now.`
        : ticketPhase
          ? "Use the name or email you registered with to find your squad and get your QR entry pass."
          : event.isRunDev
            ? "Register now. Your squad and QR entry pass will be available once squads are published."
            : "Register on the GDG BPPIMT portal to get your QR entry pass.";

  const GOOGLE_FORM_URL = "https://forms.gle/5aYqMj5J8J58n8ur5";

  // Registration (new signup) → Google Form. Ticket lookup → inline portal (StudentRsvpFlow).
  const handleOpenRsvp = () => {
    if (ticketPhase) {
      setShowRsvpForm(true);
      setTimeout(() => {
        document.getElementById("rsvp-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 60);
      return;
    }
    window.open(GOOGLE_FORM_URL, "_blank");
  };

  const tabs: { key: TabKey; label: string; icon: React.ElementType; available: boolean }[] = [
    {
      key: "about",
      label: "About Event",
      icon: FileText,
      available: true,
    },
    {
      key: "highlights",
      label: "Highlights & Agenda",
      icon: ListChecks,
      available: Boolean(event.highlights && event.highlights.length > 0),
    },
    {
      key: "prerequisites",
      label: "Prerequisites",
      icon: AlertCircle,
      available: Boolean(event.prerequisites && event.prerequisites.length > 0),
    },
    {
      key: "venue",
      label: "Venue & Location",
      icon: Building,
      available: true,
    },
  ];

  const visibleTabs = tabs.filter((t) => t.available);

  return (
    <main className="relative w-full min-h-screen py-8 sm:py-14 bg-[#FDF2F2] dark:bg-[#160c0c] text-slate-900 dark:text-zinc-100 transition-colors overflow-hidden">
      {/* Retro Reddish Technical Graph-Paper Grid Background */}
      <GridBackground variant="retro-red" />

      {/* Main Container - Full-Page Width with Retro Neo-Brutalist Layout */}
      <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 sm:space-y-10">
        {/* Top Editorial Header */}
        <header className="space-y-4">
          {/* Retro Badges */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            {event.tag && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-mono font-black uppercase bg-[#FFE600] text-black border-2 border-black shadow-[2.5px_2.5px_0px_0px_#000]">
                <Tag className="w-3.5 h-3.5" />
                <span>{event.tag}</span>
              </span>
            )}
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-mono font-black uppercase border-2 border-black shadow-[2.5px_2.5px_0px_0px_#000] ${
                isPast
                  ? "bg-zinc-200 dark:bg-zinc-800 text-black dark:text-white"
                  : "bg-[#34A853] text-black"
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${isPast ? "bg-zinc-400" : "bg-black/70"}`} />
              <span>{isPast ? "Concluded Event" : "Upcoming Event"}</span>
            </span>
            {!isPast && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-mono font-black uppercase bg-[#E8F0FE] dark:bg-blue-950 text-[#1967D2] dark:text-blue-300 border-2 border-black shadow-[2.5px_2.5px_0px_0px_#000]">
                {registrationStatusLabel}
              </span>
            )}
            {!isPast && registration.status === "open" && registration.countdown && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-mono font-black uppercase bg-[#FFE600] text-black border-2 border-black shadow-[2.5px_2.5px_0px_0px_#000] tabular-nums">
                <Clock className="w-3.5 h-3.5" />
                <span>Closes in {registration.countdown.formatted}</span>
              </span>
            )}
            {hasCertificate ? (
              <Link
                href={`/certificate?eventId=${event.id}`}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-mono font-black uppercase bg-[#34A853] text-white border-2 border-black shadow-[2.5px_2.5px_0px_0px_#000] hover:bg-[#2d9249] transition-colors"
              >
                <Award className="w-3.5 h-3.5 text-yellow-300" />
                <span>Certificates Open</span>
              </Link>
            ) : isPast ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-mono font-black uppercase bg-amber-200 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200 border-2 border-black shadow-[2.5px_2.5px_0px_0px_#000]">
                <Clock className="w-3.5 h-3.5 text-amber-700 dark:text-amber-300" />
                <span>Certificates Coming Soon</span>
              </span>
            ) : null}
            {event.registrationType && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-mono font-bold uppercase bg-[#E8F0FE] dark:bg-blue-950 text-[#1967D2] dark:text-blue-300 border-2 border-black shadow-[2.5px_2.5px_0px_0px_#000]">
                {event.registrationType}
              </span>
            )}
          </div>

          {/* Event Title */}
          <h1 className="font-heading text-3xl sm:text-5xl lg:text-6xl font-black text-black dark:text-white tracking-tight leading-[1.12]">
            {event.title}
          </h1>

          {/* Short Intro */}
          <p className="text-base sm:text-lg text-zinc-800 dark:text-zinc-200 font-medium max-w-3xl leading-relaxed">
            {event.shortDescription}
          </p>
        </header>

        {/* Wide Event Banner Graphic */}
        <div className="w-full rounded-2xl sm:rounded-3xl border-2 border-black dark:border-white/80 shadow-[5px_5px_0px_0px_#000] dark:shadow-[5px_5px_0px_0px_rgba(255,255,255,0.7)] overflow-hidden">
          <EventCardBanner
            event={event}
            idx={0}
            isFeatured={!isPast}
            size="lg"
          />
        </div>

        {/* Retro Info Stamp Tickets (Date, Time, Location) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 sm:gap-4">
          <div className="p-4 rounded-xl border-2 border-black dark:border-white/80 bg-white dark:bg-zinc-900 shadow-[3.5px_3.5px_0px_0px_#000] dark:shadow-[3.5px_3.5px_0px_0px_rgba(255,255,255,0.7)] flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-lg bg-[#4285F4]/15 border-2 border-black flex items-center justify-center text-[#1967D2] flex-shrink-0">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Event Date
              </p>
              <p className="text-sm sm:text-base font-bold text-black dark:text-white mt-0.5">
                {event.displayDate || event.date}
              </p>
            </div>
          </div>

          {event.time && (
            <div className="p-4 rounded-xl border-2 border-black dark:border-white/80 bg-white dark:bg-zinc-900 shadow-[3.5px_3.5px_0px_0px_#000] dark:shadow-[3.5px_3.5px_0px_0px_rgba(255,255,255,0.7)] flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-lg bg-[#FBBC04]/20 border-2 border-black flex items-center justify-center text-[#b06000] flex-shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Session Time
                </p>
                <p className="text-sm sm:text-base font-bold text-black dark:text-white mt-0.5">
                  {event.time}
                </p>
              </div>
            </div>
          )}

          <div className="p-4 rounded-xl border-2 border-black dark:border-white/80 bg-white dark:bg-zinc-900 shadow-[3.5px_3.5px_0px_0px_#000] dark:shadow-[3.5px_3.5px_0px_0px_rgba(255,255,255,0.7)] flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-lg bg-[#EA4335]/15 border-2 border-black flex items-center justify-center text-[#EA4335] flex-shrink-0">
              <MapPin className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Campus Location
              </p>
              <p className="text-sm sm:text-base font-bold text-black dark:text-white mt-0.5 line-clamp-1">
                {event.location}
              </p>
            </div>
          </div>
        </div>

        {/* Dedicated Big Paper-Folding Countdown Section */}
        {!isPast && registration.status === "scheduled" ? (
          <PaperFoldCountdown
            remainingMs={registration.countdown.remainingMs}
            badgeText={ticketPhase ? "TICKET LOOKUP COUNTDOWN" : "REGISTRATION COUNTDOWN"}
            title={actionTitle}
            subtitle={`Opens ${opensAt}`}
            accentColor="amber"
          />
        ) : eventCountdown?.status === "upcoming" ? (
          <PaperFoldCountdown
            remainingMs={eventCountdown.remainingMs}
            badgeText="EVENT COUNTDOWN"
            title="Countdown to Event Day"
            subtitle={event.displayDate || event.date}
            accentColor="blue"
          />
        ) : eventCountdown?.status === "today" && isEventDay ? (
          <EventDayBanner eventId={event.id} />
        ) : null}

        {/* Interactive Tabbed Navigation Controls */}
        <section className="space-y-4 pt-2">
          {/* Tab Options Buttons */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {visibleTabs.map((tab) => {
              const active = activeTab === tab.key;
              const Icon = tab.icon;

              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border-2 border-black font-mono font-black text-xs sm:text-sm uppercase tracking-wide transition-all cursor-pointer ${
                    active
                      ? "bg-[#FFE600] text-black shadow-[3px_3px_0px_0px_#000] translate-x-[1px] translate-y-[1px]"
                      : "bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 shadow-[3px_3px_0px_0px_#000] dark:shadow-[3px_3px_0px_0px_rgba(255,255,255,0.7)] hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                  {active && (
                    <span className="w-1.5 h-1.5 rounded-full bg-black inline-block ml-0.5" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Tab Content Display Area */}
          <div className="rounded-2xl border-2 border-black dark:border-white/80 bg-white dark:bg-zinc-900 shadow-[4px_4px_0px_0px_#000] dark:shadow-[4px_4px_0px_0px_rgba(255,255,255,0.7)] p-6 sm:p-8 min-h-[220px]">
            <AnimatePresence mode="wait">
              {activeTab === "about" && (
                <motion.div
                  key="about"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18 }}
                  className="space-y-4"
                >
                  <div className="flex items-center gap-2 mb-2 pb-2 border-b-2 border-black/10 dark:border-white/10">
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-black uppercase bg-[#4285F4] text-white border border-black shadow-[1.5px_1.5px_0px_0px_#000]">
                      OVERVIEW
                    </span>
                    <h3 className="font-heading text-lg sm:text-xl font-black text-black dark:text-white uppercase tracking-tight flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-[#4285F4]" />
                      <span>About this event</span>
                    </h3>
                  </div>

                  <div className="space-y-3">
                    {event.fullDescription && event.fullDescription.length > 0 ? (
                      event.fullDescription.map((paragraph, pIdx) => {
                        const isWhatsApp = paragraph.includes("chat.whatsapp.com");
                        return (
                          <div
                            key={pIdx}
                            className="p-3.5 sm:p-4 rounded-xl border-2 border-black dark:border-white/70 bg-[#FFFDF9] dark:bg-zinc-800 shadow-[3px_3px_0px_0px_#000] dark:shadow-[3px_3px_0px_0px_rgba(255,255,255,0.6)] flex items-start gap-3 text-xs sm:text-sm md:text-base text-black dark:text-zinc-100 leading-relaxed"
                          >
                            <span className="mt-0.5 flex-shrink-0">
                              {isWhatsApp ? (
                                <span className="text-green-600">📱</span>
                              ) : (
                                "▸"
                              )}
                            </span>
                            {isWhatsApp ? (
                              <span className="min-w-0">
                                Any query or doubt? Ask in our official WhatsApp group:{" "}
                                <a
                                  href={paragraph.replace(/^.*?(https:\/\/chat\.whatsapp\.com\/\S+).*$/, "$1")}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-[#128C7E] dark:text-[#25D366] underline underline-offset-2 hover:text-[#075E54] dark:hover:text-[#128C7E] transition-colors font-semibold break-words"
                                >
                                  Join WhatsApp Group ↗
                                </a>
                              </span>
                            ) : (
                              <span className="min-w-0 break-words">{paragraph}</span>
                            )}
                          </div>
                        );
                      })
                    ) : (
                      <p className="text-xs sm:text-sm md:text-base text-zinc-800 dark:text-zinc-200 leading-relaxed">
                        {event.shortDescription}
                      </p>
                    )}
                  </div>
                </motion.div>
              )}

              {activeTab === "highlights" && (
                <motion.div
                  key="highlights"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18 }}
                  className="space-y-4"
                >
                  <div className="flex items-center gap-2 mb-2 pb-2 border-b-2 border-black/10 dark:border-white/10">
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-black uppercase bg-[#34A853] text-white border border-black shadow-[1.5px_1.5px_0px_0px_#000]">
                      TAKEAWAYS
                    </span>
                    <h3 className="font-heading text-lg sm:text-xl font-black text-black dark:text-white uppercase tracking-tight flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#34A853]" />
                      <span>Key Highlights & Agenda</span>
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 gap-3">
                    {event.highlights?.map((highlight, hIdx) => (
                      <div
                        key={hIdx}
                        className="p-3.5 sm:p-4 rounded-xl border-2 border-black dark:border-white/70 bg-[#FFFDF9] dark:bg-zinc-800 shadow-[3px_3px_0px_0px_#000] dark:shadow-[3px_3px_0px_0px_rgba(255,255,255,0.6)] flex items-start gap-3"
                      >
                        <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5 text-[#34A853] mt-0.5 flex-shrink-0" />
                        <span className="text-xs sm:text-sm md:text-base text-black dark:text-zinc-100 font-semibold leading-snug">
                          {highlight}
                        </span>
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}

              {activeTab === "prerequisites" && (
                <motion.div
                  key="prerequisites"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18 }}
                  className="space-y-4"
                >
                  <div className="flex items-center gap-2 mb-2 pb-2 border-b-2 border-black/10 dark:border-white/10">
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-black uppercase bg-[#FBBC05] text-black border border-black shadow-[1.5px_1.5px_0px_0px_#000]">
                      GUIDELINES
                    </span>
                    <h3 className="font-heading text-lg sm:text-xl font-black text-black dark:text-white uppercase tracking-tight flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-[#FBBC05]" />
                      <span>Prerequisites & Requirements</span>
                    </h3>
                  </div>

                  <div className="p-4 sm:p-5 rounded-xl border-2 border-black bg-[#FEF3C7] dark:bg-amber-950/40 text-amber-950 dark:text-amber-100 shadow-[3px_3px_0px_0px_#000] space-y-2.5">
                    <p className="font-mono font-bold text-xs sm:text-sm uppercase">
                      Please check the following prior to attending:
                    </p>
                    <ul className="list-disc list-inside space-y-1.5 text-xs sm:text-sm font-medium pl-1 leading-relaxed">
                      {event.prerequisites?.map((req, rIdx) => (
                        <li key={rIdx}>{req}</li>
                      ))}
                    </ul>
                  </div>
                </motion.div>
              )}

              {activeTab === "venue" && (
                <motion.div
                  key="venue"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18 }}
                  className="space-y-4"
                >
                  <div className="flex items-center gap-2 mb-2 pb-2 border-b-2 border-black/10 dark:border-white/10">
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-black uppercase bg-[#EA4335] text-white border border-black shadow-[1.5px_1.5px_0px_0px_#000]">
                      CAMPUS
                    </span>
                    <h3 className="font-heading text-lg sm:text-xl font-black text-black dark:text-white uppercase tracking-tight flex items-center gap-2">
                      <Building className="w-4 h-4 text-[#EA4335]" />
                      <span>Venue & Campus Details</span>
                    </h3>
                  </div>

                  <div className="space-y-3">
                    <div className="p-4 rounded-xl border-2 border-black dark:border-white/70 bg-[#FFFDF9] dark:bg-zinc-800 shadow-[3px_3px_0px_0px_#000] dark:shadow-[3px_3px_0px_0px_rgba(255,255,255,0.6)] flex items-start gap-3">
                      <Building className="w-5 h-5 text-primary mt-0.5 flex-shrink-0" />
                      <div>
                        <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                          Specific Hall / Room
                        </p>
                        <p className="text-sm sm:text-base font-bold text-black dark:text-white mt-0.5">
                          {event.venue || event.location}
                        </p>
                      </div>
                    </div>

                    <div className="p-4 rounded-xl border-2 border-black dark:border-white/70 bg-[#FFFDF9] dark:bg-zinc-800 shadow-[3px_3px_0px_0px_#000] dark:shadow-[3px_3px_0px_0px_rgba(255,255,255,0.6)] flex items-start gap-3">
                      <MapPin className="w-5 h-5 text-[#EA4335] mt-0.5 flex-shrink-0" />
                      <div>
                        <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                          Institution
                        </p>
                        <p className="text-sm font-bold text-black dark:text-white mt-0.5">
                          B.P. Poddar Institute of Management and Technology
                        </p>
                        <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
                          137, V.I.P. Road, Poddar Vihar, Kolkata, West Bengal 700052
                        </p>
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </section>

        {event.isRunDev && <RunDevCompetitionCard eventId={event.id} />}

        {/* Bottom RSVP & Certificate Action Box */}
        <div className="pt-2">
          <div className="p-5 sm:p-8 rounded-2xl border-[2.5px] border-black dark:border-white/90 bg-[#E8F0FE] dark:bg-[#1a2538] shadow-[6px_6px_0px_0px_#000] dark:shadow-[6px_6px_0px_0px_rgba(255,255,255,0.85)] flex flex-col md:flex-row items-start md:items-center justify-between gap-5">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-[10px] font-mono font-black uppercase bg-[#FFE600] text-black border-[1.5px] border-black shadow-[1.5px_1.5px_0px_0px_#000] mb-2">
                {isPast ? "Event archive" : registrationStatusLabel}
              </div>
              <h3 className="font-heading text-lg sm:text-2xl font-black text-black dark:text-white uppercase tracking-tight">
                {actionTitle}
              </h3>
              <p className="text-xs sm:text-sm text-zinc-700 dark:text-zinc-300 font-medium mt-1 max-w-xl">
                {actionDescription}
              </p>
            </div>

            <div className="w-full md:w-auto flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-shrink-0">
              {isPast ? (
                <>
                  {recapUrl && (
                    <Link
                      href={recapUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl border-[2.5px] border-black bg-[#1967D2] hover:bg-[#1557b0] text-white font-mono font-black text-xs sm:text-sm uppercase shadow-[3px_3px_0px_0px_#000] transition-colors"
                    >
                      <span>View Official Recap</span>
                      <ArrowUpRight className="w-4 h-4" />
                    </Link>
                  )}
                  {hasCertificate ? (
                    <Link
                      href={`/certificate?eventId=${event.id}`}
                      className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl border-[2.5px] border-black bg-[#34A853] hover:bg-[#2d9249] text-black font-mono font-black text-xs sm:text-sm uppercase tracking-wider shadow-[4px_4px_0px_0px_#000] hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[2px_2px_0px_0px_#000] active:translate-x-[4px] active:translate-y-[4px] active:shadow-none transition-[transform,box-shadow,background-color] cursor-pointer"
                    >
                      <Award className="w-4 h-4" />
                      <span>Get Your Certificate</span>
                    </Link>
                  ) : (
                    <div className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl border-[2.5px] border-black bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 font-mono font-black text-xs sm:text-sm uppercase tracking-wider shadow-[3px_3px_0px_0px_#000] select-none">
                      <Clock className="w-4 h-4 text-amber-600 dark:text-amber-300" />
                      <span>Certificates Coming Soon</span>
                    </div>
                  )}
                </>
              ) : registration.status === "scheduled" ? (
                <div className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl border-[2.5px] border-black bg-[#1967D2] text-white font-mono font-black text-xs sm:text-sm uppercase tracking-wider shadow-[3px_3px_0px_0px_#000] select-none tabular-nums">
                  <Clock className="w-4 h-4" />
                  <span>Opens in {registration.countdown.formatted}</span>
                </div>
              ) : registration.status === "closed" ? (
                <div className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl border-[2.5px] border-black bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 font-mono font-black text-xs sm:text-sm uppercase tracking-wider shadow-[3px_3px_0px_0px_#000] select-none">
                  <XCircle className="w-4 h-4 text-zinc-500" />
                  <span>Closed</span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleOpenRsvp}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-7 py-3.5 sm:px-8 sm:py-4 rounded-xl border-[2.5px] border-black bg-[#1967D2] hover:bg-[#1557b0] text-white font-mono font-black text-xs sm:text-sm uppercase tracking-wider shadow-[4px_4px_0px_0px_#000] hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[2px_2px_0px_0px_#000] active:translate-x-[4px] active:translate-y-[4px] active:shadow-none transition-[transform,box-shadow,background-color] cursor-pointer"
                >
                  <span>{ticketPhase ? "Find My Ticket" : "Register on Google Form"}</span>
                  <ArrowUpRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Ticket lookup portal — name/email se squad + QR pass */}
        {!isPast && showRsvpForm && (
          <div id="rsvp-form" className="pt-2">
            <StudentRsvpFlow event={event} now={now} />
          </div>
        )}
      </div>
    </main>
  );
}
