import fs from "node:fs";
import path from "node:path";
import { ALL_EVENTS, getAllEvents, getEventEffectiveStatus } from "@/data/all-events";
import {
  AdminConfig,
  AdminEvent,
  AdminStoreData,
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

let memoryStore: AdminStoreData | null = null;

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
  if (memoryStore) {
    return cloneStore(memoryStore);
  }
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, "utf8");
      const parsed = JSON.parse(raw) as AdminStoreData;
      memoryStore = cloneStore(parsed);
      return cloneStore(memoryStore);
    }
  } catch {
    // Fallback to static import
  }
  memoryStore = cloneStore(DEFAULT_STORE);
  return cloneStore(memoryStore);
}

export function writeAdminStore(next: AdminStoreData): AdminStoreData {
  const normalized = cloneStore(next);
  memoryStore = normalized;
  try {
    fs.writeFileSync(STORE_PATH, JSON.stringify(normalized, null, 2), "utf8");
  } catch {
    // Read-only filesystem in serverless production; memoryStore + Google Sheets handle persistence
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

const RUNTIME_OVERRIDE_KEYS = new Set([
  "hiddenOnSite",
  "rsvpClosed",
  "rsvpEnabled",
  "certificateAvailable",
  "rsvpPhase",
  "competitionLive",
  "competitionStartAt",
  "registrationStartAt",
  "registrationEndAt",
  "phase1EndAt",
  "phase2EndAt",
  "relayConfig",
  "sheetUrl",
  "thumbnailUrl",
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
      if (typeof val === "string" && val.trim() === "" && key !== "thumbnailUrl") {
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

type RunDevEventChanges = Pick<
  AdminEvent,
  | "competitionLive"
  | "competitionStartAt"
  | "registrationStartAt"
  | "registrationEndAt"
  | "phase1EndAt"
  | "phase2EndAt"
  | "rsvpClosed"
  | "rsvpEnabled"
>;

export async function saveRunDevEventSettings(
  eventId: string,
  changes: RunDevEventChanges
): Promise<AdminEvent | null> {
  const staticEvent = ALL_EVENTS.find((event) => event.id === eventId && event.isRunDev);
  const initial: AdminEvent | undefined = staticEvent && { ...staticEvent, isCustom: false };
  if (initial) {
    for (const field of Object.keys(changes) as (keyof RunDevEventChanges)[]) {
      delete initial[field];
    }
  }

  const db = await getDb();
  return db.collection<AdminEvent>("events").findOneAndUpdate(
    initial ? { id: eventId } : { id: eventId, isRunDev: true },
    initial ? { $set: changes, $setOnInsert: initial } : { $set: changes },
    { upsert: Boolean(initial), returnDocument: "after", projection: { _id: 0 } }
  );
}

export async function getMergedCustomEvents(): Promise<AdminEvent[]> {
  const store = readAdminStore();
  const map = new Map<string, AdminEvent>();
  for (const e of store.events) {
    if (e && e.id) map.set(e.id, mergeEventRecord(undefined, e));
  }

  let persistedById: Map<string, AdminEvent> | undefined;
  if (process.env.MONGODB_URI) {
    try {
      const db = await getDb();
      const mongoEvents = await db
        .collection<AdminEvent>("events")
        .find({}, { projection: { _id: 0 } })
        .toArray();
      persistedById = new Map();
      for (const e of mongoEvents) {
        if (!e?.id) continue;
        persistedById.set(e.id, e);
        map.set(e.id, mergeEventRecord(map.get(e.id), e));
      }
    } catch {
      // Fallback to local/sheet store if MongoDB is temporarily unreachable
    }
  }

  const sheetEvents = await fetchSheetEvents(store.config.appsScriptUrl);
  for (const e of sheetEvents) {
    if (e && e.id) map.set(e.id, mergeEventRecord(map.get(e.id), e));
  }
  return Array.from(map.values(), (e) => {
    // A sheet snapshot must not override the settings used by the relay API.
    const staticEvent = ALL_EVENTS.find((event) => event.id === e.id);
    const source: AdminEvent | undefined = persistedById?.get(e.id) ?? staticEvent;
    const isRunDev = source?.isRunDev ?? staticEvent?.isRunDev ?? e.isRunDev;
    if (persistedById && isRunDev) {
      e = {
        ...e,
        isRunDev,
        ...getRunDevSettings(source),
        rsvpClosed: source?.rsvpClosed ?? e.rsvpClosed,
        rsvpEnabled: source?.rsvpEnabled ?? e.rsvpEnabled,
      };
    }
    return { ...e, status: getEventEffectiveStatus(e) };
  });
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

export async function upsertCustomEventAsync(event: AdminEvent): Promise<AdminEvent[]> {
  try {
    const store = readAdminStore();
    const idx = store.events.findIndex((e) => e.id === event.id);
    if (idx >= 0) {
      store.events[idx] = event;
    } else {
      store.events.unshift(event);
    }
    writeAdminStore(store);
  } catch {
    // Vercel serverless filesystem can be read-only
  }

  if (process.env.MONGODB_URI) {
    const db = await getDb();
    await db
      .collection<AdminEvent>("events")
      .updateOne({ id: event.id }, { $set: event }, { upsert: true });
  }

  return getMergedCustomEvents();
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
