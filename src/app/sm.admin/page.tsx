import type { Metadata } from "next";
import { GridBackground } from "@/components/ui/grid-background";
import { AdminClient } from "./admin-client";

export const metadata: Metadata = {
  title: "Organizer Console | GDG on Campus BPPIMT",
  description: "Private event management, RSVP form builder, Google Sheets sync, and QR attendance console.",
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
};

export default function AdminPage() {
  return (
    <main className="relative w-full min-h-[calc(100dvh-3.5rem)] sm:min-h-[calc(100dvh-4rem)] bg-[#F4F2EC] dark:bg-[#111318] text-zinc-900 dark:text-zinc-100 overflow-x-clip">
      <GridBackground variant="warm-paper" />
      <div className="relative z-10 w-full">
        <AdminClient />
      </div>
    </main>
  );
}
