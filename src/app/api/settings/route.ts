import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { dbGetSettings, dbSaveSettings } from "@/lib/db";
import type { StoreSettings } from "@/lib/types";

export async function GET() {
  const auth = requireAdmin();
  if (auth.error) return auth.error;
  return NextResponse.json(dbGetSettings());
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

  const cur = dbGetSettings();
  const vatRate =
    body.vat_rate !== undefined ? Number(body.vat_rate) : cur.vat_rate;
  if (!Number.isFinite(vatRate) || vatRate < 0 || vatRate > 50) {
    return NextResponse.json(
      { error: "VAT rate must be between 0% and 50%" },
      { status: 400 }
    );
  }

  const saved = dbSaveSettings({
    store_name: body.store_name ? String(body.store_name).trim() : cur.store_name,
    branch_name: body.branch_name ? String(body.branch_name).trim() : cur.branch_name,
    currency: body.currency ? String(body.currency).trim() : cur.currency,
    vat_rate: vatRate,
    include_vat_default:
      body.include_vat_default !== undefined
        ? Boolean(body.include_vat_default)
        : cur.include_vat_default,
    low_stock_threshold:
      body.low_stock_threshold !== undefined
        ? Math.max(0, Math.round(Number(body.low_stock_threshold)))
        : cur.low_stock_threshold,
  });

  return NextResponse.json(saved);
}
