import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { getDb } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

interface DownloadEventBody {
  certId?: string;
  eventId?: string;
  eventName?: string;
  attendeeName?: string;
  format?: "png" | "pdf";
}

export async function POST(request: Request) {
  let body: DownloadEventBody;
  try {
    body = (await request.json()) as DownloadEventBody;
  } catch {
    return NextResponse.json({ success: false, message: "Invalid JSON" }, { status: 400 });
  }

  const certId = typeof body.certId === "string" ? body.certId.trim().slice(0, 120) : "";
  const eventId = typeof body.eventId === "string" ? body.eventId.trim().slice(0, 120) : "unknown";
  const eventName =
    typeof body.eventName === "string" && body.eventName.trim()
      ? body.eventName.trim().slice(0, 200)
      : "GDG Event Certificate";
  const attendeeName =
    typeof body.attendeeName === "string" ? body.attendeeName.trim().slice(0, 120) : "";
  const format = body.format === "pdf" ? "pdf" : "png";

  if (!certId) {
    return NextResponse.json({ success: false, message: "certId is required" }, { status: 400 });
  }

  try {
    const db = await getDb();
    await db.collection("certificate_downloads").insertOne({
      certId,
      eventId,
      eventName,
      attendeeName,
      format,
      downloadedAt: new Date().toISOString(),
    });
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ success: false, message: "Tracking unavailable" }, { status: 200 });
  }
}

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
  }

  try {
    const db = await getDb();
    const col = db.collection("certificate_downloads");

    const [totalDownloads, uniqueCerts, byEventRaw] = await Promise.all([
      col.countDocuments(),
      col.distinct("certId"),
      col
        .aggregate([
          {
            $group: {
              _id: { eventId: "$eventId", eventName: "$eventName" },
              downloads: { $sum: 1 },
              uniqueCerts: { $addToSet: "$certId" },
              lastDownloadedAt: { $max: "$downloadedAt" },
            },
          },
          { $sort: { lastDownloadedAt: -1 } },
        ])
        .toArray(),
    ]);

    const byEvent = byEventRaw.map((row) => ({
      eventId: String(row._id?.eventId || "unknown"),
      eventName: String(row._id?.eventName || "GDG Event Certificate"),
      downloads: Number(row.downloads || 0),
      uniqueAttendees: Array.isArray(row.uniqueCerts) ? row.uniqueCerts.length : 0,
      lastDownloadedAt: row.lastDownloadedAt ? String(row.lastDownloadedAt) : null,
    }));

    return NextResponse.json({
      success: true,
      totalDownloads,
      uniqueCertificates: uniqueCerts.length,
      byEvent,
    });
  } catch {
    return NextResponse.json({
      success: false,
      totalDownloads: 0,
      uniqueCertificates: 0,
      byEvent: [],
    });
  }
}
