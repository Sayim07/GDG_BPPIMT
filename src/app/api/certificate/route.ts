import { NextResponse } from "next/server";
import attendeesData from "@/data/attendees.json";
import { getMergedPublicEvents } from "@/lib/admin-store";
import { getDb } from "@/lib/mongodb";

export interface AttendeeRecord {
  id: string;
  name: string;
  rawName?: string;
  email: string;
  phone?: string;
  dept?: string;
  year?: string;
  rollNo?: string;
  attended: boolean;
  eventId?: string;
  eventName?: string;
  eventDate?: string;
  issuedAt?: string;
  teamName?: string;
  certType?: string;
}

function normalizeText(str: string): string {
  return str
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

/**
 * Mask attendee email for PII protection (Check 6.4 & 12).
 * Prevents full email address harvesting when searching by name.
 */
function maskEmail(email: string): string {
  if (!email || !email.includes("@")) return "";
  const [local, domain] = email.split("@");
  if (local.length <= 2) {
    return `${local[0]}***@${domain}`;
  }
  return `${local.slice(0, 2)}***${local.slice(-1)}@${domain}`;
}

// TOGGLE: Set to true now that the official certificate template is provided
export const CERTIFICATE_GENERATION_LIVE = true;

// In-Memory IP Rate Limiter (Check 6.1: API abuse protection)
// Allows up to 20 verification lookups per 60 seconds per IP
interface RateLimitEntry {
  count: number;
  resetAt: number;
}
const rateLimitMap = new Map<string, RateLimitEntry>();

function getClientIp(request: Request): string {
  const vercelIp = request.headers.get("x-vercel-forwarded-for");
  if (vercelIp) return vercelIp.split(",").pop()?.trim() || "127.0.0.1";
  const realIp = request.headers.get("x-real-ip");
  if (realIp) return realIp.trim();
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    // Use rightmost proxy-appended IP rather than client-controlled leftmost value
    const lastIp = forwarded.split(",").pop()?.trim();
    if (lastIp) return lastIp;
  }
  return "127.0.0.1";
}

function checkRateLimit(ip: string, limit = 20, windowMs = 60_000) {
  const now = Date.now();

  // Prune expired entries to prevent memory leaks
  if (rateLimitMap.size > 2000) {
    for (const [key, entry] of rateLimitMap.entries()) {
      if (entry.resetAt <= now) {
        rateLimitMap.delete(key);
      }
    }
  }

  const record = rateLimitMap.get(ip);
  if (!record || record.resetAt <= now) {
    rateLimitMap.set(ip, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: limit - 1, retryAfter: 0 };
  }

  if (record.count >= limit) {
    const retryAfter = Math.ceil((record.resetAt - now) / 1000);
    return { allowed: false, remaining: 0, retryAfter };
  }

  record.count += 1;
  return { allowed: true, remaining: limit - record.count, retryAfter: 0 };
}

