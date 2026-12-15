import { NextResponse } from "next/server";
import {
  normalizeTeamKey,
  readRelaySession,
  readRelayStatus,
  startRelaySession,
  submitRelayRound,
  type RelayServiceResult,
} from "@/lib/rundev-relay-service";

/** Never let an unexpected failure surface as a raw 500 to a student. */
async function safeRun(
  handler: () => Promise<RelayServiceResult>,
  friendlyMessage: string
): Promise<RelayServiceResult> {
  try {
    return await handler();
  } catch (error) {
    console.error("[api/rundev/session] unexpected failure:", error);
    return { status: 503, body: { success: false, message: friendlyMessage } };
  }
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const eventId = searchParams.get("eventId")?.trim();
  const teamCode = normalizeTeamKey(searchParams.get("teamCode"));

  if (eventId && searchParams.get("status") === "1") {
    const result = await safeRun(
      () => readRelayStatus(eventId),
      "We could not check the relay status right now. Please wait a moment and refresh the page."
    );
    return NextResponse.json(result.body, {
      status: result.status,
      headers: { "Cache-Control": "no-store" },
    });
  }

  if (!eventId || !teamCode) {
    return NextResponse.json(
      {
        success: false,
        message: "Please enter your team name to continue.",
      },
      { status: 400 }
    );
  }

  const result = await safeRun(
    () => readRelaySession(eventId, teamCode),
    "We could not load your relay right now. Please refresh the page and try again."
  );
  return NextResponse.json(result.body, { status: result.status });
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { success: false, message: "Something went wrong with that request. Please try again." },
      { status: 400 }
    );
  }

  const action = typeof body.action === "string" ? body.action.trim() : "";
  const eventId = typeof body.eventId === "string" ? body.eventId.trim() : "";
  const teamCode = normalizeTeamKey(typeof body.teamCode === "string" ? body.teamCode : "");

  if (!eventId || !teamCode) {
    return NextResponse.json(
      {
        success: false,
        message: "Please enter your team name to continue.",
      },
      { status: 400 }
    );
  }

  if (action === "start") {
    const result = await safeRun(
      () => startRelaySession(eventId, teamCode),
      "We could not start your relay right now. Please wait a moment and try again."
    );
    return NextResponse.json(result.body, { status: result.status });
  }

  if (action === "submitRound") {
    const result = await safeRun(
      () => submitRelayRound(eventId, teamCode, Number(body.round), body),
      "We could not save your answer right now. Your work is safe — please try submitting again in a moment."
    );
    return NextResponse.json(result.body, { status: result.status });
  }

  return NextResponse.json(
    { success: false, message: "That action is not available right now." },
    { status: 400 }
  );
}
