import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { readDb } from "@/lib/store";

export async function GET() {
  const auth = requireAdmin();
  if (auth.error) return auth.error;
  const db = readDb();
  return NextResponse.json(db.orders);
}
