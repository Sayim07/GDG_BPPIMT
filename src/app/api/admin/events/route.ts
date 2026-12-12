import { NextResponse } from "next/server";
import { getAllEvents } from "@/data/all-events";
import { getAdminSession, isSameOriginRequest } from "@/lib/admin-auth";
import {
  getMergedCustomEvents,
  getMergedEventById,
  isValidAppsScriptUrl,
  isValidGoogleSheetUrl,
  readAdminStore,
  saveEventSettings,
  updateAdminConfig,
  type EventSettingsChanges,
} from "@/lib/admin-store";
import { AdminEvent, DEFAULT_RSVP_FIELDS, EVENT_SCHEDULE_FIELDS } from "@/lib/admin-types";

async function getMergedEvents(): Promise<AdminEvent[]> {
  const customEvents = await getMergedCustomEvents();
  const customMap = new Map(customEvents.map((e) => [e.id, e]));
  const staticEvents: AdminEvent[] = getAllEvents().map((e) => ({
    ...e,
    rsvpFields: e.rsvpFields || DEFAULT_RSVP_FIELDS,
    isCustom: false,
  }));

  const merged: AdminEvent[] = [
    ...customEvents,
    ...staticEvents.filter((e) => !customMap.has(e.id)),
  ];

  merged.sort((a, b) => {
    if (a.status !== b.status) {
      return a.status === "upcoming" ? -1 : 1;
    }
    const ta = new Date(a.date).getTime() || 0;
    const tb = new Date(b.date).getTime() || 0;
    return tb - ta;
  });

  return merged;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const isAdminQuery = searchParams.get("admin") === "1";

  const store = readAdminStore();
  const mergedEvents = await getMergedEvents();

  if (!isAdminQuery) {
    const safeEvents = mergedEvents.map(({ sheetUrl: _s, ...rest }) => rest);
    return NextResponse.json({ events: safeEvents });
  }

  return NextResponse.json({
    events: mergedEvents,
    config: store.config,
  });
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

  if (body.action === "saveConfig") {
    const appsScriptUrl = typeof body.appsScriptUrl === "string" ? body.appsScriptUrl.trim() : "";
    const googleSheetUrl = typeof body.googleSheetUrl === "string" ? body.googleSheetUrl.trim() : "";

    if (appsScriptUrl && !isValidAppsScriptUrl(appsScriptUrl)) {
      return NextResponse.json(
        {
          success: false,
          message: "Apps Script URL must start with https://script.google.com/",
        },
        { status: 400 }
      );
    }

    if (googleSheetUrl && !isValidGoogleSheetUrl(googleSheetUrl)) {
      return NextResponse.json(
        {
          success: false,
          message: "Google Sheet URL must start with https://docs.google.com/spreadsheets/",
        },
        { status: 400 }
      );
    }

    const updatedConfig = updateAdminConfig({ appsScriptUrl, googleSheetUrl });
    return NextResponse.json({ success: true, config: updatedConfig });
  }

  const eventId = typeof body.eventId === "string" ? body.eventId.trim() : "";
  if (!eventId) {
    return NextResponse.json({ success: false, message: "eventId is required" }, { status: 400 });
  }

  const changes: EventSettingsChanges = {};
  let syncSheet = false;
  switch (body.action) {
    case "updateSchedules": {
      for (const field of EVENT_SCHEDULE_FIELDS) {
        if (!(field in body)) continue;
        const value = body[field];
        const input = typeof value === "string" ? value.trim() : null;
        if (input === null || (input && !Number.isFinite(Date.parse(input)))) {
          return NextResponse.json(
            { success: false, message: "Enter a valid date and time for the schedule." },
            { status: 400 }
          );
        }
        changes[field] = input ? new Date(input).toISOString() : "";
      }
      if (Object.keys(changes).length === 0) {
        return NextResponse.json(
          { success: false, message: "No schedule changes were provided." },
          { status: 400 }
        );
      }
      // Setting a registration start schedule should arm it to open automatically unless explicitly paused later.
      if (changes.registrationStartAt) {
        changes.registrationPaused = false;
        changes.rsvpClosed = false;
        changes.rsvpEnabled = true;
      }
      break;
    }
    case "toggleCompetition":
      if (typeof body.competitionLive !== "boolean") {
        return NextResponse.json(
          { success: false, message: "A competition status is required." },
          { status: 400 }
        );
      }
      if (!process.env.MONGODB_URI) {
        return NextResponse.json(
          { success: false, message: "A database connection is required to save Run Dev settings." },
          { status: 503 }
        );
      }
      changes.competitionLive = body.competitionLive;
      break;
    case "toggleRsvp":
      changes.rsvpEnabled = Boolean(body.rsvpOpen);
      changes.rsvpClosed = !changes.rsvpEnabled;
      changes.registrationPaused = changes.rsvpClosed;
      syncSheet = true;
      break;
    case "toggleCert":
      changes.certificateAvailable = Boolean(body.certOpen);
      syncSheet = true;
      break;
    case "toggleVisibility":
      changes.hiddenOnSite = Boolean(body.hiddenOnSite);
      break;
    case "toggleRsvpPhase":
      changes.rsvpPhase = body.rsvpPhase === "rsvp_open" ? "rsvp_open" : "registration";
      break;
    default:
      return NextResponse.json({ success: false, message: "Unsupported event settings action." }, { status: 403 });
  }

  try {
    const base = await getMergedEventById(eventId, true);
    if (!base || (body.action === "toggleCompetition" && !base.isRunDev)) {
      return NextResponse.json({ success: false, message: "Event not found" }, { status: 404 });
    }
    const event = await saveEventSettings(base, changes, syncSheet);
    return NextResponse.json({ success: true, event });
  } catch (error) {
    console.error("Failed to save event settings", error);
    return NextResponse.json(
      { success: false, message: "Could not save event settings. Try again." },
      { status: 503 }
    );
  }
}

export async function DELETE() {
  return NextResponse.json(
    { success: false, message: "Events are managed in the codebase." },
    { status: 403 }
  );
}
