import type { Metadata } from "next";
import Link from "next/link";
import { Clock, Users } from "lucide-react";
import { GridBackground } from "@/components/ui/grid-background";

export const metadata: Metadata = {
  title: "Profile Coming Soon | GDG on Campus BPPIMT",
  description: "Team member social profile links are currently being updated by GDG on Campus BPPIMT.",
};

export default function ProfilePendingPage() {
  return (
    <div className="relative w-full min-h-screen py-16 flex items-center justify-center bg-[#F5EEDB] dark:bg-[#181714] transition-colors overflow-hidden px-4">
      {/* Animated Warm Paper Grid Background */}
      <GridBackground variant="warm-paper" />

      {/* Main Content Card */}
      <div className="relative z-10 w-full max-w-lg p-8 sm:p-10 rounded-2xl bg-white dark:bg-zinc-900 border-2 border-black dark:border-white/20 shadow-[6px_6px_0px_0px_#000] dark:shadow-[6px_6px_0px_0px_rgba(255,255,255,0.2)] text-center">
        {/* Clean Icon Stamp */}
        <div className="mx-auto w-16 h-16 rounded-xl border-2 border-black bg-[#E8F0FE] dark:bg-blue-950 text-[#1967D2] dark:text-[#8ab4f8] flex items-center justify-center mb-5 shadow-[3px_3px_0px_0px_#000]">
          <Clock className="w-8 h-8 text-[#1967D2] dark:text-[#8ab4f8]" />
        </div>

        {/* Status Pill */}
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-mono font-bold uppercase tracking-wider text-black bg-[#FFE600] border-2 border-black shadow-[2px_2px_0px_0px_#000] mb-4">
          <span className="w-2 h-2 rounded-full bg-black inline-block" />
          <span>Profile Update in Progress</span>
        </div>

        {/* Title */}
        <h1 className="text-2xl sm:text-3xl font-heading font-black text-black dark:text-white tracking-tight mb-3">
          Profile Will Be Added Soon
        </h1>

        {/* Description */}
        <p className="text-sm sm:text-base text-zinc-700 dark:text-zinc-300 leading-relaxed mb-8">
          This team member&apos;s GitHub, LinkedIn, and social links are currently being verified and updated by the GDG on Campus leadership. Please check back soon!
        </p>

        {/* Action Button */}
        <div className="flex items-center justify-center">
          <Link
            href="/team"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-xs sm:text-sm font-mono font-bold uppercase tracking-wider text-white bg-[#4285F4] hover:bg-[#3367D6] border-2 border-black shadow-[3px_3px_0px_0px_#000] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition-transform cursor-pointer"
          >
            <Users className="w-4 h-4" />
            <span>Explore Full Team</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
