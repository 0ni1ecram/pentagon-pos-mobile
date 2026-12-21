import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { dbQueryCustomers } from "@/lib/db";

export async function GET(req: Request) {
  const auth = requireAdmin();
  if (auth.error) return auth.error;

  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q") || undefined;
  const limit = Math.min(50, Math.max(1, Number(searchParams.get("limit") || "20")));
  return NextResponse.json(dbQueryCustomers(q, limit));
}
