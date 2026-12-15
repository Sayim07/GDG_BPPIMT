"use client";

import React from "react";
import { motion } from "framer-motion";
import { PartyPopper, MapPin, Clock, QrCode, Flame } from "lucide-react";

interface EventDayBannerProps {
  /** Reserved for future actions (e.g. deep-link to the ticket portal). */
  eventId?: string;
}

const SPRING = { type: "spring" as const, stiffness: 260, damping: 18 };

export function EventDayBanner({ eventId: _eventId }: EventDayBannerProps) {
  return (
    <section
      className="relative rounded-2xl sm:rounded-3xl border-2 border-black dark:border-white/80 bg-[#FFFDF7] dark:bg-zinc-900 shadow-[5px_5px_0px_0px_#000] dark:shadow-[5px_5px_0px_0px_rgba(255,255,255,0.75)] p-5 sm:p-7 overflow-hidden"
      aria-live="polite"
    >
      {/* animated confetti-ish dots (decorative only) */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {[
          { left: "6%", top: "18%", delay: 0, color: "#FBBC04" },
          { left: "18%", top: "72%", delay: 0.4, color: "#34A853" },
          { left: "34%", top: "12%", delay: 0.9, color: "#EA4335" },
          { left: "52%", top: "82%", delay: 0.2, color: "#4285F4" },
          { left: "68%", top: "22%", delay: 1.1, color: "#FBBC04" },
          { left: "82%", top: "68%", delay: 0.6, color: "#EA4335" },
          { left: "92%", top: "34%", delay: 1.4, color: "#34A853" },
        ].map((dot, i) => (
          <motion.span
            key={i}
            className="absolute w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full opacity-40"
            style={{ left: dot.left, top: dot.top, backgroundColor: dot.color }}
            animate={{ y: [0, -10, 0], opacity: [0.25, 0.55, 0.25] }}
            transition={{
              duration: 3.4,
              repeat: Infinity,
              ease: "easeInOut",
              delay: dot.delay,
            }}
          />
        ))}
      </div>

      <div className="relative space-y-4">
        {/* Badge */}
        <div className="flex flex-wrap items-center gap-2">
          <motion.span
            initial={{ scale: 0.85, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={SPRING}
            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[10px] sm:text-xs font-mono font-black uppercase border-[1.5px] border-black shadow-[1.5px_1.5px_0px_0px_#000] bg-[#EA4335] text-white"
          >
            <Flame className="w-3 h-3" />
            <span>It&apos;s Event Day</span>
          </motion.span>
        </div>

        {/* Headline */}
        <motion.h2
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...SPRING, delay: 0.08 }}
          className="font-heading text-xl sm:text-3xl font-black text-black dark:text-white uppercase tracking-tight leading-tight"
        >
          Be ready guyz — it&apos;s
          <span className="relative inline-block mx-1.5">
            <span className="relative z-10">YOUR</span>
            <motion.span
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0.5 h-2.5 sm:h-3.5 bg-[#FFE600] -z-0"
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.5, delay: 0.35, ease: "easeOut" }}
              style={{ originX: 0 }}
            />
          </span>
          event day 🚀
        </motion.h2>

        <motion.p
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...SPRING, delay: 0.16 }}
          className="text-sm sm:text-base font-medium text-zinc-700 dark:text-zinc-300 max-w-2xl leading-relaxed"
        >
          The wait is over. Grab your ticket, squad up, and show up sharp —
          this is where the build goes down.
        </motion.p>

        {/* Action chips */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 pt-1">
          {[
            {
              icon: QrCode,
              label: "Collect your ticket",
              value: "Find My Ticket → QR pass",
              accent: "#4285F4",
              delay: 0.24,
            },
            {
              icon: Clock,
              label: "Reach on time",
              value: "Sharp 2:00 PM",
              accent: "#FBBC04",
              delay: 0.32,
            },
            {
              icon: MapPin,
              label: "Where",
              value: "C Block Activity Room",
              accent: "#34A853",
              delay: 0.4,
            },
          ].map((chip) => {
            const Icon = chip.icon;
            return (
              <motion.div
                key={chip.label}
                initial={{ opacity: 0, y: 12, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ ...SPRING, delay: chip.delay }}
                whileHover={{ y: -3 }}
                className="p-3 sm:p-3.5 rounded-xl border-2 border-black dark:border-white/70 bg-white dark:bg-zinc-800 shadow-[3px_3px_0px_0px_#000] dark:shadow-[3px_3px_0px_0px_rgba(255,255,255,0.5)] flex items-start gap-2.5"
              >
                <span
                  className="flex-shrink-0 w-8 h-8 rounded-lg border-2 border-black flex items-center justify-center"
                  style={{ backgroundColor: `${chip.accent}22`, color: chip.accent }}
                >
                  <Icon className="w-4 h-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[10px] font-mono font-black uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    {chip.label}
                  </span>
                  <span className="block text-xs sm:text-sm font-bold text-black dark:text-white mt-0.5">
                    {chip.value}
                  </span>
                </span>
              </motion.div>
            );
          })}
        </div>

        {/* Footer hype line */}
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.55, duration: 0.5 }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border-[1.5px] border-black bg-[#FFE600] text-black text-xs sm:text-sm font-mono font-black uppercase shadow-[2px_2px_0px_0px_#000]"
        >
          <PartyPopper className="w-3.5 h-3.5" />
          <span>Let&apos;s build. Let&apos;s win. See you there.</span>
        </motion.p>
      </div>
    </section>
  );
}
