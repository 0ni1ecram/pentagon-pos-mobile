import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { readDb, writeDb } from "@/lib/store";
import type { StoreSettings } from "@/lib/types";

export async function GET() {
  const auth = requireAdmin();
  if (auth.error) return auth.error;
  const db = readDb();
  return NextResponse.json(db.settings);
}

export async function PUT(req: Request) {
  const auth = requireAdmin();
  if (auth.error) return auth.error;

  let body: Partial<StoreSettings>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const db = readDb();
  const vatRate = body.vat_rate !== undefined ? Number(body.vat_rate) : db.settings.vat_rate;
  if (!Number.isFinite(vatRate) || vatRate < 0 || vatRate > 50) {
    return NextResponse.json({ error: "VAT rate must be between 0% and 50%" }, { status: 400 });
  }

  db.settings = {
    store_name: String(body.store_name ?? db.settings.store_name).trim() || "Pentagon POS",
    branch_name: String(body.branch_name ?? db.settings.branch_name).trim() || "Main Branch",
    currency: String(body.currency ?? db.settings.currency).trim() || "Tsh",
    vat_rate: vatRate,
    include_vat_default:
      body.include_vat_default !== undefined
        ? Boolean(body.include_vat_default)
        : db.settings.include_vat_default,
    low_stock_threshold:
      body.low_stock_threshold !== undefined && Number(body.low_stock_threshold) >= 0
        ? Math.round(Number(body.low_stock_threshold))
        : db.settings.low_stock_threshold,
  };

  writeDb(db);
  return NextResponse.json(db.settings);
}
