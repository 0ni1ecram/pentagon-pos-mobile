import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { readDb, writeDb } from "@/lib/store";
import type { Product } from "@/lib/types";

export async function GET() {
  const auth = requireAdmin();
  if (auth.error) return auth.error;
  const db = readDb();
  return NextResponse.json(db.products);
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
  const category = String(body.category || "").trim();
  const price = Number(body.price);
  const costPrice = Number(body.cost_price ?? 0);
  const stock = Number(body.stock ?? 0);
  const minStock = Number(body.min_stock ?? 20);
  const unit = String(body.unit || "pcs").trim() || "pcs";

  if (!name) return NextResponse.json({ error: "Product name is required" }, { status: 400 });
  if (!sku) return NextResponse.json({ error: "SKU is required" }, { status: 400 });
  if (!category) return NextResponse.json({ error: "Category is required" }, { status: 400 });
  if (!Number.isFinite(price) || price <= 0) {
    return NextResponse.json({ error: "Price must be greater than 0" }, { status: 400 });
  }
  if (!Number.isFinite(stock) || stock < 0) {
    return NextResponse.json({ error: "Stock must be 0 or more" }, { status: 400 });
  }

  const db = readDb();
  if (db.products.some((p) => p.sku.toUpperCase() === sku)) {
    return NextResponse.json({ error: `SKU "${sku}" already exists` }, { status: 409 });
  }

  const created: Product = {
    id: `p${Date.now()}`,
    sku,
    name,
    category,
    price,
    cost_price: Number.isFinite(costPrice) && costPrice >= 0 ? costPrice : 0,
    stock: Math.round(stock),
    min_stock: Number.isFinite(minStock) && minStock >= 0 ? Math.round(minStock) : 20,
    unit,
    active: body.active !== false,
  };

  db.products.unshift(created);
  writeDb(db);
  return NextResponse.json(created, { status: 201 });
}
