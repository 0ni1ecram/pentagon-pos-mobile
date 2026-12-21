import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import {
  dbFindProductBySku,
  dbGetProduct,
  dbUpdateProduct,
} from "@/lib/db";
import type { Product } from "@/lib/types";

export async function PUT(
  req: Request,
  { params }: { params: { id: string } }
) {
  const auth = requireAdmin();
  if (auth.error) return auth.error;

  const existing = dbGetProduct(params.id);
  if (!existing) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }

  let body: Partial<Product>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const nextSku =
    body.sku !== undefined ? String(body.sku).trim().toUpperCase() : existing.sku;
  if (!nextSku) {
    return NextResponse.json({ error: "SKU is required" }, { status: 400 });
  }
  if (dbFindProductBySku(nextSku, params.id)) {
    return NextResponse.json({ error: `SKU "${nextSku}" already exists` }, { status: 409 });
  }

  const updated = dbUpdateProduct({
    ...existing,
    sku: nextSku,
    name: body.name !== undefined ? String(body.name).trim() : existing.name,
    category:
      body.category !== undefined ? String(body.category).trim() : existing.category,
    spec: body.spec !== undefined ? String(body.spec).trim() : existing.spec,
    godown: body.godown !== undefined ? String(body.godown).trim() : existing.godown,
    bin: body.bin !== undefined ? String(body.bin).trim() : existing.bin,
    price: body.price !== undefined ? Number(body.price) : existing.price,
    cost_price:
      body.cost_price !== undefined ? Number(body.cost_price) : existing.cost_price,
    stock: body.stock !== undefined ? Math.round(Number(body.stock)) : existing.stock,
    min_stock:
      body.min_stock !== undefined ? Math.round(Number(body.min_stock)) : existing.min_stock,
    unit: body.unit !== undefined ? String(body.unit).trim() : existing.unit,
    active: body.active !== undefined ? Boolean(body.active) : existing.active,
  });

  return NextResponse.json(updated);
}
