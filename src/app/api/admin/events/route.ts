import { NextResponse } from "next/server";
import { getAdminSession, isSameOriginRequest } from "@/lib/admin-auth";
import {
  deleteCustomEvent,
  getMergedCustomEvents,
  isValidAppsScriptUrl,
  isValidGoogleSheetUrl,
  isValidThumbnailUrl,
  readAdminStore,
  syncToGoogleSheet,
  updateAdminConfig,
  upsertCustomEvent,
} from "@/lib/admin-store";
import { AdminEvent, DEFAULT_RSVP_FIELDS, RsvpField } from "@/lib/admin-types";
import { ALL_EVENTS } from "@/data/all-events";

function slugifyId(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  const suffix = Math.random().toString(36).slice(2, 6);
  return `${base || "gdg-event"}-${suffix}`;
}

export async function GET() {
  const session = await getAdminSession();
  const store = readAdminStore();
  const customEvents = await getMergedCustomEvents();

  // Merge custom events with static chapter events (custom events/overrides take precedence)
  const customMap = new Map(customEvents.map((e) => [e.id, e]));
  const mergedEvents: AdminEvent[] = [
    ...customEvents,
    ...ALL_EVENTS.filter((e) => !customMap.has(e.id)).map((e) => {
      const closed = Boolean(e.rsvpClosed) || e.status === "past";
      return {
        ...e,
        isCustom: false,
        rsvpClosed: closed,
        rsvpEnabled: !closed,
        rsvpFields: DEFAULT_RSVP_FIELDS,
      };
    }),
  ];

  // Sort date-wise: upcoming first (newest/soonest), then past (newest to oldest)
  mergedEvents.sort((a, b) => {
    if (a.status !== b.status) {
      return a.status === "upcoming" ? -1 : 1;
    }
    const ta = new Date(a.date).getTime() || 0;
    const tb = new Date(b.date).getTime() || 0;
    return tb - ta;
  });

  if (!session) {
    // Public view: strip internal sheet config & appsScriptUrl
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

  // Handle Google Sheet config update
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

  // Quick toggle RSVP Open / Closed for any event (custom or static)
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
      rsvpFields: existingCustom?.rsvpFields || DEFAULT_RSVP_FIELDS,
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

  // Quick toggle Certificate Open / Closed for any event (custom or static)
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
      rsvpFields: existingCustom?.rsvpFields || DEFAULT_RSVP_FIELDS,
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

  // Handle Event Create / Update
  const rawEvent = (body.event || body) as Partial<AdminEvent>;
  const title = typeof rawEvent.title === "string" ? rawEvent.title.trim() : "";
  const shortDescription =
    typeof rawEvent.shortDescription === "string" ? rawEvent.shortDescription.trim() : "";

  if (!title || title.length > 160) {
    return NextResponse.json(
      { success: false, message: "Event title is required (max 160 chars)." },
      { status: 400 }
    );
  }

  const dateStr =
    typeof rawEvent.date === "string" && rawEvent.date.trim()
      ? rawEvent.date.trim()
      : new Date().toISOString().slice(0, 10);

  const parsedDate = new Date(dateStr);
  const months = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  const month = Number.isNaN(parsedDate.getTime())
    ? "NOV"
    : months[parsedDate.getMonth()];
  const day = Number.isNaN(parsedDate.getTime())
    ? "01"
    : String(parsedDate.getDate()).padStart(2, "0");
  const displayDate =
    typeof rawEvent.displayDate === "string" && rawEvent.displayDate.trim()
      ? rawEvent.displayDate.trim()
      : Number.isNaN(parsedDate.getTime())
      ? dateStr
      : parsedDate.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        });

  const fullDescription = Array.isArray(rawEvent.fullDescription)
    ? rawEvent.fullDescription.filter((p) => typeof p === "string" && p.trim())
    : [shortDescription || "Official GDG on Campus BPPIMT technical session."];

  const rsvpFields: RsvpField[] =
    Array.isArray(rawEvent.rsvpFields) && rawEvent.rsvpFields.length > 0
      ? rawEvent.rsvpFields.slice(0, 20)
      : DEFAULT_RSVP_FIELDS;

  const thumbnailUrl =
    typeof rawEvent.thumbnailUrl === "string" && rawEvent.thumbnailUrl.trim()
      ? rawEvent.thumbnailUrl.trim().slice(0, 2_000_000)
      : undefined;

  if (thumbnailUrl && !isValidThumbnailUrl(thumbnailUrl)) {
    return NextResponse.json(
      { success: false, message: "Invalid or unsafe thumbnail URL." },
      { status: 400 }
    );
  }

  const eventId =
    typeof rawEvent.id === "string" && rawEvent.id.trim()
      ? rawEvent.id.trim()
      : slugifyId(title);

  const eventToSave: AdminEvent = {
    id: eventId,
    title,
    shortDescription: shortDescription || fullDescription[0] || title,
    fullDescription,
    highlights: Array.isArray(rawEvent.highlights)
      ? rawEvent.highlights.filter((h) => typeof h === "string" && h.trim())
      : [],
    prerequisites: Array.isArray(rawEvent.prerequisites)
      ? rawEvent.prerequisites.filter((p) => typeof p === "string" && p.trim())
      : [],
    date: dateStr,
    displayDate,
    month,
    day,
    time: typeof rawEvent.time === "string" ? rawEvent.time.trim() : "4:00 PM IST",
    location:
      typeof rawEvent.location === "string" && rawEvent.location.trim()
        ? rawEvent.location.trim()
        : "BPPIMT Campus",
    venue:
      typeof rawEvent.venue === "string" && rawEvent.venue.trim()
        ? rawEvent.venue.trim()
        : "B.P. Poddar Institute of Management and Technology, Kolkata",
    seats: typeof rawEvent.seats === "string" ? rawEvent.seats.trim() : "Limited Seats",
    status: rawEvent.status === "past" ? "past" : "upcoming",
    tag: typeof rawEvent.tag === "string" && rawEvent.tag.trim() ? rawEvent.tag.trim() : "Workshop",
    registrationType:
      typeof rawEvent.registrationType === "string" && rawEvent.registrationType.trim()
        ? rawEvent.registrationType.trim()
        : "Free registration",
    bannerStyle: rawEvent.bannerStyle || "featured",
    rsvpClosed: Boolean(rawEvent.rsvpClosed),
    certificateAvailable: Boolean(rawEvent.certificateAvailable),
    rsvpEnabled: rawEvent.rsvpEnabled !== false,
    rsvpFields,
    displayCap:
      typeof rawEvent.displayCap === "number" && rawEvent.displayCap > 0
        ? Math.floor(rawEvent.displayCap)
        : undefined,
    hardCap:
      typeof rawEvent.hardCap === "number" && rawEvent.hardCap > 0
        ? Math.floor(rawEvent.hardCap)
        : undefined,
    isRunDev: Boolean(rawEvent.isRunDev),
    rsvpPhase:
      rawEvent.rsvpPhase === "registration" || rawEvent.rsvpPhase === "rsvp_open"
        ? rawEvent.rsvpPhase
        : undefined,
    relayConfig: rawEvent.isRunDev && rawEvent.relayConfig ? rawEvent.relayConfig : undefined,
    thumbnailUrl,
    thumbnailPosition:
      typeof rawEvent.thumbnailPosition === "string" && rawEvent.thumbnailPosition.trim()
        ? rawEvent.thumbnailPosition.trim().slice(0, 32)
        : "50% 50%",
    thumbnailFit: rawEvent.thumbnailFit === "contain" ? "contain" : "cover",
    sheetUrl: typeof rawEvent.sheetUrl === "string" ? rawEvent.sheetUrl.trim() : undefined,
    createdBy: session.name,
    createdAt: rawEvent.createdAt || new Date().toISOString(),
    isCustom: true,
    deleteLocked: Boolean(rawEvent.deleteLocked),
  };

  const events = upsertCustomEvent(eventToSave);
  const store = readAdminStore();
  const sheetSync = await syncToGoogleSheet(store.config.appsScriptUrl, {
    action: "saveEvent",
    event: eventToSave,
  });

  return NextResponse.json({
    success: true,
    event: eventToSave,
    events,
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
  const eventId = searchParams.get("eventId")?.trim();
  if (!eventId) {
    return NextResponse.json({ success: false, message: "eventId is required" }, { status: 400 });
  }

  const events = deleteCustomEvent(eventId);
  const store = readAdminStore();
  await syncToGoogleSheet(store.config.appsScriptUrl, {
    action: "deleteEvent",
    eventId,
  });
  return NextResponse.json({ success: true, events });
}
