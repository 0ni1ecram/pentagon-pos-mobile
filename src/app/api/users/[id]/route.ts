import { NextResponse } from "next/server";
import { hashPin, requireAdmin } from "@/lib/auth";
import {
  dbDeleteUser,
  dbGetUser,
  dbListUsers,
  dbUpdateUser,
  toPublicUser,
} from "@/lib/db";
import type { Role } from "@/lib/types";

const VALID_ROLES: Role[] = ["Admin", "Cashier", "SalesPerson"];

export async function PUT(
  req: Request,
  { params }: { params: { id: string } }
) {
  const auth = requireAdmin();
  if (auth.error) return auth.error;

  const current = dbGetUser(params.id);
  if (!current) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  let body: { name?: string; role?: Role; pin_code?: string; active?: boolean };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const nextRole = body.role ?? current.role;
  const nextActive = body.active ?? current.active;
  if (!VALID_ROLES.includes(nextRole)) {
    return NextResponse.json({ error: "Invalid role" }, { status: 400 });
  }

  const allUsers = dbListUsers();
  const activeAdmins = allUsers.filter((u) => u.role === "Admin" && u.active);
  if (
    current.role === "Admin" &&
    current.active &&
    (nextRole !== "Admin" || !nextActive) &&
    activeAdmins.length <= 1
  ) {
    return NextResponse.json(
      { error: "Cannot demote or disable the last active Admin" },
      { status: 400 }
    );
  }

  let nextPinHash = current.pin_hash;
  if (body.pin_code) {
    const pin = String(body.pin_code).trim();
    if (!/^\d{4}$/.test(pin)) {
      return NextResponse.json({ error: "PIN must be exactly 4 digits" }, { status: 400 });
    }
    nextPinHash = hashPin(pin);
    if (allUsers.some((u) => u.id !== params.id && u.pin_hash === nextPinHash)) {
      return NextResponse.json({ error: "That 4-digit PIN is already in use" }, { status: 409 });
    }
  }

  const updated = dbUpdateUser({
    ...current,
    name: body.name !== undefined ? String(body.name).trim() || current.name : current.name,
    role: nextRole,
    active: nextActive,
    pin_hash: nextPinHash,
  });
  return NextResponse.json(toPublicUser(updated));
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

  const target = dbGetUser(params.id);
  if (!target) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const remainingAdmins = dbListUsers().filter(
    (u) => u.id !== params.id && u.role === "Admin" && u.active
  );
  if (target.role === "Admin" && remainingAdmins.length === 0) {
    return NextResponse.json(
      { error: "Cannot delete the last active Admin" },
      { status: 400 }
    );
  }

  dbDeleteUser(params.id);
  return NextResponse.json({ ok: true });
}
