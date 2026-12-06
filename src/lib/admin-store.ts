import fs from "node:fs";
import path from "node:path";
import { ALL_EVENTS, getAllEvents, getEventById, getEventEffectiveStatus } from "@/data/all-events";
import {
  AdminConfig,
  AdminEvent,
  AdminStoreData,
  EVENT_SCHEDULE_FIELDS,
  EventScheduleField,
  RsvpSubmission,
} from "@/lib/admin-types";
import { getDb } from "@/lib/mongodb";

const STORE_PATH = path.join(process.cwd(), "src", "data", "admin-store.json");

const DEFAULT_STORE: AdminStoreData = {
  events: [],
  rsvps: [],
  config: {
    appsScriptUrl: "",
    googleSheetUrl: "",
  },
};

let volatileStore: AdminStoreData | null = null;

function cloneStore(data: AdminStoreData): AdminStoreData {
  return {
    events: Array.isArray(data.events) ? [...data.events] : [],
    rsvps: Array.isArray(data.rsvps) ? [...data.rsvps] : [],
    config: {
      appsScriptUrl:
        process.env.GOOGLE_APPS_SCRIPT_URL || data.config?.appsScriptUrl || "",
      googleSheetUrl:
        process.env.GOOGLE_SHEET_URL || data.config?.googleSheetUrl || "",
    },
  };
}

export function readAdminStore(): AdminStoreData {
  if (volatileStore) return cloneStore(volatileStore);
  try {
    // Admin writes and public reads can run in different Next.js bundles or workers.
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, "utf8");
      return cloneStore(JSON.parse(raw) as AdminStoreData);
    }
  } catch {
    // Fall back to the codebase events if the local store cannot be read.
  }
  return cloneStore(DEFAULT_STORE);
}

export function writeAdminStore(next: AdminStoreData, requireFile = false): AdminStoreData {
  const normalized = cloneStore(next);
  try {
    fs.writeFileSync(STORE_PATH, JSON.stringify(normalized, null, 2), "utf8");
    volatileStore = null;
  } catch (error) {
    if (requireFile) throw error;
    volatileStore = normalized;
  }
  return cloneStore(normalized);
}

/**
 * SSRF Protection (Check 5.4): Only allow official Google Apps Script URLs.
 */
export function isValidAppsScriptUrl(url: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === "https:" &&
      (parsed.hostname === "script.google.com" ||
        parsed.hostname === "script.googleusercontent.com")
    );
  } catch {
    return false;
  }
}

export function isValidGoogleSheetUrl(url: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === "https:" &&
      parsed.hostname === "docs.google.com" &&
      parsed.pathname.startsWith("/spreadsheets/")
    );
  } catch {
    return false;
  }
}

/**
 * XSS Protection (Check 5.2 / 5.3): Restrict thumbnail URLs to safe http(s), relative /images/,
 * or raster image data URIs (explicitly disallowing javascript: and SVG script payloads).
 */
