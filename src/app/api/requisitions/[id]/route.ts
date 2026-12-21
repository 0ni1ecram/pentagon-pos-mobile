import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { dbUpdateRequisitionStatus } from "@/lib/db";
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

  const updated = dbUpdateRequisitionStatus(params.id, body.status);
  if (!updated) {
    return NextResponse.json({ error: "Requisition not found" }, { status: 404 });
  }
  return NextResponse.json(updated);
}
