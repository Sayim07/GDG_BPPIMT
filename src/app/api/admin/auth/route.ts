import { NextResponse } from "next/server";
import {
  ADMIN_COOKIE_NAME,
  createSessionToken,
  findAuthorizedMember,
  getAdminSession,
  isSameOriginRequest,
  verifyAdminPassword,
} from "@/lib/admin-auth";

interface LoginAttemptEntry {
  count: number;
  resetAt: number;
}
const loginRateMap = new Map<string, LoginAttemptEntry>();

function getClientIp(request: Request): string {
  const vercelIp = request.headers.get("x-vercel-forwarded-for");
  if (vercelIp) return vercelIp.split(",").pop()?.trim() || "127.0.0.1";
  const realIp = request.headers.get("x-real-ip");
  if (realIp) return realIp.trim();
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const last = forwarded.split(",").pop()?.trim();
    if (last) return last;
  }
  return "127.0.0.1";
}

function checkLoginRateLimit(ip: string, limit = 10, windowMs = 5 * 60_000) {
  const now = Date.now();
  if (loginRateMap.size > 1000) {
    for (const [key, val] of loginRateMap.entries()) {
      if (val.resetAt <= now) loginRateMap.delete(key);
    }
  }
  const existing = loginRateMap.get(ip);
  if (!existing || existing.resetAt <= now) {
    loginRateMap.set(ip, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfter: 0 };
  }
  if (existing.count >= limit) {
    return {
      allowed: false,
      retryAfter: Math.ceil((existing.resetAt - now) / 1000),
    };
  }
  existing.count += 1;
  return { allowed: true, retryAfter: 0 };
}

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ authenticated: false, user: null }, { status: 200 });
  }
  return NextResponse.json({
    authenticated: true,
    user: {
      id: session.id,
      name: session.name,
      role: session.role,
      category: session.category,
    },
  });
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ success: false, message: "Forbidden origin" }, { status: 403 });
  }
  const ip = getClientIp(request);
  const rl = checkLoginRateLimit(ip);
  if (!rl.allowed) {
    return NextResponse.json(
      {
        success: false,
        message: "Too many login attempts. Please wait a few minutes and try again.",
      },
      {
        status: 429,
        headers: { "Retry-After": String(rl.retryAfter) },
      }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { success: false, message: "Invalid request payload." },
      { status: 400 }
    );
  }

  const username = typeof body.username === "string" ? body.username.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!username || !password || username.length > 80 || password.length > 120) {
    return NextResponse.json(
      { success: false, message: "Please enter both your team name and password." },
      { status: 400 }
    );
  }

  const member = findAuthorizedMember(username);
  const passwordValid = verifyAdminPassword(password);

  if (!member || !passwordValid) {
    return NextResponse.json(
      {
        success: false,
        message:
          "Access denied. Only verified GDG BPPIMT organizers, leads, or core members with the valid password can enter.",
      },
      { status: 401 }
    );
  }

  const token = createSessionToken(member);
  const response = NextResponse.json({
    success: true,
    user: {
      id: member.id,
      name: member.name,
      role: member.role,
      category: member.category || "core",
    },
  });

  response.cookies.set(ADMIN_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 12,
  });

  return response;
}

export async function DELETE(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ success: false, message: "Forbidden origin" }, { status: 403 });
  }
  const response = NextResponse.json({ success: true });
  response.cookies.set(ADMIN_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return response;
}
