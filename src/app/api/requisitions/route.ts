import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import {
  dbCreateRequisition,
  dbListRequisitions,
  dbNextRequisitionNumber,
} from "@/lib/db";
import type { OrderItem, WarehouseRequisition } from "@/lib/types";

export async function GET() {
  const auth = requireAdmin();
  if (auth.error) return auth.error;
  return NextResponse.json(dbListRequisitions());
}

export async function POST(req: Request) {
  const auth = requireAdmin();
  if (auth.error) return auth.error;

  let body: {
    source_warehouse?: string;
    destination?: string;
    priority?: "Standard" | "Urgent";
    notes?: string;
    items?: OrderItem[];
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const items = Array.isArray(body.items)
    ? body.items.filter((i) => i.quantity > 0)
    : [];
  if (items.length === 0) {
    return NextResponse.json({ error: "Add at least one item" }, { status: 400 });
  }

  const totalUnits = items.reduce((s, i) => s + i.quantity, 0);
  const estimatedValue = items.reduce((s, i) => s + i.price * i.quantity, 0);

  const created: WarehouseRequisition = dbCreateRequisition({
    id: `wr${Date.now()}`,
    req_number: dbNextRequisitionNumber(),
    source_warehouse: String(body.source_warehouse || "Godown-A (Main)").trim(),
    destination: String(body.destination || "Main Sales Counter").trim(),
    priority: body.priority === "Urgent" ? "Urgent" : "Standard",
    requested_by: auth.session.name,
    notes: body.notes ? String(body.notes).trim() : undefined,
    items,
    total_units: totalUnits,
    estimated_value: Number(estimatedValue.toFixed(2)),
    status: "requested",
    created_at: new Date().toISOString(),
  });

  return NextResponse.json(created, { status: 201 });
}
