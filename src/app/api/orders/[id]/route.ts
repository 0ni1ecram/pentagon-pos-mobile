import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { dbUpdateOrderStatus } from "@/lib/db";
import type { OrderStatus } from "@/lib/types";

const VALID: OrderStatus[] = ["pending", "preparing", "paid", "completed"];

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
  if (!body.status || !VALID.includes(body.status)) {
    return NextResponse.json({ error: "Invalid order status" }, { status: 400 });
  }

  const updated = dbUpdateOrderStatus(params.id, body.status);
  if (!updated) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }
  return NextResponse.json(updated);
}
