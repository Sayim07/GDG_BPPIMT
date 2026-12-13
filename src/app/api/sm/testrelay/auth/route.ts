import { NextResponse } from "next/server";
import { isSameOriginRequest } from "@/lib/admin-auth";
import {
  createSmTestRelayToken,
  getSmTestRelaySession,
  SM_TESTRELAY_COOKIE_NAME,
  SM_TESTRELAY_SESSION_TTL_SECONDS,
  verifySmTestRelayCredentials,
} from "@/lib/sm-testrelay-auth";
import { SM_TESTRELAY_DISPLAY_NAME } from "@/lib/rundev-testrelay";

interface AttemptEntry {
  count: number;
  resetAt: number;
}
const attemptMap = new Map<string, AttemptEntry>();

function getClientIp(request: Request): string {
  const vercelIp = request.headers.get("x-vercel-forwarded-for");
  if (vercelIp) return vercelIp.split(",").pop()?.trim() || "127.0.0.1";
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const last = forwarded.split(",").pop()?.trim();
    if (last) return last;
  }
  return request.headers.get("x-real-ip")?.trim() || "127.0.0.1";
}

function checkRateLimit(ip: string, limit = 10, windowMs = 5 * 60_000) {
  const now = Date.now();
  if (attemptMap.size > 1000) {
    for (const [key, val] of attemptMap.entries()) {
      if (val.resetAt <= now) attemptMap.delete(key);
    }
  }
  const existing = attemptMap.get(ip);
  if (!existing || existing.resetAt <= now) {
    attemptMap.set(ip, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfter: 0 };
  }
  if (existing.count >= limit) {
    return { allowed: false, retryAfter: Math.ceil((existing.resetAt - now) / 1000) };
  }
  existing.count += 1;
  return { allowed: true, retryAfter: 0 };
}

export async function GET() {
  const session = await getSmTestRelaySession();
  return NextResponse.json({ authenticated: Boolean(session), name: session?.name ?? null });
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ success: false, message: "Forbidden origin" }, { status: 403 });
  }

  const rl = checkRateLimit(getClientIp(request));
  if (!rl.allowed) {
    return NextResponse.json(
      { success: false, message: "Too many attempts. Please wait a few minutes." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfter) } }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ success: false, message: "Invalid request payload." }, { status: 400 });
  }

  const username = typeof body.username === "string" ? body.username : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!username.trim() || !password.trim()) {
    return NextResponse.json(
      { success: false, message: "Name and password are both required." },
      { status: 400 }
    );
  }

  if (!verifySmTestRelayCredentials(username, password)) {
    return NextResponse.json(
      { success: false, message: "Access denied. Incorrect name or password." },
      { status: 401 }
    );
  }

  const response = NextResponse.json({ success: true, name: SM_TESTRELAY_DISPLAY_NAME });
  response.cookies.set(SM_TESTRELAY_COOKIE_NAME, createSmTestRelayToken(), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SM_TESTRELAY_SESSION_TTL_SECONDS,
  });
  return response;
}

export async function DELETE(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ success: false, message: "Forbidden origin" }, { status: 403 });
  }
  const response = NextResponse.json({ success: true });
  response.cookies.set(SM_TESTRELAY_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return response;
}
