import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getAdminSession, isSameOriginRequest } from "@/lib/admin-auth";
import {
  addRsvpSubmission,
  deleteRsvpSubmission,
  getMergedEventById,
  getMergedRsvps,
  readAdminStore,
  syncToGoogleSheet,
  writeAdminStore,
} from "@/lib/admin-store";
import { RsvpSubmission } from "@/lib/admin-types";
import { getEventRegistrationState, isRunDevTicketPhase } from "@/lib/rundev-competition";

interface RsvpRateEntry {
  count: number;
  resetAt: number;
}
const rsvpRateMap = new Map<string, RsvpRateEntry>();

function getClientIp(request: Request): string {
  const vercelIp = request.headers.get("x-vercel-forwarded-for");
  if (vercelIp) return vercelIp.split(",").pop()?.trim() || "127.0.0.1";
  const realIp = request.headers.get("x-real-ip");
  if (realIp) return realIp.trim();
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const last = forwarded.split(",").pop()?.trim();
    if (last) return last;
  }
  return "127.0.0.1";
}

function checkRsvpRateLimit(ip: string, limit = 15, windowMs = 60_000) {
  const now = Date.now();
  const existing = rsvpRateMap.get(ip);
  if (!existing || existing.resetAt <= now) {
    rsvpRateMap.set(ip, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (existing.count >= limit) return false;
  existing.count += 1;
  return true;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const eventId = searchParams.get("eventId")?.trim();
  const publicStats = searchParams.get("publicStats") === "1";

  if (publicStats && eventId) {
    const [allRsvps, event] = await Promise.all([getMergedRsvps(), getMergedEventById(eventId)]);
    const count = allRsvps.filter((r) => r.eventId === (event?.id ?? eventId) && !r.isTest).length;
    const displayCap = event?.displayCap ?? null;
    const seatsRemaining =
      displayCap !== null ? Math.max(0, displayCap - count) : null;
    return NextResponse.json({
      success: true,
      count,
      displayCap,
      seatsRemaining,
      isFull: event?.hardCap ? count >= event.hardCap : false,
    });
  }

  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
  }

  const allRsvps = await getMergedRsvps();

  const rsvps = eventId
    ? allRsvps.filter((r) => r.eventId === eventId)
    : allRsvps;

  return NextResponse.json({ success: true, rsvps });
}

export async function POST(request: Request) {
  const ip = getClientIp(request);
  if (!checkRsvpRateLimit(ip)) {
    return NextResponse.json(
      {
        success: false,
        message: "Too many RSVP submissions. Please wait a minute and try again.",
      },
      { status: 429 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ success: false, message: "Invalid JSON" }, { status: 400 });
  }

  const requestedEventId = typeof body.eventId === "string" ? body.eventId.trim().slice(0, 80) : "";
  const eventTitle =
    typeof body.eventTitle === "string"
      ? body.eventTitle.trim().slice(0, 160)
      : "GDG On Campus BPPIMT Event";
  const responses =
    body.responses && typeof body.responses === "object"
      ? (body.responses as Record<string, string | boolean>)
      : {};
  const isTest = body.isTest === true;
  if (isTest && (!isSameOriginRequest(request) || !(await getAdminSession()))) {
    return NextResponse.json({ success: false, message: "Admin preview requires sign-in." }, { status: 401 });
  }

  if (!requestedEventId) {
    return NextResponse.json(
      { success: false, message: "Event ID is required." },
      { status: 400 }
    );
  }

  // Extract name and email cleanly from responses or top-level
  const rawName =
    typeof body.name === "string" && body.name.trim()
      ? body.name.trim()
      : typeof responses.full_name === "string"
      ? responses.full_name.trim()
      : typeof responses.name === "string"
      ? responses.name.trim()
      : "";

  const rawEmail =
    typeof body.email === "string" && body.email.trim()
      ? body.email.trim()
      : typeof responses.email === "string"
      ? responses.email.trim()
      : "";

  if (!rawName || rawName.length > 100) {
    return NextResponse.json(
      { success: false, message: "Full name is required (max 100 chars)." },
      { status: 400 }
    );
  }

  if (!rawEmail || !rawEmail.includes("@") || rawEmail.length > 120) {
    return NextResponse.json(
      { success: false, message: "A valid email address is required." },
      { status: 400 }
    );
  }

  let event;
  try {
    event = await getMergedEventById(requestedEventId, true);
  } catch {
    return NextResponse.json(
      { success: false, message: "Could not verify registration availability. Try again." },
      { status: 503 }
    );
  }
  if (!event) {
    return NextResponse.json({ success: false, message: "Event not found." }, { status: 404 });
  }

  const eventId = event.id;
  const allRsvps = !isTest && event.hardCap ? await getMergedRsvps() : [];
  const registration = getEventRegistrationState(event, Date.now());
  if ((!isTest && registration.status !== "open") || isRunDevTicketPhase(event)) {
    const message = registration.status === "scheduled"
      ? "Registration has not opened yet."
      : registration.status === "closed"
        ? "Registration is closed."
        : "Registration has ended. Use the event page to find your squad and QR ticket.";
    return NextResponse.json({ success: false, message }, { status: 409 });
  }

  if (!isTest && event.hardCap && allRsvps.filter((r) => r.eventId === eventId && !r.isTest).length >= event.hardCap) {
    return NextResponse.json({ success: false, message: "Registrations are full." }, { status: 409 });
  }

  // Sanitize response values
  const cleanResponses: Record<string, string | boolean> = {};
  for (const [k, v] of Object.entries(responses)) {
    const key = k.slice(0, 60);
    if (typeof v === "boolean") {
      cleanResponses[key] = v;
    } else if (typeof v === "string") {
      cleanResponses[key] = v.trim().slice(0, 500);
    }
  }

  const randomSuffix = crypto.randomBytes(3).toString("hex").toUpperCase();
  const ticketId = `GDG-RSVP-${randomSuffix}`;

  const submission: RsvpSubmission = {
    ticketId,
    eventId,
    eventTitle,
    name: rawName,
    email: rawEmail.toLowerCase(),
    responses: cleanResponses,
    attended: false,
    submittedAt: new Date().toISOString(),
    isTest,
  };

  addRsvpSubmission(submission);

  const store = readAdminStore();
  const sheetSync = await syncToGoogleSheet(store.config.appsScriptUrl, {
    action: "addRsvp",
    rsvp: submission,
  });

  return NextResponse.json({
    success: true,
    rsvp: submission,
    registrationOnly: event.rsvpPhase === "registration",
    sheetSynced: sheetSync.synced,
  });
}

export async function DELETE(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ success: false, message: "Forbidden origin" }, { status: 403 });
  }
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const ticketId = searchParams.get("ticketId")?.trim();
  const clearTest = searchParams.get("clearTest") === "true";

  const store = readAdminStore();

  if (clearTest) {
    const testTickets = store.rsvps.filter((r) => r.isTest).map((r) => r.ticketId);
    store.rsvps = store.rsvps.filter((r) => !r.isTest);
    writeAdminStore(store);

    for (const id of testTickets) {
      await syncToGoogleSheet(store.config.appsScriptUrl, {
        action: "deleteRsvp",
        ticketId: id,
      });
    }

    return NextResponse.json({
      success: true,
      removedCount: testTickets.length,
      rsvps: store.rsvps,
    });
  }

  if (!ticketId) {
    return NextResponse.json(
      { success: false, message: "ticketId is required" },
      { status: 400 }
    );
  }

  const rsvps = deleteRsvpSubmission(ticketId);
  const sheetSync = await syncToGoogleSheet(store.config.appsScriptUrl, {
    action: "deleteRsvp",
    ticketId,
  });

  return NextResponse.json({
    success: true,
    rsvps,
    sheetSynced: sheetSync.synced,
  });
}
