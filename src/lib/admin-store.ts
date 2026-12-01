import fs from "node:fs";
import path from "node:path";
import {
  AdminConfig,
  AdminEvent,
  AdminStoreData,
  RsvpSubmission,
} from "@/lib/admin-types";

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
        data.config?.appsScriptUrl || process.env.GOOGLE_APPS_SCRIPT_URL || "",
      googleSheetUrl:
        data.config?.googleSheetUrl || process.env.GOOGLE_SHEET_URL || "",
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

export function upsertCustomEvent(event: AdminEvent): AdminEvent[] {
  const store = readAdminStore();
  const idx = store.events.findIndex((e) => e.id === event.id);
  if (idx >= 0) {
    store.events[idx] = event;
  } else {
    store.events.unshift(event);
  }
  writeAdminStore(store);
  return store.events;
}

export function deleteCustomEvent(eventId: string): AdminEvent[] {
  const store = readAdminStore();
  store.events = store.events.filter((e) => e.id !== eventId);
  writeAdminStore(store);
  return store.events;
}

export function addRsvpSubmission(rsvp: RsvpSubmission): RsvpSubmission[] {
  const store = readAdminStore();
  store.rsvps.unshift(rsvp);
  writeAdminStore(store);
  return store.rsvps;
}

export function deleteRsvpSubmission(ticketId: string): RsvpSubmission[] {
  const store = readAdminStore();
  store.rsvps = store.rsvps.filter((r) => r.ticketId !== ticketId);
  writeAdminStore(store);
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
