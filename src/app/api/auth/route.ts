import { NextResponse } from "next/server";
import { createSessionToken, SESSION_COOKIE, verifyPin } from "@/lib/auth";
import { readDb, toPublicUser } from "@/lib/store";

const failedAttempts = new Map<string, { count: number; resetAt: number }>();

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for") || "local";
  const now = Date.now();
  const bucket = failedAttempts.get(ip);
  if (bucket && bucket.resetAt > now && bucket.count >= 8) {
    return NextResponse.json(
      { error: "Too many PIN attempts. Please wait a minute." },
      { status: 429 }
    );
  }

  let body: { pin?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const pin = String(body.pin || "").trim();
  if (!/^\d{4}$/.test(pin)) {
    return NextResponse.json(
      { error: "Enter a valid 4-digit PIN" },
      { status: 400 }
    );
  }

  const db = readDb();
  const user = db.users.find((u) => u.active && verifyPin(pin, u.pin_hash));
  if (!user) {
    const nextCount = bucket && bucket.resetAt > now ? bucket.count + 1 : 1;
    failedAttempts.set(ip, { count: nextCount, resetAt: now + 60_000 });
    return NextResponse.json({ error: "Invalid or disabled PIN" }, { status: 401 });
  }

  failedAttempts.delete(ip);
  const pub = toPublicUser(user);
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
