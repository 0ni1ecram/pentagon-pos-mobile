import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import {
  dbCreateProduct,
  dbFindProductBySku,
  dbQueryProducts,
} from "@/lib/db";
import type { Product } from "@/lib/types";

export async function GET(req: Request) {
  const auth = requireAdmin();
  if (auth.error) return auth.error;

  const { searchParams } = new URL(req.url);
  const paginated = dbQueryProducts({
    q: searchParams.get("q") || undefined,
    category: searchParams.get("category") || undefined,
    godown: searchParams.get("godown") || undefined,
    status: (searchParams.get("status") as "all" | "active" | "disabled" | "low_stock") || "all",
    sort: searchParams.get("sort") || "popular",
    page: Number(searchParams.get("page") || "1"),
    limit: Number(searchParams.get("limit") || "50"),
  });

  return NextResponse.json(paginated);
}

export async function POST(req: Request) {
  const auth = requireAdmin();
  if (auth.error) return auth.error;

  let body: Partial<Product>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const name = String(body.name || "").trim();
  const sku = String(body.sku || "").trim().toUpperCase();
  const category = String(body.category || "General Hardware").trim();
  const price = Number(body.price);
  const costPrice = Number(body.cost_price ?? 0);
  const stock = Number(body.stock ?? 0);
  const minStock = Number(body.min_stock ?? 25);
  const unit = String(body.unit || "pcs").trim();

  if (!name) return NextResponse.json({ error: "Product name is required" }, { status: 400 });
  if (!sku) return NextResponse.json({ error: "SKU is required" }, { status: 400 });
  if (!Number.isFinite(price) || price < 0) {
    return NextResponse.json({ error: "Valid price is required" }, { status: 400 });
  }
  if (dbFindProductBySku(sku)) {
    return NextResponse.json({ error: `SKU "${sku}" already exists` }, { status: 409 });
  }

  const created = dbCreateProduct({
    id: `p${Date.now()}`,
    sku,
    name,
    category,
    spec: body.spec ? String(body.spec).trim() : undefined,
    godown: body.godown ? String(body.godown).trim() : "Godown-A",
    bin: body.bin ? String(body.bin).trim() : "A-01",
    price,
    cost_price: Number.isFinite(costPrice) && costPrice >= 0 ? costPrice : 0,
    stock: Number.isFinite(stock) && stock >= 0 ? Math.round(stock) : 0,
    min_stock: Number.isFinite(minStock) && minStock >= 0 ? Math.round(minStock) : 25,
    unit,
    active: body.active !== false,
  });

  return NextResponse.json(created, { status: 201 });
}
