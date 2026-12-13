import { NextResponse } from "next/server";
import { isSameOriginRequest } from "@/lib/admin-auth";
import { getSmTestRelaySession } from "@/lib/sm-testrelay-auth";
import {
  jumpRelayRound,
  readRelaySession,
  readRelayStatus,
  resetRelayTeam,
  startRelaySession,
  submitRelayRound,
} from "@/lib/rundev-relay-service";
import {
  SM_TESTRELAY_EVENT_ID,
  SM_TESTRELAY_TEAM_CODE,
  SM_TESTRELAY_TEAM_NAME,
} from "@/lib/rundev-testrelay";

export async function GET(request: Request) {
  const auth = await getSmTestRelaySession();
  if (!auth) {
    return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  if (searchParams.get("status") === "1") {
    const result = await readRelayStatus(SM_TESTRELAY_EVENT_ID);
    return NextResponse.json(result.body, {
      status: result.status,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const result = await readRelaySession(SM_TESTRELAY_EVENT_ID, SM_TESTRELAY_TEAM_CODE);
  return NextResponse.json(result.body, { status: result.status });
}

export async function POST(request: Request) {
  const auth = await getSmTestRelaySession();
  if (!auth) {
    return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
  }
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ success: false, message: "Forbidden origin" }, { status: 403 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ success: false, message: "Invalid JSON" }, { status: 400 });
  }

  const action = typeof body.action === "string" ? body.action.trim() : "";
  const eventId = SM_TESTRELAY_EVENT_ID;
  const teamCode = SM_TESTRELAY_TEAM_CODE;

  if (action === "start") {
    const result = await startRelaySession(eventId, teamCode, {
      allowBeforeStart: true,
      allowWithoutCheckIn: true,
      fallbackTeamName: SM_TESTRELAY_TEAM_NAME,
    });
    return NextResponse.json(result.body, { status: result.status });
  }

  if (action === "submitRound") {
    const result = await submitRelayRound(eventId, teamCode, Number(body.round), body);
    return NextResponse.json(result.body, { status: result.status });
  }

  if (action === "reset") {
    const result = await resetRelayTeam(eventId, teamCode);
    return NextResponse.json(result.body, { status: result.status });
  }

  if (action === "jump") {
    const result = await jumpRelayRound(eventId, teamCode, Number(body.round));
    return NextResponse.json(result.body, { status: result.status });
  }

  return NextResponse.json({ success: false, message: "Unsupported action" }, { status: 400 });
}
