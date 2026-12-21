import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import {
  dbCreateProforma,
  dbGetSettings,
  dbNextProformaNumber,
  dbQueryProformas,
} from "@/lib/db";
import type { OrderItem, ProformaInvoice } from "@/lib/types";

export async function GET(req: Request) {
  const auth = requireAdmin();
  if (auth.error) return auth.error;

  const { searchParams } = new URL(req.url);
  const res = dbQueryProformas({
    q: searchParams.get("q") || undefined,
    page: Number(searchParams.get("page") || "1"),
    limit: Number(searchParams.get("limit") || "25"),
  });
  return NextResponse.json(res);
}

export async function POST(req: Request) {
  const auth = requireAdmin();
  if (auth.error) return auth.error;

  let body: {
    customer_name?: string;
    customer_tin?: string;
    customer_contact?: string;
    payment_terms?: string;
    valid_days?: number;
    include_vat?: boolean;
    notes?: string;
    items?: OrderItem[];
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const customerName = String(body.customer_name || "").trim();
  if (!customerName) {
    return NextResponse.json(
      { error: "Customer or company name is required" },
      { status: 400 }
    );
  }
  const items = Array.isArray(body.items)
    ? body.items.filter((i) => i.quantity > 0)
    : [];
  if (items.length === 0) {
    return NextResponse.json({ error: "Add at least one item" }, { status: 400 });
  }

  const settings = dbGetSettings();
  const vatRate = settings.vat_rate;
  const includeVat = body.include_vat !== false;
  const subtotal = Number(
    items.reduce((s, i) => s + i.price * i.quantity, 0).toFixed(2)
  );
  const vatAmount = includeVat
    ? Number(((subtotal * vatRate) / 100).toFixed(2))
    : 0;
  const total = Number((subtotal + vatAmount).toFixed(2));
  const validDays = Number(body.valid_days) > 0 ? Number(body.valid_days) : 14;
  const validDate = new Date(Date.now() + validDays * 86_400_000)
    .toISOString()
    .slice(0, 10);

  const created: ProformaInvoice = dbCreateProforma({
    id: `pi${Date.now()}`,
    proforma_number: dbNextProformaNumber(),
    customer_name: customerName,
    customer_tin: body.customer_tin ? String(body.customer_tin).trim() : undefined,
    customer_contact: body.customer_contact
      ? String(body.customer_contact).trim()
      : undefined,
    payment_terms: String(body.payment_terms || "Cash / Bank Transfer").trim(),
    valid_days: validDays,
    valid_until: validDate,
    prepared_by: auth.session.name,
    notes: body.notes ? String(body.notes).trim() : undefined,
    items,
    subtotal,
    include_vat: includeVat,
    vat_rate: vatRate,
    vat_amount: vatAmount,
    total,
    status: "issued",
    created_at: new Date().toISOString(),
  });

  return NextResponse.json(created, { status: 201 });
}
