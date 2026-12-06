import { NextResponse } from "next/server";
import { ALL_EVENTS } from "@/data/all-events";
import { getAdminSession, isSameOriginRequest } from "@/lib/admin-auth";
import {
  isValidAppsScriptUrl,
  isValidGoogleSheetUrl,
  readAdminStore,
  syncToGoogleSheet,
  updateAdminConfig,
  upsertCustomEvent,
} from "@/lib/admin-store";
import { AdminEvent, DEFAULT_RSVP_FIELDS } from "@/lib/admin-types";

function getMergedEvents(): AdminEvent[] {
  const store = readAdminStore();
  const customMap = new Map(store.events.map((e) => [e.id, e]));
  const staticEvents: AdminEvent[] = ALL_EVENTS.map((e) => ({
    ...e,
    rsvpFields: e.rsvpFields || DEFAULT_RSVP_FIELDS,
    isCustom: false,
  }));

  const merged: AdminEvent[] = [
    ...store.events,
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
  const mergedEvents = getMergedEvents();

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

  if (body.action === "toggleRsvp") {
    const eventId = typeof body.eventId === "string" ? body.eventId.trim() : "";
    const rsvpOpen = Boolean(body.rsvpOpen);
    if (!eventId) {
      return NextResponse.json({ success: false, message: "eventId is required" }, { status: 400 });
    }
    const store = readAdminStore();
    const existingCustom = store.events.find((e) => e.id === eventId);
    const existingStatic = ALL_EVENTS.find((e) => e.id === eventId);
    const base = existingCustom || existingStatic;
    if (!base) {
      return NextResponse.json({ success: false, message: "Event not found" }, { status: 404 });
    }
    const updated: AdminEvent = {
      ...base,
      rsvpFields: existingCustom?.rsvpFields || existingStatic?.rsvpFields || DEFAULT_RSVP_FIELDS,
      rsvpClosed: !rsvpOpen,
      rsvpEnabled: rsvpOpen,
      isCustom: Boolean(existingCustom?.isCustom),
    };
    const events = upsertCustomEvent(updated);
    void syncToGoogleSheet(store.config.appsScriptUrl, {
      action: "saveEvent",
      event: updated,
    });
    return NextResponse.json({ success: true, event: updated, events });
  }

  if (body.action === "toggleCert") {
    const eventId = typeof body.eventId === "string" ? body.eventId.trim() : "";
    const certOpen = Boolean(body.certOpen);
    if (!eventId) {
      return NextResponse.json({ success: false, message: "eventId is required" }, { status: 400 });
    }
    const store = readAdminStore();
    const existingCustom = store.events.find((e) => e.id === eventId);
    const existingStatic = ALL_EVENTS.find((e) => e.id === eventId);
    const base = existingCustom || existingStatic;
    if (!base) {
      return NextResponse.json({ success: false, message: "Event not found" }, { status: 404 });
    }
    const updated: AdminEvent = {
      ...base,
      rsvpFields: existingCustom?.rsvpFields || existingStatic?.rsvpFields || DEFAULT_RSVP_FIELDS,
      certificateAvailable: certOpen,
      isCustom: Boolean(existingCustom?.isCustom),
    };
    const events = upsertCustomEvent(updated);
    void syncToGoogleSheet(store.config.appsScriptUrl, {
      action: "saveEvent",
      event: updated,
    });
    return NextResponse.json({ success: true, event: updated, events });
  }

  if (body.action === "toggleVisibility") {
    const eventId = typeof body.eventId === "string" ? body.eventId.trim() : "";
    const hiddenOnSite = Boolean(body.hiddenOnSite);
    if (!eventId) {
      return NextResponse.json({ success: false, message: "eventId is required" }, { status: 400 });
    }
    const store = readAdminStore();
    const existingCustom = store.events.find((e) => e.id === eventId);
    const existingStatic = ALL_EVENTS.find((e) => e.id === eventId);
    const base = existingCustom || existingStatic;
    if (!base) {
      return NextResponse.json({ success: false, message: "Event not found" }, { status: 404 });
    }
    const updated: AdminEvent = {
      ...base,
      rsvpFields: existingCustom?.rsvpFields || existingStatic?.rsvpFields || DEFAULT_RSVP_FIELDS,
      hiddenOnSite,
      isCustom: Boolean(existingCustom?.isCustom),
    };
    const events = upsertCustomEvent(updated);
    return NextResponse.json({ success: true, event: updated, events });
  }

  if (body.action === "toggleRsvpPhase") {
    const eventId = typeof body.eventId === "string" ? body.eventId.trim() : "";
    const rsvpPhase = body.rsvpPhase === "rsvp_open" ? "rsvp_open" : "registration";
    if (!eventId) {
      return NextResponse.json({ success: false, message: "eventId is required" }, { status: 400 });
    }
    const store = readAdminStore();
    const existingCustom = store.events.find((e) => e.id === eventId);
    const existingStatic = ALL_EVENTS.find((e) => e.id === eventId);
    const base = existingCustom || existingStatic;
    if (!base) {
      return NextResponse.json({ success: false, message: "Event not found" }, { status: 404 });
    }
    const updated: AdminEvent = {
      ...base,
      rsvpFields: existingCustom?.rsvpFields || existingStatic?.rsvpFields || DEFAULT_RSVP_FIELDS,
      rsvpPhase,
      isCustom: Boolean(existingCustom?.isCustom),
    };
    const events = upsertCustomEvent(updated);
    return NextResponse.json({ success: true, event: updated, events });
  }

  if (body.action === "toggleCompetition") {
    const eventId = typeof body.eventId === "string" ? body.eventId.trim() : "";
    const competitionLive = Boolean(body.competitionLive);
    const competitionStartAt =
      typeof body.competitionStartAt === "string" && body.competitionStartAt.trim()
        ? body.competitionStartAt.trim()
        : undefined;
    if (!eventId) {
      return NextResponse.json({ success: false, message: "eventId is required" }, { status: 400 });
    }
    const store = readAdminStore();
    const existingCustom = store.events.find((e) => e.id === eventId);
    const existingStatic = ALL_EVENTS.find((e) => e.id === eventId);
    const base = existingCustom || existingStatic;
    if (!base) {
      return NextResponse.json({ success: false, message: "Event not found" }, { status: 404 });
    }
    const updated: AdminEvent = {
      ...base,
      rsvpFields: existingCustom?.rsvpFields || existingStatic?.rsvpFields || DEFAULT_RSVP_FIELDS,
      competitionLive,
      competitionStartAt,
      rsvpClosed: competitionLive ? true : false,
      rsvpEnabled: competitionLive ? false : true,
      isCustom: Boolean(existingCustom?.isCustom),
    };
    const events = upsertCustomEvent(updated);
    return NextResponse.json({ success: true, event: updated, events });
  }

  if (body.action === "updateSchedules") {
    const eventId = typeof body.eventId === "string" ? body.eventId.trim() : "";
    if (!eventId) {
      return NextResponse.json({ success: false, message: "eventId is required" }, { status: 400 });
    }
    const store = readAdminStore();
    const existingCustom = store.events.find((e) => e.id === eventId);
    const existingStatic = ALL_EVENTS.find((e) => e.id === eventId);
    const base = existingCustom || existingStatic;
    if (!base) {
      return NextResponse.json({ success: false, message: "Event not found" }, { status: 404 });
    }
    const cleanIso = (v: unknown) =>
      typeof v === "string" && v.trim() ? v.trim() : undefined;

    const updated: AdminEvent = {
      ...base,
      rsvpFields: existingCustom?.rsvpFields || existingStatic?.rsvpFields || DEFAULT_RSVP_FIELDS,
      phase1EndAt: "phase1EndAt" in body ? cleanIso(body.phase1EndAt) : base.phase1EndAt,
      phase2EndAt: "phase2EndAt" in body ? cleanIso(body.phase2EndAt) : base.phase2EndAt,
      competitionStartAt:
        "competitionStartAt" in body ? cleanIso(body.competitionStartAt) : base.competitionStartAt,
      isCustom: Boolean(existingCustom?.isCustom),
    };
    const events = upsertCustomEvent(updated);
    return NextResponse.json({ success: true, event: updated, events });
  }

  return NextResponse.json(
    {
      success: false,
      message:
        "Events are managed in the codebase. Only visibility, RSVP, phase, competition, schedule, and certificate toggles are allowed here.",
    },
    { status: 403 }
  );
}

export async function DELETE() {
  return NextResponse.json(
    { success: false, message: "Events are managed in the codebase." },
    { status: 403 }
  );
}
