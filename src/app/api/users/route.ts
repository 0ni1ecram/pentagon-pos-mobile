import { NextResponse } from "next/server";
import { hashPin, requireAdmin } from "@/lib/auth";
import { dbCreateUser, dbListUsers, toPublicUser } from "@/lib/db";
import type { Role } from "@/lib/types";

const VALID_ROLES: Role[] = ["Admin", "Cashier", "SalesPerson"];

export async function GET() {
  const auth = requireAdmin();
  if (auth.error) return auth.error;
  return NextResponse.json(dbListUsers().map(toPublicUser));
}

export async function POST(req: Request) {
  const auth = requireAdmin();
  if (auth.error) return auth.error;

  let body: { name?: string; role?: Role; pin_code?: string; active?: boolean };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const name = String(body.name || "").trim();
  const role = body.role as Role;
  const pin = String(body.pin_code || "").trim();

  if (!name) return NextResponse.json({ error: "Staff name is required" }, { status: 400 });
  if (!VALID_ROLES.includes(role)) {
    return NextResponse.json({ error: "Invalid role" }, { status: 400 });
  }
  if (!/^\d{4}$/.test(pin)) {
    return NextResponse.json({ error: "PIN must be exactly 4 digits" }, { status: 400 });
  }

  const pinHash = hashPin(pin);
  if (dbListUsers().some((u) => u.pin_hash === pinHash)) {
    return NextResponse.json({ error: "That 4-digit PIN is already in use" }, { status: 409 });
  }

  const created = dbCreateUser({
    id: `u${Date.now()}`,
    name,
    role,
    pin_hash: pinHash,
    active: body.active !== false,
    created_at: new Date().toISOString(),
  });
  return NextResponse.json(toPublicUser(created), { status: 201 });
}
