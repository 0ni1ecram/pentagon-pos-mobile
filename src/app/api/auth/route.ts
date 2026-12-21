import { NextResponse } from "next/server";
import {
  createSessionToken,
  SESSION_COOKIE,
  verifyPin,
} from "@/lib/auth";
import { dbListUsers, toPublicUser } from "@/lib/db";

const failedAttempts = new Map<string, { count: number; resetAt: number }>();
const MAX_ATTEMPTS = 8;
const WINDOW_MS = 1000 * 60 * 5;

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for") || "local";
  const now = Date.now();
  const entry = failedAttempts.get(ip);
  if (entry && entry.resetAt > now && entry.count >= MAX_ATTEMPTS) {
    return NextResponse.json(
      { error: "Too many failed PIN attempts. Try again in 5 minutes." },
      { status: 429 }
    );
  }

  let body: { pin?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const pin = String(body.pin || "").trim();
  if (!/^\d{4}$/.test(pin)) {
    return NextResponse.json(
      { error: "PIN must be exactly 4 digits" },
      { status: 400 }
    );
  }

  const users = dbListUsers();
  const matched = users.find((u) => u.active && verifyPin(pin, u.pin_hash));
  if (!matched) {
    const nextCount = entry && entry.resetAt > now ? entry.count + 1 : 1;
    failedAttempts.set(ip, { count: nextCount, resetAt: now + WINDOW_MS });
    return NextResponse.json(
      { error: "Invalid or disabled PIN" },
      { status: 401 }
    );
  }

  failedAttempts.delete(ip);
  const pub = toPublicUser(matched);
  const token = createSessionToken(pub);

  const res = NextResponse.json({ user: pub });
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
  return res;
}
