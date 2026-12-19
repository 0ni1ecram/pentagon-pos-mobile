import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { readDb, writeDb } from "@/lib/store";
import type { ProformaStatus } from "@/lib/types";

const VALID: ProformaStatus[] = ["draft", "issued", "converted"];

export async function PATCH(
  req: Request,
  { params }: { params: { id: string } }
) {
  const auth = requireAdmin();
  if (auth.error) return auth.error;

  let body: { status?: ProformaStatus };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (!body.status || !VALID.includes(body.status)) {
    return NextResponse.json({ error: "Invalid status" }, { status: 400 });
  }

  const db = readDb();
  const idx = db.proformas.findIndex((p) => p.id === params.id);
  if (idx === -1) {
    return NextResponse.json({ error: "Proforma not found" }, { status: 404 });
  }
  db.proformas[idx] = { ...db.proformas[idx], status: body.status };
  writeDb(db);
  return NextResponse.json(db.proformas[idx]);
}
