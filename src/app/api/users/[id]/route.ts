import { NextResponse } from "next/server";
import { hashPin, requireAdmin, verifyPin } from "@/lib/auth";
import { readDb, toPublicUser, writeDb } from "@/lib/store";
import type { Role } from "@/lib/types";

const VALID_ROLES: Role[] = ["Admin", "Cashier", "SalesPerson"];

export async function PUT(
  req: Request,
  { params }: { params: { id: string } }
) {
  const auth = requireAdmin();
  if (auth.error) return auth.error;

  let body: { name?: string; role?: Role; pin_code?: string; active?: boolean };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const db = readDb();
  const idx = db.users.findIndex((u) => u.id === params.id);
  if (idx === -1) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const current = db.users[idx];
  const name = body.name !== undefined ? String(body.name).trim() : current.name;
  const role = body.role !== undefined ? body.role : current.role;
  const active = body.active !== undefined ? Boolean(body.active) : current.active;

  if (!name) return NextResponse.json({ error: "Staff name is required" }, { status: 400 });
  if (!VALID_ROLES.includes(role)) {
    return NextResponse.json({ error: "Invalid role" }, { status: 400 });
  }

  const activeAdmins = db.users.filter((u) => u.role === "Admin" && u.active);
  const wouldRemoveLastAdmin =
    current.role === "Admin" &&
    current.active &&
    (role !== "Admin" || !active) &&
    activeAdmins.length <= 1;

  if (wouldRemoveLastAdmin) {
    return NextResponse.json(
      { error: "Cannot demote or disable the last active Admin" },
      { status: 400 }
    );
  }

  let pinHash = current.pin_hash;
  if (body.pin_code !== undefined && String(body.pin_code).trim() !== "") {
    const pin = String(body.pin_code).trim();
    if (!/^\d{4}$/.test(pin)) {
      return NextResponse.json({ error: "New PIN must be exactly 4 digits" }, { status: 400 });
    }
    if (db.users.some((u) => u.id !== params.id && verifyPin(pin, u.pin_hash))) {
      return NextResponse.json({ error: "That 4-digit PIN is already in use" }, { status: 409 });
    }
    pinHash = hashPin(pin);
  }

  db.users[idx] = { ...current, name, role, active, pin_hash: pinHash };
  writeDb(db);
  return NextResponse.json(toPublicUser(db.users[idx]));
}

export async function DELETE(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const auth = requireAdmin();
  if (auth.error) return auth.error;

  if (auth.session.sub === params.id) {
    return NextResponse.json(
      { error: "You cannot delete your own active Admin account" },
      { status: 400 }
    );
  }

  const db = readDb();
  const idx = db.users.findIndex((u) => u.id === params.id);
  if (idx === -1) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const target = db.users[idx];
  const remainingAdmins = db.users.filter(
    (u) => u.id !== params.id && u.role === "Admin" && u.active
  );
  if (target.role === "Admin" && remainingAdmins.length === 0) {
    return NextResponse.json(
      { error: "Cannot delete the last active Admin" },
      { status: 400 }
    );
  }

  db.users.splice(idx, 1);
  writeDb(db);
  return NextResponse.json({ ok: true });
}
