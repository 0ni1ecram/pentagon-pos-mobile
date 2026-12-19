import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { readDb, writeDb } from "@/lib/store";
import type { OrderStatus } from "@/lib/types";

const VALID_STATUSES: OrderStatus[] = ["pending", "preparing", "paid", "completed"];

export async function PATCH(
  req: Request,
  { params }: { params: { id: string } }
) {
  const auth = requireAdmin();
  if (auth.error) return auth.error;

  let body: { status?: OrderStatus };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!body.status || !VALID_STATUSES.includes(body.status)) {
    return NextResponse.json({ error: "Invalid order status" }, { status: 400 });
  }

  const db = readDb();
  const idx = db.orders.findIndex((o) => o.id === params.id);
  if (idx === -1) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  const order = db.orders[idx];
  const paidAt =
    (body.status === "paid" || body.status === "completed") && !order.paid_at
      ? new Date().toISOString()
      : order.paid_at;

  db.orders[idx] = { ...order, status: body.status, paid_at: paidAt };
  writeDb(db);
  return NextResponse.json(db.orders[idx]);
}
