import { NextResponse } from "next/server";
import { getDb } from "@/lib/mongodb";
import { RunDevSquad } from "@/lib/rundev-types";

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
    const squad = await db
      .collection<RunDevSquad>("rundev_squads")
      .findOne(
        {
          eventId,
          $or: [
            { "members.email": queryLower },
            { "members.name": { $regex: `^${escaped}$`, $options: "i" } },
          ],
        },
        { projection: { _id: 0 } }
      );

    if (!squad) {
      return NextResponse.json(
        {
          success: false,
          message: "No squad found for this name or email yet. Squads may still be pending allotment.",
        },
        { status: 404 }
      );
    }

    const member = squad.members.find(
      (m) =>
        (m.email || "").toLowerCase() === queryLower ||
        (m.name || "").toLowerCase() === queryLower
    );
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
