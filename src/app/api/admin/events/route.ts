import { NextResponse } from "next/server";
import { ALL_EVENTS } from "@/data/all-events";
import { getAdminSession, isSameOriginRequest } from "@/lib/admin-auth";
import {
  getMergedCustomEvents,
  isValidAppsScriptUrl,
  isValidGoogleSheetUrl,
  readAdminStore,
  saveRunDevEventSettings,
  syncToGoogleSheet,
  updateAdminConfig,
  upsertCustomEventAsync,
} from "@/lib/admin-store";
import { AdminEvent, DEFAULT_RSVP_FIELDS } from "@/lib/admin-types";

async function getMergedEvents(): Promise<AdminEvent[]> {
  const customEvents = await getMergedCustomEvents();
  const customMap = new Map(customEvents.map((e) => [e.id, e]));
  const staticEvents: AdminEvent[] = ALL_EVENTS.map((e) => ({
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

async function resolveEventBase(eventId: string): Promise<{
  base: AdminEvent | null;
  isCustom: boolean;
}> {
  const customEvents = await getMergedCustomEvents();
  const existingCustom = customEvents.find((e) => e.id === eventId);
  const existingStatic = ALL_EVENTS.find((e) => e.id === eventId);
  const base = existingCustom || existingStatic || null;
  if (!base) return { base: null, isCustom: false };

  return {
    base: {
      ...base,
      rsvpFields: existingCustom?.rsvpFields || existingStatic?.rsvpFields || DEFAULT_RSVP_FIELDS,
    },
    isCustom: Boolean(existingCustom?.isCustom),
  };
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

  if (body.action === "toggleCompetition" || body.action === "updateSchedules") {
    const changes: Parameters<typeof saveRunDevEventSettings>[1] = {};
    if (body.action === "toggleCompetition") {
      if (typeof body.competitionLive !== "boolean") {
        return NextResponse.json(
          { success: false, message: "A competition status is required." },
          { status: 400 }
        );
      }
      changes.competitionLive = body.competitionLive;
      changes.rsvpClosed = body.competitionLive;
      changes.rsvpEnabled = !body.competitionLive;
    } else {
      for (const field of [
        "registrationStartAt",
        "registrationEndAt",
        "phase1EndAt",
        "phase2EndAt",
        "competitionStartAt",
      ] as const) {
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
    }

    if (body.action === "toggleCompetition") {
      if (!process.env.MONGODB_URI) {
        return NextResponse.json(
          { success: false, message: "A database connection is required to save Run Dev settings." },
          { status: 503 }
        );
      }
      try {
        const event = await saveRunDevEventSettings(eventId, changes);
        if (!event) {
          return NextResponse.json({ success: false, message: "Run Dev event not found." }, { status: 404 });
        }
        return NextResponse.json({ success: true, event });
      } catch (error) {
        console.error("Failed to save Run Dev competition settings", error);
        return NextResponse.json(
          { success: false, message: "Could not save competition settings. Try again." },
          { status: 503 }
        );
      }
    }

    // For schedule updates, support both RunDev and standard events (MongoDB or local/sheet store)
    const { base, isCustom } = await resolveEventBase(eventId);
    if (!base) {
      return NextResponse.json({ success: false, message: "Event not found" }, { status: 404 });
    }
    if (base.isRunDev && process.env.MONGODB_URI) {
      try {
        const event = await saveRunDevEventSettings(eventId, changes);
        if (event) return NextResponse.json({ success: true, event });
      } catch (error) {
        console.error("Failed to save Run Dev schedule settings", error);
        return NextResponse.json(
          { success: false, message: "Could not save schedule settings. Try again." },
          { status: 503 }
        );
      }
    }
    const updated: AdminEvent = {
      ...base,
      ...changes,
      isCustom,
    };
    const events = await upsertCustomEventAsync(updated);
    return NextResponse.json({ success: true, event: updated, events });
  }

  const { base, isCustom } = await resolveEventBase(eventId);
  if (!base) {
    return NextResponse.json({ success: false, message: "Event not found" }, { status: 404 });
  }

  const store = readAdminStore();

  if (body.action === "toggleRsvp") {
    const rsvpOpen = Boolean(body.rsvpOpen);
    const updated: AdminEvent = {
      ...base,
      rsvpClosed: !rsvpOpen,
      rsvpEnabled: rsvpOpen,
      isCustom,
    };
    const events = await upsertCustomEventAsync(updated);
    await syncToGoogleSheet(store.config.appsScriptUrl, {
      action: "saveEvent",
      event: updated,
    });
    return NextResponse.json({ success: true, event: updated, events });
  }

  if (body.action === "toggleCert") {
    const certOpen = Boolean(body.certOpen);
    const updated: AdminEvent = {
      ...base,
      certificateAvailable: certOpen,
      isCustom,
    };
    const events = await upsertCustomEventAsync(updated);
    await syncToGoogleSheet(store.config.appsScriptUrl, {
      action: "saveEvent",
      event: updated,
    });
    return NextResponse.json({ success: true, event: updated, events });
  }

  if (body.action === "toggleVisibility") {
    const updated: AdminEvent = {
      ...base,
      hiddenOnSite: Boolean(body.hiddenOnSite),
      isCustom,
    };
    const events = await upsertCustomEventAsync(updated);
    return NextResponse.json({ success: true, event: updated, events });
  }

  if (body.action === "toggleRsvpPhase") {
    const rsvpPhase = body.rsvpPhase === "rsvp_open" ? "rsvp_open" : "registration";
    const updated: AdminEvent = {
      ...base,
      rsvpPhase,
      isCustom,
    };
    const events = await upsertCustomEventAsync(updated);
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
