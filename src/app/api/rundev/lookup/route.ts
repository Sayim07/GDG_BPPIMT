import { NextResponse } from "next/server";
import { getDb } from "@/lib/mongodb";
import type { RunDevSquad, RunDevTicketLookup } from "@/lib/rundev-types";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const eventId = searchParams.get("eventId")?.trim();
  const query = (searchParams.get("q") || searchParams.get("email") || "").trim();

  if (!eventId || !query) {
    return NextResponse.json(
      { success: false, message: "eventId and name or email are required." },
      { status: 400 }
    );
  }

  try {
    const db = await getDb();
    const queryLower = query.toLowerCase();
    const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const field = query.includes("@") ? "email" : "name";
    const squads = await db
      .collection<RunDevSquad>("rundev_squads")
      .find(
        {
          eventId,
          [`members.${field}`]: { $regex: `^${escaped}$`, $options: "i" },
        },
        { projection: { _id: 0 } }
      )
      .limit(2)
      .toArray();
    const [squad] = squads;
    const members = squad?.members.filter((member) => member[field]?.toLowerCase() === queryLower);

    if (squads.length > 1 || (members && members.length > 1)) {
      return NextResponse.json(
        {
          success: false,
          message: field === "name"
            ? "More than one participant has this name. Please use your registered email."
            : "More than one registration matches this email. Please contact the organizer.",
        },
        { status: 409 }
      );
    }

    const member = members?.[0];
    if (!squad || !member) {
      return NextResponse.json(
        {
          success: false,
          message: "No squad found for this name or email yet. Squads may still be pending allotment.",
        },
        { status: 404 }
      );
    }

    const ticketId = typeof member.ticketId === "string" ? member.ticketId.trim() : "";
    if (!ticketId || !squad.teamCode?.trim()) {
      return NextResponse.json(
        { success: false, message: "Ticket details are incomplete. Please contact the organizer." },
        { status: 409 }
      );
    }

    return NextResponse.json<RunDevTicketLookup>({
      success: true,
      squad: {
        squadId: squad.squadId,
        teamCode: squad.teamCode,
        teamName: squad.teamName,
        attended: squad.attended,
        members: squad.members.map((m) => ({
          name: m.name,
          isLaptopBringer: m.isLaptopBringer,
        })),
      },
      member: { name: member.name, ticketId },
    });
  } catch (err) {
    return NextResponse.json(
      { success: false, message: err instanceof Error ? err.message : "Lookup failed" },
      { status: 500 }
    );
  }
}
