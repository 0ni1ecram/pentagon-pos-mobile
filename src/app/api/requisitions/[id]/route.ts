import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { readDb, writeDb } from "@/lib/store";
import type { RequisitionStatus } from "@/lib/types";

const VALID: RequisitionStatus[] = ["requested", "picking", "dispatched", "received"];

export async function PATCH(
  req: Request,
  { params }: { params: { id: string } }
) {
  const auth = requireAdmin();
  if (auth.error) return auth.error;

  let body: { status?: RequisitionStatus };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (!body.status || !VALID.includes(body.status)) {
    return NextResponse.json({ error: "Invalid status" }, { status: 400 });
  }

  const db = readDb();
  const idx = db.requisitions.findIndex((r) => r.id === params.id);
  if (idx === -1) {
    return NextResponse.json({ error: "Requisition not found" }, { status: 404 });
  }
  db.requisitions[idx] = { ...db.requisitions[idx], status: body.status };
  writeDb(db);
  return NextResponse.json(db.requisitions[idx]);
}
