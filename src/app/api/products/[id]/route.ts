import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { readDb, writeDb } from "@/lib/store";
import type { Product } from "@/lib/types";

export async function PUT(
  req: Request,
  { params }: { params: { id: string } }
) {
  const auth = requireAdmin();
  if (auth.error) return auth.error;

  let body: Partial<Product>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const db = readDb();
  const idx = db.products.findIndex((p) => p.id === params.id);
  if (idx === -1) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }

  const current = db.products[idx];
  const name = body.name !== undefined ? String(body.name).trim() : current.name;
  const sku = body.sku !== undefined ? String(body.sku).trim().toUpperCase() : current.sku;
  const category = body.category !== undefined ? String(body.category).trim() : current.category;
  const price = body.price !== undefined ? Number(body.price) : current.price;
  const costPrice = body.cost_price !== undefined ? Number(body.cost_price) : current.cost_price;
  const stock = body.stock !== undefined ? Number(body.stock) : current.stock;
  const minStock = body.min_stock !== undefined ? Number(body.min_stock) : current.min_stock;
  const unit = body.unit !== undefined ? String(body.unit).trim() || "pcs" : current.unit;

  if (!name) return NextResponse.json({ error: "Product name is required" }, { status: 400 });
  if (!sku) return NextResponse.json({ error: "SKU is required" }, { status: 400 });
  if (!category) return NextResponse.json({ error: "Category is required" }, { status: 400 });
  if (!Number.isFinite(price) || price <= 0) {
    return NextResponse.json({ error: "Price must be greater than 0" }, { status: 400 });
  }
  if (db.products.some((p) => p.id !== params.id && p.sku.toUpperCase() === sku)) {
    return NextResponse.json({ error: `SKU "${sku}" already exists` }, { status: 409 });
  }

  const updated: Product = {
    ...current,
    name,
    sku,
    category,
    price,
    cost_price: Number.isFinite(costPrice) && costPrice >= 0 ? costPrice : current.cost_price,
    stock: Number.isFinite(stock) && stock >= 0 ? Math.round(stock) : current.stock,
    min_stock: Number.isFinite(minStock) && minStock >= 0 ? Math.round(minStock) : current.min_stock,
    unit,
    active: body.active !== undefined ? Boolean(body.active) : current.active,
  };

  db.products[idx] = updated;
  writeDb(db);
  return NextResponse.json(updated);
}

export async function DELETE(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const auth = requireAdmin();
  if (auth.error) return auth.error;

  const db = readDb();
  const idx = db.products.findIndex((p) => p.id === params.id);
  if (idx === -1) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }
  db.products.splice(idx, 1);
  writeDb(db);
  return NextResponse.json({ ok: true });
}
