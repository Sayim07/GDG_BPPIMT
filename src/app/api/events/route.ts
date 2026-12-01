import { NextResponse } from "next/server";
import { getAllEvents } from "@/data/all-events";
import { readAdminStore } from "@/lib/admin-store";
import { AdminEvent } from "@/lib/admin-types";

export async function GET() {
  const store = readAdminStore();
  const staticEvents = getAllEvents();
  const customMap = new Map(store.events.map((e) => [e.id, e]));

  const merged: AdminEvent[] = [
    ...store.events.map(({ sheetUrl: _s, ...rest }) => rest),
    ...staticEvents.filter((e) => !customMap.has(e.id)),
  ];

  merged.sort((a, b) => {
    if (a.status !== b.status) {
      return a.status === "upcoming" ? -1 : 1;
    }
    const ta = new Date(a.date).getTime() || 0;
    const tb = new Date(b.date).getTime() || 0;
    return tb - ta;
  });

  return NextResponse.json(merged);
}
