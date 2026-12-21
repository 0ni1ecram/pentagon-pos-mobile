import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { dbListOrders } from "@/lib/db";

export async function GET() {
  const auth = requireAdmin();
  if (auth.error) return auth.error;
  return NextResponse.json(dbListOrders());
}
