import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { dbUpdateProformaStatus } from "@/lib/db";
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

  const updated = dbUpdateProformaStatus(params.id, body.status);
  if (!updated) {
    return NextResponse.json({ error: "Proforma not found" }, { status: 404 });
  }
  return NextResponse.json(updated);
}