export function isValidThumbnailUrl(url: string): boolean {
  if (!url) return true;
  const trimmed = url.trim();
  if (trimmed.startsWith("/images/")) return true;
  if (/^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export async function syncToGoogleSheet(
  appsScriptUrl: string,
  payload: Record<string, unknown>
): Promise<{ synced: boolean; error?: string }> {
  if (!appsScriptUrl || !isValidAppsScriptUrl(appsScriptUrl)) {
    return { synced: false, error: "No valid Google Apps Script URL configured" };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(appsScriptUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
      redirect: "follow",
    });
    if (!res.ok) {
      return { synced: false, error: `Sheet sync HTTP ${res.status}` };
    }
    if (payload.action === "saveEvent" && !(await res.json()).success) {
      return { synced: false, error: "The Sheet did not save the event." };
    }
    return { synced: true };
  } catch (err) {
    return {
      synced: false,
      error: err instanceof Error ? err.message : "Sheet sync failed",
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchSheetEvents(appsScriptUrl: string): Promise<AdminEvent[]> {
  if (!appsScriptUrl || !isValidAppsScriptUrl(appsScriptUrl)) return [];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const sep = appsScriptUrl.includes("?") ? "&" : "?";
    const res = await fetch(`${appsScriptUrl}${sep}action=getEvents`, {
      method: "GET",
      signal: controller.signal,
      redirect: "follow",
      cache: "no-store",
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { success?: boolean; events?: AdminEvent[] };
    if (data?.success && Array.isArray(data.events)) {
      return data.events;
    }
    return [];
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchSheetRsvps(appsScriptUrl: string): Promise<RsvpSubmission[]> {
  if (!appsScriptUrl || !isValidAppsScriptUrl(appsScriptUrl)) return [];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const sep = appsScriptUrl.includes("?") ? "&" : "?";
    const res = await fetch(`${appsScriptUrl}${sep}action=getRsvps`, {
      method: "GET",
      signal: controller.signal,
      redirect: "follow",
      cache: "no-store",
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { success?: boolean; rsvps?: RsvpSubmission[] };
    if (data?.success && Array.isArray(data.rsvps)) {
      return data.rsvps.reverse();
    }
    return [];
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

const CLEARABLE_EVENT_FIELDS = new Set<string>(["thumbnailUrl", ...EVENT_SCHEDULE_FIELDS]);
const RUNTIME_OVERRIDE_KEYS = new Set([
  ...CLEARABLE_EVENT_FIELDS,
  "hiddenOnSite",
  "rsvpClosed",
  "rsvpEnabled",
  "registrationPaused",
  "certificateAvailable",
  "rsvpPhase",
  "competitionLive",
  "relayConfig",
  "sheetUrl",
  "thumbnailPosition",
  "thumbnailFit",
]);

function mergeEventRecord(
  base: AdminEvent | undefined,
  incoming: Partial<AdminEvent> & { id: string }
): AdminEvent {
  const staticFallback = ALL_EVENTS.find((e) => e.id === incoming.id);
  const anchor = base || staticFallback;
  if (!anchor) {
    return incoming as AdminEvent;
  }
  const merged: Record<string, unknown> = { ...anchor };
  for (const [key, val] of Object.entries(incoming)) {
    // For codebase-managed events (in ALL_EVENTS), only allow runtime toggles/schedules
    // from DB/Sheet snapshots to override so code changes (date, description, rounds) apply immediately.
    if (staticFallback && !RUNTIME_OVERRIDE_KEYS.has(key)) {
      continue;
    }
    if (val !== undefined && val !== null) {
      if (typeof val === "string" && val.trim() === "" && !CLEARABLE_EVENT_FIELDS.has(key)) {
        continue;
      }
      if (Array.isArray(val) && val.length === 0 && Array.isArray((anchor as unknown as Record<string, unknown>)[key])) {
        continue;
      }
      merged[key] = val;
    }
  }
  // Ensure codebase fields from staticFallback always stay fresh even if `base` came from an older snapshot
  if (staticFallback) {
    for (const [key, val] of Object.entries(staticFallback)) {
      if (!RUNTIME_OVERRIDE_KEYS.has(key) && val !== undefined) {
        merged[key] = val;
      }
    }
  }
  return merged as unknown as AdminEvent;
}

function getRunDevSettings(event?: AdminEvent) {
  return {
    competitionLive: event?.competitionLive,
    competitionStartAt: event?.competitionStartAt ?? undefined,
    registrationStartAt: event?.registrationStartAt ?? undefined,
    registrationEndAt: event?.registrationEndAt ?? undefined,
    phase1EndAt: event?.phase1EndAt ?? undefined,
    phase2EndAt: event?.phase2EndAt ?? undefined,
    relayConfig: event?.relayConfig ?? undefined,
  };
}

export async function getPersistedRunDevEvent(eventId: string): Promise<AdminEvent | undefined> {
  const db = await getDb();
  const stored = await db
    .collection<AdminEvent>("events")
    .findOne({ id: eventId }, { projection: { _id: 0 } });
  const event = stored
    ? { ...mergeEventRecord(undefined, stored), ...getRunDevSettings(stored) }
    : ALL_EVENTS.find((e) => e.id === eventId);
  return event?.isRunDev ? event : undefined;
}

export type EventSettingsChanges = Pick<AdminEvent,
  EventScheduleField | "competitionLive" | "rsvpClosed" | "rsvpEnabled" | "registrationPaused" |
  "rsvpPhase" | "certificateAvailable" | "hiddenOnSite"
>;

export async function saveEventSettings(
  base: AdminEvent,
  changes: EventSettingsChanges,
  syncSheet: boolean
): Promise<AdminEvent> {
  const store = readAdminStore();
  let event: AdminEvent;
  if (process.env.MONGODB_URI) {
    const initial = { ...base };
    for (const field of Object.keys(changes) as (keyof EventSettingsChanges)[]) {
      delete initial[field];
    }
    const db = await getDb();
    const saved = await db.collection<AdminEvent>("events").findOneAndUpdate(
      { id: base.id },
      { $set: changes, $setOnInsert: initial },
      { upsert: true, returnDocument: "after", projection: { _id: 0 } }
    );
    if (!saved) throw new Error("Event settings were not saved.");
    event = mergeEventRecord(base, saved);
  } else {
    const index = store.events.findIndex((stored) => stored.id === base.id);
    event = { ...base, ...store.events[index], ...changes };
    if (index < 0) store.events.unshift(event);
    else store.events[index] = event;
    try {
      writeAdminStore(store, true);
    } catch (error) {
      const result = await syncToGoogleSheet(store.config.appsScriptUrl, { action: "saveEvent", event });
      if (!result.synced) throw error;
      return event;
    }
  }

  if (syncSheet) {
    await syncToGoogleSheet(store.config.appsScriptUrl, { action: "saveEvent", event });
  }
  return event;
}

export async function getMergedCustomEvents(requireDatabase = false): Promise<AdminEvent[]> {
  const store = readAdminStore();
  const sheetEventsPromise = fetchSheetEvents(store.config.appsScriptUrl);
  let persistedById: Map<string, AdminEvent> | undefined;
  if (process.env.MONGODB_URI) {
    try {
      const db = await getDb();
      const mongoEvents = await db
        .collection<AdminEvent>("events")
        .find({}, { projection: { _id: 0 } })
        .toArray();
      persistedById = new Map(mongoEvents.filter((event) => event?.id).map((event) => [event.id, event]));
    } catch (error) {
      if (requireDatabase) throw error;
    }
  }

  const map = new Map<string, AdminEvent>();
  // Sheet snapshots are a fallback, not an override of saved organizer settings.
  for (const source of [await sheetEventsPromise, store.events, persistedById?.values() ?? []]) {
    for (const e of source) {
      if (e?.id) map.set(e.id, mergeEventRecord(map.get(e.id), e));
    }
  }
  return Array.from(map.values(), (e) => {
    const source: AdminEvent | undefined = persistedById?.get(e.id) ?? ALL_EVENTS.find((event) => event.id === e.id);
    // The relay start and config are read directly from MongoDB by the relay API.
    if (persistedById && (source?.isRunDev ?? e.isRunDev)) {
      const { competitionLive, competitionStartAt, relayConfig } = getRunDevSettings(source);
      e = { ...e, competitionLive, competitionStartAt, relayConfig };
    }
    return { ...e, status: getEventEffectiveStatus(e) };
  });
}

export async function getMergedEventById(id: string, requireDatabase = false): Promise<AdminEvent | undefined> {
  const events = await getMergedCustomEvents(requireDatabase);
  const normalizedId = id.toLowerCase();
  return events.find((event) => event.id.toLowerCase() === normalizedId) ?? getEventById(id);
}

/**
 * Merge custom/sheet events with static events for public rendering.
 * Strips private `sheetUrl` and orders upcoming events first, then by date descending.
 */
export async function getMergedPublicEvents(): Promise<AdminEvent[]> {
  const customEvents = await getMergedCustomEvents();
  const staticEvents = getAllEvents();
  const customMap = new Map(customEvents.map((e) => [e.id, e]));

  const merged: AdminEvent[] = [
    ...customEvents.map(({ sheetUrl: _s, ...rest }) => rest),
    ...staticEvents.filter((e) => !customMap.has(e.id)),
  ].filter((e) => !e.hiddenOnSite);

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

export async function getMergedRsvps(): Promise<RsvpSubmission[]> {
  const store = readAdminStore();
  const map = new Map<string, RsvpSubmission>();
  for (const r of store.rsvps) map.set(r.ticketId, r);

  if (process.env.MONGODB_URI) {
    try {
      const db = await getDb();
      const mongoRsvps = await db
        .collection<RsvpSubmission>("rsvps")
        .find({}, { projection: { _id: 0 } })
        .sort({ submittedAt: -1 })
        .toArray();
      for (const r of mongoRsvps) {
        if (r && r.ticketId) map.set(r.ticketId, r);
      }
    } catch {
      // Fallback to local/sheet store if MongoDB is temporarily unreachable
    }
  }

  const sheetRsvps = await fetchSheetRsvps(store.config.appsScriptUrl);
  for (const r of sheetRsvps) {
    if (r && r.ticketId) map.set(r.ticketId, r);
  }
  return Array.from(map.values());
}

export function upsertCustomEvent(event: AdminEvent): AdminEvent[] {
  const store = readAdminStore();
  const idx = store.events.findIndex((e) => e.id === event.id);
  if (idx >= 0) {
    store.events[idx] = event;
  } else {
    store.events.unshift(event);
  }
  writeAdminStore(store);

  if (process.env.MONGODB_URI) {
    void getDb()
      .then((db) =>
        db
          .collection<AdminEvent>("events")
          .updateOne({ id: event.id }, { $set: event }, { upsert: true })
      )
      .catch(() => {});
  }

  return store.events;
}

export function deleteCustomEvent(eventId: string): AdminEvent[] {
  const store = readAdminStore();
  store.events = store.events.filter((e) => e.id !== eventId);
  writeAdminStore(store);

  if (process.env.MONGODB_URI) {
    void getDb()
      .then((db) => db.collection("events").deleteOne({ id: eventId }))
      .catch(() => {});
  }

  return store.events;
}

export function addRsvpSubmission(rsvp: RsvpSubmission): RsvpSubmission[] {
  const store = readAdminStore();
  store.rsvps.unshift(rsvp);
  writeAdminStore(store);

  if (process.env.MONGODB_URI) {
    void getDb()
      .then((db) =>
        db
          .collection<RsvpSubmission>("rsvps")
          .updateOne({ ticketId: rsvp.ticketId }, { $set: rsvp }, { upsert: true })
      )
      .catch(() => {});
  }

  return store.rsvps;
}

export function deleteRsvpSubmission(ticketId: string): RsvpSubmission[] {
  const store = readAdminStore();
  store.rsvps = store.rsvps.filter((r) => r.ticketId !== ticketId);
  writeAdminStore(store);

  if (process.env.MONGODB_URI) {
    void getDb()
      .then((db) => db.collection("rsvps").deleteOne({ ticketId }))
      .catch(() => {});
  }

  return store.rsvps;
}

export function updateAdminConfig(config: Partial<AdminConfig>): AdminConfig {
  const store = readAdminStore();
  store.config = {
    appsScriptUrl:
      config.appsScriptUrl !== undefined
        ? config.appsScriptUrl.trim()
        : store.config.appsScriptUrl,
    googleSheetUrl:
      config.googleSheetUrl !== undefined
        ? config.googleSheetUrl.trim()
        : store.config.googleSheetUrl,
  };
  writeAdminStore(store);
  return store.config;
}
