import type { Metadata } from "next";
import { GridBackground } from "@/components/ui/grid-background";
import { SmTestRelayClient } from "./testrelay-client";

export const metadata: Metadata = {
  title: "Relay test console | GDG on Campus BPPIMT",
  description: "Private console for rehearsing the four-round GDG Run Dev relay.",
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
};

export default function SmTestRelayPage() {
  return (
    <main className="relative w-full min-h-[calc(100dvh-3.5rem)] sm:min-h-[calc(100dvh-4rem)] bg-surface-page text-text-primary overflow-x-clip">
      <GridBackground variant="default" />
      <div className="relative z-10 w-full">
        <SmTestRelayClient />
      </div>
    </main>
  );
}
