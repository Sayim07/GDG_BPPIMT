import crypto from "node:crypto";
import { cookies } from "next/headers";
import teamData from "@/data/team.json";
import { TeamMember } from "@/types/schema";

export const ADMIN_COOKIE_NAME = "gdg_admin_session";
const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours

export interface AdminSessionUser {
  id: string;
  name: string;
  role: string;
  category: string;
  exp: number;
}

let ephemeralSigningSecret: string | null = null;

function getSigningSecret(): string {
  const envSecret =
    process.env.ADMIN_SESSION_SECRET || process.env.NEXTAUTH_SECRET;
  if (envSecret) return envSecret;
  if (!ephemeralSigningSecret) {
    ephemeralSigningSecret = crypto.randomBytes(32).toString("hex");
  }
  return ephemeralSigningSecret;
}

/**
 * CSRF Protection (Check 6.5): Verify Origin matches Host on state-changing requests.
 */
export function isSameOriginRequest(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true; // Non-browser or same-origin navigation without Origin header
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  if (!host) return false;
  try {
    const parsedOrigin = new URL(origin);
    return parsedOrigin.host.toLowerCase() === host.toLowerCase();
  } catch {
    return false;
  }
}

function getExpectedPassword(): string | null {
  const pwd = process.env.ADMIN_PASSWORD?.trim();
  return pwd ? pwd : null;
}

function normalizeName(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

export function findAuthorizedMember(username: string): TeamMember | null {
  const normalized = normalizeName(username);
  if (!normalized) return null;
  const members = (teamData as TeamMember[]) || [];
  return (
    members.find((m) => normalizeName(m.name) === normalized) || null
  );
}

export function verifyAdminPassword(inputPassword: string): boolean {
  const expected = getExpectedPassword();
  if (!expected) return false;
  const inputHash = crypto.createHash("sha256").update(inputPassword).digest();
  const expectedHash = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(inputHash, expectedHash);
}

export function createSessionToken(member: TeamMember): string {
  const payload: AdminSessionUser = {
    id: member.id,
    name: member.name,
    role: member.role,
    category: member.category || "core",
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | undefined): AdminSessionUser | null {
  if (!token || !token.includes(".")) return null;
  const [encoded, sig] = token.split(".");
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as AdminSessionUser;
    if (!parsed?.name || !parsed?.exp) return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function getAdminSession(): Promise<AdminSessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}
