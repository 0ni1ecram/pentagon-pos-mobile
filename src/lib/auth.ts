import crypto from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import type { PublicStaffUser, Role } from "./types";

export const SESSION_COOKIE = "pentagon_pos_session";
const SECRET =
  process.env.SESSION_SECRET || "pentagon-pos-dev-signing-secret-v1";

export function hashPin(pin: string): string {
  return crypto
    .createHmac("sha256", SECRET)
    .update(`pin:${pin}`)
    .digest("hex");
}

export function verifyPin(pin: string, hash: string): boolean {
  const candidate = hashPin(pin);
  if (candidate.length !== hash.length) return false;
  return crypto.timingSafeEqual(Buffer.from(candidate), Buffer.from(hash));
}

interface SessionPayload {
  sub: string;
  name: string;
  role: Role;
  exp: number;
}

export function createSessionToken(user: PublicStaffUser): string {
  const payload: SessionPayload = {
    sub: user.id,
    name: user.name,
    role: user.role,
    exp: Date.now() + 1000 * 60 * 60 * 12, // 12h
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto
    .createHmac("sha256", SECRET)
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function parseSessionToken(token: string | undefined): SessionPayload | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expected = crypto
    .createHmac("sha256", SECRET)
    .update(encoded)
    .digest("base64url");
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
    return null;
  }
  try {
    const payload = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as SessionPayload;
    if (!payload.exp || payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

export function getSession(): SessionPayload | null {
  const cookieStore = cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  return parseSessionToken(token);
}

export function requireAdmin():
  | { session: SessionPayload; error: null }
  | { session: null; error: NextResponse } {
  const session = getSession();
  if (!session) {
    return {
      session: null,
      error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }
  if (session.role !== "Admin") {
    return {
      session: null,
      error: NextResponse.json({ error: "Admin access required" }, { status: 403 }),
    };
  }
  return { session, error: null };
}
