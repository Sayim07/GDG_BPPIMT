import crypto from "node:crypto";
import { cookies } from "next/headers";
import { SM_TESTRELAY_DISPLAY_NAME } from "@/lib/rundev-testrelay";

export const SM_TESTRELAY_COOKIE_NAME = "gdg_sm_testrelay";
const SESSION_TTL_SECONDS = 60 * 60 * 6; // 6 hours
const TEST_RELAY_USERNAME = SM_TESTRELAY_DISPLAY_NAME;
const TEST_RELAY_PASSWORD = SM_TESTRELAY_DISPLAY_NAME;

export interface SmTestRelaySession {
  name: string;
  exp: number;
}

function digest(value: string): Buffer {
  return crypto.createHash("sha256").update(value).digest();
}

function safeEqual(a: string, b: string): boolean {
  return crypto.timingSafeEqual(digest(a), digest(b));
}

function getSigningSecret(): string {
  const envSecret = process.env.SM_TESTRELAY_SECRET || process.env.ADMIN_SESSION_SECRET;
  if (envSecret) return envSecret;
  // Deterministic fallback so tokens stay valid across serverless instances.
  return crypto.createHash("sha256").update("gdg-sm-testrelay-v1").digest("hex");
}

export function verifySmTestRelayCredentials(username: string, password: string): boolean {
  const normalizedName = username.trim().toLowerCase();
  const normalizedPassword = password.trim();
  return (
    safeEqual(normalizedName, TEST_RELAY_USERNAME) &&
    safeEqual(normalizedPassword, TEST_RELAY_PASSWORD)
  );
}

export function createSmTestRelayToken(): string {
  const payload: SmTestRelaySession = {
    name: SM_TESTRELAY_DISPLAY_NAME,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySmTestRelayToken(token: string | undefined): SmTestRelaySession | null {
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
    ) as SmTestRelaySession;
    if (!parsed?.exp) return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function getSmTestRelaySession(): Promise<SmTestRelaySession | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SM_TESTRELAY_COOKIE_NAME)?.value;
  return verifySmTestRelayToken(token);
}

export const SM_TESTRELAY_SESSION_TTL_SECONDS = SESSION_TTL_SECONDS;
