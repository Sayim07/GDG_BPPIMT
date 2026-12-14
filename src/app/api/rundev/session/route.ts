import { NextResponse } from "next/server";
import {
  normalizeTeamKey,
  readRelaySession,
  readRelayStatus,
  startRelaySession,
  submitRelayRound,
} from "@/lib/rundev-relay-service";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const eventId = searchParams.get("eventId")?.trim();
  const teamCode = normalizeTeamKey(searchParams.get("teamCode"));

  if (eventId && searchParams.get("status") === "1") {
    const result = await readRelayStatus(eventId);
    return NextResponse.json(result.body, {
      status: result.status,
      headers: { "Cache-Control": "no-store" },
    });
  }

  if (!eventId || !teamCode) {
    return NextResponse.json(
      { success: false, message: "eventId and teamCode are required." },
      { status: 400 }
    );
  }

  const result = await readRelaySession(eventId, teamCode);
  return NextResponse.json(result.body, { status: result.status });
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ success: false, message: "Invalid JSON" }, { status: 400 });
  }

  const action = typeof body.action === "string" ? body.action.trim() : "";
  const eventId = typeof body.eventId === "string" ? body.eventId.trim() : "";
  const teamCode = normalizeTeamKey(typeof body.teamCode === "string" ? body.teamCode : "");

  if (!eventId || !teamCode) {
    return NextResponse.json(
      { success: false, message: "eventId and teamCode are required." },
      { status: 400 }
    );
  }

  if (action === "start") {
    const result = await startRelaySession(eventId, teamCode);
    return NextResponse.json(result.body, { status: result.status });
  }

  if (action === "submitRound") {
    const result = await submitRelayRound(eventId, teamCode, Number(body.round), body);
    return NextResponse.json(result.body, { status: result.status });
  }

  return NextResponse.json({ success: false, message: "Unsupported action" }, { status: 400 });
}
