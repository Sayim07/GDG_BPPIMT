import { NextResponse } from "next/server";
import { getAdminSession, isSameOriginRequest } from "@/lib/admin-auth";
import { getMergedRsvps, readAdminStore, syncToGoogleSheet, writeAdminStore } from "@/lib/admin-store";
import { getDb } from "@/lib/mongodb";

function extractTicketId(raw: string): { lookup: string; teamCode?: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { lookup: "" };
  if (trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed) as {
        ticketId?: string;
        id?: string;
        email?: string;
        teamCode?: string;
      };
      const teamCode = typeof parsed.teamCode === "string" ? parsed.teamCode.trim() : undefined;
      if (typeof parsed.ticketId === "string" && parsed.ticketId.trim()) {
        return { lookup: parsed.ticketId.trim(), teamCode };
      }
      if (typeof parsed.id === "string" && parsed.id.trim()) {
        return { lookup: parsed.id.trim(), teamCode };
      }
      if (typeof parsed.email === "string" && parsed.email.trim()) {
        return { lookup: parsed.email.trim(), teamCode };
      }
    } catch {
      // Not JSON, fall through
    }
  }
  return { lookup: trimmed };
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ success: false, message: "Forbidden origin" }, { status: 403 });
  }
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ success: false, message: "Invalid JSON" }, { status: 400 });
  }

  const rawCode = typeof body.code === "string" ? body.code : typeof body.ticketId === "string" ? body.ticketId : "";
  const { lookup: ticketId, teamCode } = extractTicketId(rawCode);
  const eventId = typeof body.eventId === "string" ? body.eventId.trim() : "";

  if (!ticketId || ticketId.length > 160) {
    return NextResponse.json(
      { success: false, code: "INVALID_QR", message: "Invalid or empty QR / Ticket ID." },
      { status: 400 }
    );
  }

  const store = readAdminStore();
  const allRsvps = await getMergedRsvps();
  const idx = allRsvps.findIndex((r) => {
    if (eventId && r.eventId !== eventId) return false;
    return (
      r.ticketId.toLowerCase() === ticketId.toLowerCase() ||
      r.email.toLowerCase() === ticketId.toLowerCase()
    );
  });

  if (idx < 0) {
    return NextResponse.json(
      {
        success: false,
        code: "NOT_FOUND",
        message: `No registration found for "${ticketId}".`,
      },
      { status: 404 }
    );
  }

  const record = { ...allRsvps[idx] };
  if (record.attended) {
    return NextResponse.json({
      success: true,
      alreadyCheckedIn: true,
      rsvp: record,
      message: `${record.name} is already checked in (by ${record.checkedInBy || "Admin"}).`,
    });
  }

  const nowIso = new Date().toISOString();
  record.attended = true;
  record.checkedInAt = nowIso;
  record.checkedInBy = session.name;
  allRsvps[idx] = record;
  store.rsvps = allRsvps;
  writeAdminStore(store);

  const sheetSync = await syncToGoogleSheet(store.config.appsScriptUrl, {
    action: "markAttendance",
    ticketId: record.ticketId,
    checkedInAt: nowIso,
    checkedInBy: session.name,
  });

  // Persist attendance directly to MongoDB rsvps + rundev_squads
  try {
    const db = await getDb();
    await db.collection("rsvps").updateOne(
      { ticketId: record.ticketId },
      { $set: { attended: true, checkedInAt: nowIso, checkedInBy: session.name } }
    );
    const squadFilter = teamCode
      ? { eventId: record.eventId, teamCode }
      : { eventId: record.eventId, "members.email": record.email.trim().toLowerCase() };
    await db
      .collection("rundev_squads")
      .updateOne(squadFilter, { $set: { attended: true, checkedInAt: nowIso } });
  } catch {
    // Non-fatal if MongoDB is unavailable
  }

  return NextResponse.json({
    success: true,
    alreadyCheckedIn: false,
    rsvp: record,
    sheetSynced: sheetSync.synced,
    message: `Attendance marked for ${record.name}!`,
  });
}
