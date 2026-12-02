import { NextResponse } from "next/server";
import { getAdminSession, isSameOriginRequest } from "@/lib/admin-auth";
import { getDb } from "@/lib/mongodb";
import { AttendeeRecord } from "@/app/api/certificate/route";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
  }

  if (!process.env.MONGODB_URI) {
    return NextResponse.json({ success: true, certificates: [] });
  }

  try {
    const db = await getDb();
    const certificates = await db
      .collection<AttendeeRecord>("certificates")
      .find({}, { projection: { _id: 0 } })
      .sort({ issuedAt: -1 })
      .toArray();
    return NextResponse.json({ success: true, certificates });
  } catch {
    return NextResponse.json({ success: false, certificates: [] }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ success: false, message: "Forbidden origin" }, { status: 403 });
  }
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
  }
  if (!process.env.MONGODB_URI) {
    return NextResponse.json(
      { success: false, message: "MONGODB_URI is not configured." },
      { status: 503 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ success: false, message: "Invalid JSON" }, { status: 400 });
  }

  const eventId =
    typeof body.eventId === "string" && body.eventId.trim()
      ? body.eventId.trim().slice(0, 120)
      : "gdg-bppimt-mc349m";
  const eventName =
    typeof body.eventName === "string" && body.eventName.trim()
      ? body.eventName.trim().slice(0, 200)
      : "GDG On Campus BPPIMT Event";
  const eventDate =
    typeof body.eventDate === "string" && body.eventDate.trim()
      ? body.eventDate.trim().slice(0, 80)
      : new Date().toLocaleDateString("en-US", {
          month: "long",
          day: "numeric",
          year: "numeric",
        });

  const rawEntries = Array.isArray(body.entries) ? body.entries : [];
  const issuedAt = new Date().toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  const records: AttendeeRecord[] = [];
  for (const item of rawEntries) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const name = typeof rec.name === "string" ? rec.name.trim().slice(0, 120) : "";
    const email = typeof rec.email === "string" ? rec.email.trim().toLowerCase().slice(0, 160) : "";
    if (!name) continue;
    const suffix = Math.random().toString(36).slice(2, 7).toUpperCase();
    records.push({
      id: `GDG-CERT-${suffix}`,
      name,
      email,
      dept: typeof rec.dept === "string" ? rec.dept.trim().slice(0, 40) : "",
      year: typeof rec.year === "string" ? rec.year.trim().slice(0, 30) : "",
      attended: true,
      eventId,
      eventName,
      eventDate,
      issuedAt,
    });
  }

  if (records.length === 0) {
    return NextResponse.json(
      { success: false, message: "Please provide at least one valid recipient name." },
      { status: 400 }
    );
  }

  try {
    const db = await getDb();
    await db.collection("certificates").insertMany(records);
    return NextResponse.json({
      success: true,
      insertedCount: records.length,
      certificates: records,
    });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        message: err instanceof Error ? err.message : "Failed to save certificates.",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ success: false, message: "Forbidden origin" }, { status: 403 });
  }
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
  }
  if (!process.env.MONGODB_URI) {
    return NextResponse.json(
      { success: false, message: "MONGODB_URI is not configured." },
      { status: 503 }
    );
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id")?.trim();
  if (!id) {
    return NextResponse.json({ success: false, message: "Certificate id is required" }, { status: 400 });
  }

  try {
    const db = await getDb();
    await db.collection("certificates").deleteOne({ id });
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ success: false, message: "Delete failed" }, { status: 500 });
  }
}
