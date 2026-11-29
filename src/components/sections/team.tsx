"use client";

import React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import teamData from "@/data/team.json";
import { TeamMember } from "@/types/schema";
import { DepthCarousel } from "@/components/ui/depth-carousel";
import { FoldText } from "@/components/ui/fold-text";

export function Team() {
  const members = (teamData as TeamMember[]) || [];

  // 3 On-Campus Organizers
  const organizers = members.filter((m) => m.category === "organizer");
  // 6 Domain Leads
  const leads = members.filter((m) => m.category === "lead");

  // Items for 3D Depth Carousel: Organizers + Leads
  const carouselItems = [...organizers, ...leads].map((m) => ({
    name: m.name,
    role: m.role,
    domain: m.domain,
    category: m.category,
    badgeColor: m.badgeColor,
    bio: m.bio,
    image: m.avatarUrl,
  }));

  return (
    <section
      id="team"
      className="relative w-full py-20 sm:py-28 px-4 sm:px-6 lg:px-8 bg-surface-page transition-colors overflow-hidden"
    >
      {/* Subtle vertical + radial fade background */}
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-surface-page via-slate-100/80 to-surface-page dark:from-surface-page dark:via-zinc-900/60 dark:to-surface-page"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(66,133,244,0.06)_0%,transparent_68%)] dark:bg-[radial-gradient(ellipse_at_center,rgba(66,133,244,0.08)_0%,transparent_68%)]"
        aria-hidden="true"
      />

      <div className="relative z-10 max-w-6xl mx-auto w-full">
        {/* Section Header */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.35 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="text-center mb-10 sm:mb-12"
        >
          <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-widest text-text-tertiary">
            Leadership Roster
          </p>
          <h2 className="font-heading font-bold text-text-primary tracking-tight mt-1.5 text-3xl sm:text-4xl lg:text-5xl">
            <FoldText
              text="Organizers & Leads"
              trigger="scroll"
              foldStyle="paper"
              hinge="top"
              hoverRefold={true}
              duration={0.65}
              stagger={0.035}
            />
          </h2>
          <p className="text-xs sm:text-sm text-text-secondary mt-2 max-w-xl mx-auto leading-relaxed">
            The official student team driving Google Developer Groups on Campus at B.P. Poddar Institute of Management and Technology
          </p>
        </motion.div>

        {/* 3D Depth Carousel for Organizers & Leads */}
        <div className="w-full flex flex-col items-center">
          <motion.div
            initial={{ opacity: 0, y: 28, scale: 0.97 }}
            whileInView={{ opacity: 1, y: 0, scale: 1 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-4xl"
          >
            <DepthCarousel
              items={carouselItems}
              cardWidth={270}
              cardHeight={340}
              depth={160}
              spread={70}
              tilt={14}
              visibleCards={3}
              autoplay={true}
              autoplayDelay={4200}
              duration={420}
              showIndicators={false}
              className="h-[385px] sm:h-[415px]"
            />
          </motion.div>

          {/* View Full Team CTA Button */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.4 }}
            transition={{ duration: 0.45, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
            className="mt-5 sm:mt-7 pb-2 text-center z-20"
          >
            <Link
              href="/team"
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full bg-primary text-white hover:bg-primary-hover font-semibold text-xs sm:text-sm shadow-md hover:shadow-lg hover:scale-105 active:scale-95 transition-all"
            >
              <span>View Full Team</span>
              <ArrowUpRight className="w-4 h-4" />
            </Link>
          </motion.div>
        </div>
      </div>
    </section>
  );
}

export default Team;
