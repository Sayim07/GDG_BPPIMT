import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getAdminSession, isSameOriginRequest } from "@/lib/admin-auth";
import { getMergedRsvps } from "@/lib/admin-store";
import { getDb } from "@/lib/mongodb";
import { RunDevMember, RunDevSquad } from "@/lib/rundev-types";

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function isLaptopYes(val: unknown): boolean {
  if (typeof val === "boolean") return val;
  if (typeof val === "string") {
    const normalized = val.trim().toLowerCase();
    return normalized === "yes" || normalized.startsWith("yes") || normalized === "true" || normalized === "1";
  }
  return false;
}

export async function GET(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const eventId = searchParams.get("eventId")?.trim();
  if (!eventId) {
    return NextResponse.json({ success: false, message: "eventId is required" }, { status: 400 });
  }

  try {
    const db = await getDb();
    const squads = await db
      .collection<RunDevSquad>("rundev_squads")
      .find({ eventId }, { projection: { _id: 0 } })
      .sort({ createdAt: 1, squadId: 1 })
      .toArray();
    return NextResponse.json({ success: true, squads });
  } catch (err) {
    return NextResponse.json(
      { success: false, message: err instanceof Error ? err.message : "Failed to load squads" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
  }
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ success: false, message: "Invalid origin" }, { status: 403 });
  }

  let body: { eventId?: string; laptopFieldId?: string; includeTest?: boolean };
  try {
    body = (await request.json()) as {
      eventId?: string;
      laptopFieldId?: string;
      includeTest?: boolean;
    };
  } catch {
    return NextResponse.json({ success: false, message: "Invalid JSON" }, { status: 400 });
  }

  const eventId = typeof body.eventId === "string" ? body.eventId.trim() : "";
  const laptopFieldId =
    typeof body.laptopFieldId === "string" && body.laptopFieldId.trim()
      ? body.laptopFieldId.trim()
      : "laptop_bringer";
  const includeTest = Boolean(body.includeTest);

  if (!eventId) {
    return NextResponse.json({ success: false, message: "eventId is required" }, { status: 400 });
  }

  const allRsvps = await getMergedRsvps();
  const seenEmails = new Set<string>();
  const eventRsvps = allRsvps.filter((r) => {
    if (r.eventId !== eventId) return false;
    if (!includeTest && r.isTest) return false;
    const emailKey = r.email.trim().toLowerCase();
    if (seenEmails.has(emailKey)) return false;
    seenEmails.add(emailKey);
    return true;
  });

  if (eventRsvps.length === 0) {
    return NextResponse.json(
      {
        success: false,
        message: includeTest
          ? "No registrations found for this event."
          : "No live (non-test) registrations found. Enable 'Include Test RSVPs' to test with preview entries.",
      },
      { status: 400 }
    );
  }

  const bringers: RunDevMember[] = [];
  const others: RunDevMember[] = [];

  for (const r of eventRsvps) {
    const resp = r.responses || {};
    const laptopVal =
      resp[laptopFieldId] ??
      resp.laptop_bringer ??
      resp.laptop ??
      resp.has_laptop ??
      false;
    const isBringer = isLaptopYes(laptopVal);
    const member: RunDevMember = {
      ticketId: r.ticketId,
      name: r.name,
      email: r.email,
      isLaptopBringer: isBringer,
    };
    if (isBringer) {
      bringers.push(member);
    } else {
      others.push(member);
    }
  }

  const shuffledBringers = shuffleArray(bringers);
  const shuffledOthers = shuffleArray(others);

  const squads: RunDevSquad[] = [];
  const now = new Date().toISOString();
  let squadNum = 1;

  // Pair 1 Laptop Bringer + up to 3 teammates per squad of 4
  while (shuffledBringers.length > 0 || shuffledOthers.length > 0) {
    const members: RunDevMember[] = [];
    if (shuffledBringers.length > 0) {
      members.push(shuffledBringers.shift()!);
    }
    while (members.length < 4 && shuffledOthers.length > 0) {
      members.push(shuffledOthers.shift()!);
    }
    while (members.length < 4 && shuffledBringers.length > 0) {
      members.push(shuffledBringers.shift()!);
    }

    const codeSuffix = crypto.randomBytes(2).toString("hex").toUpperCase();
    squads.push({
      squadId: `squad-${String(squadNum).padStart(2, "0")}`,
      teamCode: `RUN-${codeSuffix}`,
      teamName: `Squad ${String(squadNum).padStart(2, "0")}`,
      eventId,
      members,
      attended: false,
      createdAt: now,
    });
    squadNum += 1;
  }

  const db = await getDb();
  const col = db.collection<RunDevSquad>("rundev_squads");
  await col.deleteMany({ eventId });
  if (squads.length > 0) {
    await col.insertMany(squads);
  }

  return NextResponse.json({
    success: true,
    squads,
    stats: {
      totalParticipants: eventRsvps.length,
      laptopBringers: bringers.length,
      totalSquads: squads.length,
    },
  });
}

export async function PATCH(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
  }
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ success: false, message: "Invalid origin" }, { status: 403 });
  }

  let body: { eventId?: string; teamCode?: string; attended?: boolean };
  try {
    body = (await request.json()) as { eventId?: string; teamCode?: string; attended?: boolean };
  } catch {
    return NextResponse.json({ success: false, message: "Invalid JSON" }, { status: 400 });
  }

  const eventId = typeof body.eventId === "string" ? body.eventId.trim() : "";
  const teamCode = typeof body.teamCode === "string" ? body.teamCode.trim().toUpperCase() : "";
  const attended = Boolean(body.attended);

  if (!eventId || !teamCode) {
    return NextResponse.json(
      { success: false, message: "eventId and teamCode are required" },
      { status: 400 }
    );
  }

  const db = await getDb();
  const result = await db.collection<RunDevSquad>("rundev_squads").findOneAndUpdate(
    { eventId, teamCode },
    {
      $set: {
        attended,
        checkedInAt: attended ? new Date().toISOString() : undefined,
      },
    },
    { returnDocument: "after", projection: { _id: 0 } }
  );

  if (!result) {
    return NextResponse.json({ success: false, message: "Squad not found" }, { status: 404 });
  }

  return NextResponse.json({ success: true, squad: result });
}