export async function POST(request: Request) {
  // 1. IP Rate Limiting Check
  const clientIp = getClientIp(request);
  const rateLimit = checkRateLimit(clientIp);

  if (!rateLimit.allowed) {
    return NextResponse.json(
      {
        success: false,
        code: "RATE_LIMITED",
        message: "Too many verification requests from your connection. Please wait a minute before trying again.",
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(rateLimit.retryAfter),
        },
      }
    );
  }

  try {
    let body: any;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        {
          success: false,
          code: "INVALID_JSON",
          message: "Malformed request payload.",
        },
        { status: 400 }
      );
    }

    const rawQuery =
      typeof body?.query === "string"
        ? body.query.trim()
        : typeof body?.email === "string"
        ? body.email.trim()
        : typeof body?.name === "string"
        ? body.name.trim()
        : "";

    const eventId = typeof body?.eventId === "string" ? body.eventId.trim() : "";

    // 2. Strict Input Validation (Check 5.1)
    if (!rawQuery) {
      return NextResponse.json(
        {
          success: false,
          code: "QUERY_REQUIRED",
          message: "Please enter your registered email address or full name.",
        },
        { status: 400 }
      );
    }

    if (rawQuery.length > 100) {
      return NextResponse.json(
        {
          success: false,
          code: "QUERY_TOO_LONG",
          message: "Search query must be under 100 characters.",
        },
        { status: 400 }
      );
    }

    if (eventId.length > 64) {
      return NextResponse.json(
        {
          success: false,
          code: "INVALID_EVENT_ID",
          message: "Invalid event identifier.",
        },
        { status: 400 }
      );
    }

    const normalizedQuery = normalizeText(rawQuery);
    let mongoCerts: AttendeeRecord[] = [];
    let mongoRsvpCerts: AttendeeRecord[] = [];
    if (process.env.MONGODB_URI) {
      try {
        const db = await getDb();
        mongoCerts = await db
          .collection<AttendeeRecord>("certificates")
          .find({}, { projection: { _id: 0 } })
          .toArray();
        const rsvpDocs = await db
          .collection<{
            ticketId: string;
            eventId: string;
            eventTitle: string;
            name: string;
            email: string;
            attended: boolean;
            responses?: Record<string, string | boolean>;
          }>("rsvps")
          .find({ attended: true }, { projection: { _id: 0 } })
          .toArray();
        mongoRsvpCerts = rsvpDocs.map((r) => ({
          id: r.ticketId,
          name: r.name,
          email: r.email,
          dept: typeof r.responses?.department === "string" ? r.responses.department : "",
          year: typeof r.responses?.year === "string" ? r.responses.year : "",
          teamName: typeof r.responses?.team_name === "string" ? r.responses.team_name : "",
          certType:
            typeof r.responses?.certificate_type === "string"
              ? r.responses.certificate_type
              : "Participation",
          eventId: r.eventId,
          eventName: r.eventTitle,
          eventDate: r.eventId === "gdg-run-dev-2026" ? "December 15, 2026" : "",
          issuedAt: r.eventId === "gdg-run-dev-2026" ? "December 17, 2026" : "",
          attended: r.attended,
        }));
      } catch {
        // Fallback to static attendeesData if MongoDB is unavailable
      }
    }
    const records = [...mongoCerts, ...mongoRsvpCerts, ...(attendeesData as AttendeeRecord[])];

    // If no records in database
    if (!records || records.length === 0) {
      return NextResponse.json(
        {
          success: false,
          code: "DATA_PROCESSING",
          message:
            "Event attendee data is currently being processed. Please check back shortly or contact the GDG BPPIMT team.",
        },
        { status: 404 }
      );
    }

    // Determine if query is an email address format
    const isEmailQuery = normalizedQuery.includes("@");

    // Lookup attendee by Email OR Full Name (case-insensitive & multiple spaces tolerant)
    const match = records.find((item) => {
      if (eventId && item.eventId && item.eventId.toLowerCase() !== eventId.toLowerCase()) {
        return false;
      }

      // 1. Check if email matches (if attendee has an email)
      if (item.email && item.email.trim().toLowerCase() === normalizedQuery) {
        return true;
      }

      // 2. Check if clean name matches (e.g. "Sayim Mullick", "sayim mullick", "SAYIM MULLICK")
      if (item.name && normalizeText(item.name) === normalizedQuery) {
        return true;
      }

      // 3. Check if rawName from CSV matches
      if (item.rawName && normalizeText(item.rawName) === normalizedQuery) {
        return true;
      }

      return false;
    });

    if (!match) {
      return NextResponse.json(
        {
          success: false,
          code: "NOT_FOUND",
          message: `No verified attendee record found for "${rawQuery.replace(/[<>"']/g, "")}". Please make sure you are entering your exact name as given during attendance, or your registered email address.`,
        },
        { status: 404 }
      );
    }

    if (match.attended === false) {
      return NextResponse.json(
        {
          success: false,
          code: "NOT_ATTENDED",
          message:
            "Your registration was found, but physical attendance check-in was not recorded for this event. Certificates are issued exclusively to verified attendees.",
        },
        { status: 403 }
      );
    }

    // When certificate generation is temporarily on hold pending official template
    if (!CERTIFICATE_GENERATION_LIVE) {
      return NextResponse.json({
        success: false,
        code: "TEMPLATE_PENDING",
        verified: true,
        attendeeName: match.name,
        message: `Attendance confirmed for ${match.name}! Your record is verified in the official event roster. The official certificate template is currently being finalized with the design team. Certificate downloads will be enabled here as soon as the official template is released.`,
      });
    }

    const resolvedEventId = match.eventId || "gdg-bppimt-mc349m";
    try {
      const publicEvents = await getMergedPublicEvents();
      const matchedEvent = publicEvents.find((e) => e.id === resolvedEventId);
      if (matchedEvent && matchedEvent.certificateAvailable === false) {
        return NextResponse.json(
          {
            success: false,
            code: "CERT_CLOSED",
            message:
              "Certificates for this event are currently closed by the organizers.",
          },
          { status: 403 }
        );
      }
    } catch {
      // Ignore event lookup failure
    }

    // 3. PII Protection (Check 6.4 & 12):
    // Only return clear email if user proved knowledge by searching with that email.
    // Otherwise mask email to prevent student directory scraping.
    const safeEmail = isEmailQuery ? match.email : maskEmail(match.email);

    // Successful match
    return NextResponse.json({
      success: true,
      certificate: {
        certId: match.id || `GDG-BPPIMT-2026-${Math.floor(1000 + Math.random() * 9000)}`,
        eventId: resolvedEventId,
        name: match.name,
        email: safeEmail,
        dept: match.dept || "",
        year: match.year || "",
        teamName: match.teamName || "",
        certType: match.teamName === "RUNDEV001" && match.certType === "Winners" ? "Winners" : "Participation",
        eventName:
          match.eventName || "GDG On Campus BPPIMT — Featured Event & Workshop",
        eventDate: match.eventDate || "November 25, 2026",
        issuedDate: match.issuedAt || "November 28, 2026",
        organizerName: "Protyoy Bhandary",
        organizerRole: "GDG On Campus Organizer",
        chapterName: "Google Developer Groups on Campus • BPPIMT",
      },
    });
  } catch (error) {
    console.error("Certificate API error:", error);
    return NextResponse.json(
      {
        success: false,
        code: "SERVER_ERROR",
        message: "An unexpected error occurred while verifying certificate. Please try again.",
      },
      { status: 500 }
    );
  }
}

// 4. Method Enforcement (Check 5.6): Disallow non-POST requests cleanly
export async function GET() {
  return NextResponse.json(
    {
      success: false,
      code: "METHOD_NOT_ALLOWED",
      message: "GET method not allowed. Please send a POST request with attendance verification credentials.",
    },
    {
      status: 405,
      headers: {
        Allow: "POST",
      },
    }
  );
}
