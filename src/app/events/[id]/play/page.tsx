"use client";

import { use } from "react";
import { GridBackground } from "@/components/ui/grid-background";
import { RelayPortal } from "@/components/sections/relay-portal";

export default function RunDevPlayPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: eventId } = use(params);

  return (
    <div className="relative w-full min-h-[calc(100dvh-3.5rem)] sm:min-h-[calc(100dvh-4rem)] py-6 sm:py-8 bg-surface-page transition-colors overflow-hidden">
      <GridBackground variant="default" />
      <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <RelayPortal eventId={eventId} mode="student" />
      </div>
    </div>
  );
}
