import { NextResponse } from "next/server";
import { getMergedPublicEvents } from "@/lib/admin-store";

export const dynamic = "force-dynamic";

export async function GET() {
  const merged = await getMergedPublicEvents();
  return NextResponse.json(merged);
}
