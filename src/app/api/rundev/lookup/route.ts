import { NextResponse } from "next/server";
import { getDb } from "@/lib/mongodb";
import { RunDevSquad } from "@/lib/rundev-types";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const eventId = searchParams.get("eventId")?.trim();
  const email = searchParams.get("email")?.trim().toLowerCase();

  if (!eventId || !email) {
    return NextResponse.json(
      { success: false, message: "eventId and email are required." },
      { status: 400 }
    );
  }

  try {
    const db = await getDb();
    const squad = await db
      .collection<RunDevSquad>("rundev_squads")
      .findOne(
        { eventId, "members.email": email },
        { projection: { _id: 0 } }
      );

    if (!squad) {
      return NextResponse.json(
        {
          success: false,
          message: "No squad found for this email yet. Squads may still be pending allotment.",
        },
        { status: 404 }
      );
    }

    const member = squad.members.find((m) => m.email.toLowerCase() === email);
    return NextResponse.json({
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
      member,
    });
  } catch (err) {
    return NextResponse.json(
      { success: false, message: err instanceof Error ? err.message : "Lookup failed" },
      { status: 500 }
    );
  }
}
