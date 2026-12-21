"use client";

import {
  SEED_ORDERS,
  SEED_PRODUCTS,
  SEED_PROFORMAS,
  SEED_REQUISITIONS,
  SEED_SETTINGS,
} from "./seedData";
import type {
  Customer,
  Order,
  OrderItem,
  OrderStatus,
  PaginatedProducts,
  PaginatedProformas,
  Product,
  ProformaInvoice,
  ProformaStatus,
  PublicStaffUser,
  RequisitionStatus,
  Role,
  StoreSettings,
  WarehouseRequisition,
} from "./types";

const IS_STATIC = process.env.NEXT_PUBLIC_STATIC_EXPORT === "true";
const DB_KEY = "pentagon_pos_static_db_v2";
const SESSION_KEY = "pentagon_pos_static_session_v1";

interface StaticUser extends PublicStaffUser {
  pin_sig: string;
}

interface StaticDb {
  products: Product[];
  users: StaticUser[];
  orders: Order[];
  requisitions: WarehouseRequisition[];
  proformas: ProformaInvoice[];
  settings: StoreSettings;
}

function simplePinSig(pin: string): string {
  let h = 2166136261;
  const s = `pentagon-pos:${pin}`;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv1a_${(h >>> 0).toString(16)}`;
}

function seedStaticDb(): StaticDb {
  return {
    settings: { ...SEED_SETTINGS },
    users: [
      { id: "u1", name: "Admin", role: "Admin", pin_sig: simplePinSig("1234"), active: true, created_at: "2026-07-01T08:00:00.000Z" },
      { id: "u2", name: "Cashier", role: "Cashier", pin_sig: simplePinSig("2345"), active: true, created_at: "2026-07-02T08:00:00.000Z" },
      { id: "u3", name: "Sales", role: "SalesPerson", pin_sig: simplePinSig("3456"), active: true, created_at: "2026-07-03T08:00:00.000Z" },
    ],
    products: SEED_PRODUCTS.map((p) => ({ ...p })),
    orders: SEED_ORDERS.map((o) => ({ ...o })),
    requisitions: SEED_REQUISITIONS.map((r) => ({ ...r })),
    proformas: SEED_PROFORMAS.map((p) => ({ ...p })),
  };
}

function getStaticDb(): StaticDb {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StaticDb>;
      if (parsed.products && parsed.requisitions && parsed.proformas) {
        return parsed as StaticDb;
      }
    }
  } catch {
    // ignore
  }
  const seeded = seedStaticDb();
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(seeded));
  } catch {
    // ignore
  }
  return seeded;
}

function saveStaticDb(db: StaticDb): void {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(db));
  } catch {
    // ignore
  }
}

function stripUser(u: StaticUser): PublicStaffUser {
  return {
    id: u.id,
    name: u.name,
    role: u.role,
    active: u.active,
    created_at: u.created_at,
  };
}

export async function apiLogin(
  pin: string
): Promise<{ ok: boolean; user?: PublicStaffUser; error?: string }> {
  if (!IS_STATIC) {
    const res = await fetch("/api/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pin }),
    });
    const data = await res.json();
    return res.ok
      ? { ok: true, user: data.user }
      : { ok: false, error: data.error || "Invalid PIN" };
  }
  const db = getStaticDb();
  const sig = simplePinSig(pin);
  const user = db.users.find((u) => u.active && u.pin_sig === sig);
  if (!user) return { ok: false, error: "Invalid or disabled PIN" };
  const pub = stripUser(user);
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(pub));
  return { ok: true, user: pub };
}

export async function apiMe(): Promise<PublicStaffUser | null> {
  if (!IS_STATIC) {
    const res = await fetch("/api/auth/me");
    if (!res.ok) return null;
    const data = await res.json();
    return data.user || null;
  }
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PublicStaffUser;
    const db = getStaticDb();
    const user = db.users.find((u) => u.id === parsed.id && u.active);
    return user ? stripUser(user) : null;
  } catch {
    return null;
  }
}

export async function apiLogout(): Promise<void> {
  if (!IS_STATIC) {
    await fetch("/api/auth/logout", { method: "POST" });
    return;
  }
  sessionStorage.removeItem(SESSION_KEY);
}

export async function apiQueryProducts(opts: {
  q?: string;
  category?: string;
  godown?: string;
  status?: "all" | "active" | "disabled" | "low_stock";
  sort?: string;
  page?: number;
  limit?: number;
} = {}): Promise<PaginatedProducts> {
  if (!IS_STATIC) {
    const sp = new URLSearchParams();
    if (opts.q) sp.set("q", opts.q);
    if (opts.category && opts.category !== "All") sp.set("category", opts.category);
    if (opts.godown && opts.godown !== "All") sp.set("godown", opts.godown);
    if (opts.status && opts.status !== "all") sp.set("status", opts.status);
    if (opts.sort) sp.set("sort", opts.sort);
    sp.set("page", String(opts.page || 1));
    sp.set("limit", String(opts.limit || 50));
    const res = await fetch(`/api/products?${sp.toString()}`);
    if (res.ok) return await res.json();
    return { items: [], total: 0, page: 1, limit: 50, categories: [], godowns: [] };
  }
  const db = getStaticDb();
  const q = (opts.q || "").trim().toLowerCase();
  const filtered = db.products.filter((p) => {
    if (opts.category && opts.category !== "All" && p.category !== opts.category) return false;
    if (opts.godown && opts.godown !== "All" && (p.godown || "Godown-A") !== opts.godown) return false;
    if (opts.status === "active" && !p.active) return false;
    if (opts.status === "disabled" && p.active) return false;
    if (opts.status === "low_stock" && (!p.active || p.stock > p.min_stock)) return false;
    if (q && !p.name.toLowerCase().includes(q) && !p.sku.toLowerCase().includes(q) && !p.category.toLowerCase().includes(q)) return false;
    return true;
  });
  const page = opts.page || 1;
  const limit = opts.limit || 50;
  const start = (page - 1) * limit;
  const categories = Array.from(new Set(db.products.map((p) => p.category))).sort();
  const godowns = Array.from(new Set(db.products.map((p) => p.godown || "Godown-A"))).sort();
  return {
    items: filtered.slice(start, start + limit),
    total: filtered.length,
    page,
    limit,
    categories,
    godowns,
  };
}

export async function apiQueryProformas(opts: {
  q?: string;
  page?: number;
  limit?: number;
} = {}): Promise<PaginatedProformas> {
  if (!IS_STATIC) {
    const sp = new URLSearchParams();
    if (opts.q) sp.set("q", opts.q);
    sp.set("page", String(opts.page || 1));
    sp.set("limit", String(opts.limit || 25));
    const res = await fetch(`/api/proformas?${sp.toString()}`);
    if (res.ok) return await res.json();
    return { items: [], total: 0, page: 1, limit: 25 };
  }
  const db = getStaticDb();
  const q = (opts.q || "").trim().toLowerCase();
  const filtered = db.proformas.filter(
    (pf) =>
      !q ||
      pf.proforma_number.toLowerCase().includes(q) ||
      pf.customer_name.toLowerCase().includes(q) ||
      pf.prepared_by.toLowerCase().includes(q)
  );
  const page = opts.page || 1;
  const limit = opts.limit || 25;
  const start = (page - 1) * limit;
  return {
    items: filtered.slice(start, start + limit),
    total: filtered.length,
    page,
    limit,
  };
}

export async function apiQueryCustomers(q?: string): Promise<Customer[]> {
  if (!IS_STATIC) {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    sp.set("limit", "15");
    const res = await fetch(`/api/customers?${sp.toString()}`);
    return res.ok ? await res.json() : [];
  }
  const db = getStaticDb();
  const names = Array.from(new Set(db.proformas.map((p) => p.customer_name)));
  const ql = (q || "").trim().toLowerCase();
  return names
    .filter((n) => !ql || n.toLowerCase().includes(ql))
    .slice(0, 15)
    .map((name, idx) => ({
      id: `cust_${idx}`,
      name,
      proforma_count: db.proformas.filter((p) => p.customer_name === name).length,
      total_value: 0,
    }));
}

export async function apiLoadDashboard(): Promise<{
  products: Product[];
  totalProducts: number;
  categories: string[];
  users: PublicStaffUser[];
  orders: Order[];
  settings: StoreSettings;
}> {
  if (!IS_STATIC) {
    const [pPage, uRes, oRes, sRes] = await Promise.all([
      apiQueryProducts({ page: 1, limit: 100, sort: "popular" }),
      fetch("/api/users"),
      fetch("/api/orders"),
      fetch("/api/settings"),
    ]);
    return {
      products: pPage.items,
      totalProducts: pPage.total,
      categories: pPage.categories,
      users: uRes.ok ? await uRes.json() : [],
      orders: oRes.ok ? await oRes.json() : [],
      settings: sRes.ok ? await sRes.json() : { ...SEED_SETTINGS },
    };
  }
  const db = getStaticDb();
  return {
    products: db.products,
    totalProducts: db.products.length,
    categories: Array.from(new Set(db.products.map((p) => p.category))).sort(),
    users: db.users.map(stripUser),
    orders: db.orders,
    settings: db.settings,
  };
}

export async function apiLoadOperations(): Promise<{
  products: PaginatedProducts;
  requisitions: WarehouseRequisition[];
  proformas: PaginatedProformas;
  settings: StoreSettings;
}> {
  if (!IS_STATIC) {
    const [pPage, rRes, pfPage, sRes] = await Promise.all([
      apiQueryProducts({ status: "active", page: 1, limit: 40, sort: "popular" }),
      fetch("/api/requisitions"),
      apiQueryProformas({ page: 1, limit: 25 }),
      fetch("/api/settings"),
    ]);
    return {
      products: pPage,
      requisitions: rRes.ok ? await rRes.json() : [],
      proformas: pfPage,
      settings: sRes.ok ? await sRes.json() : { ...SEED_SETTINGS },
    };
  }
  const db = getStaticDb();
  return {
    products: await apiQueryProducts({ status: "active", page: 1, limit: 40 }),
    requisitions: db.requisitions,
    proformas: await apiQueryProformas({ page: 1, limit: 25 }),
    settings: db.settings,
  };
}

export async function apiCreateRequisition(payload: {
  source_warehouse: string;
  destination: string;
  priority: "Standard" | "Urgent";
  notes?: string;
  items: OrderItem[];
  requested_by?: string;
}): Promise<{ ok: boolean; data?: WarehouseRequisition; error?: string }> {
  if (!IS_STATIC) {
    const res = await fetch("/api/requisitions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    return res.ok ? { ok: true, data } : { ok: false, error: data.error };
  }
  const db = getStaticDb();
  const nextNum = 100 + db.requisitions.length + 1;
  const totalUnits = payload.items.reduce((s, i) => s + i.quantity, 0);
  const estimatedValue = Number(
    payload.items.reduce((s, i) => s + i.price * i.quantity, 0).toFixed(2)
  );
  const created: WarehouseRequisition = {
    id: `wr${Date.now()}`,
    req_number: `WR-2026-${nextNum}`,
    source_warehouse: payload.source_warehouse,
    destination: payload.destination,
    priority: payload.priority,
    requested_by: payload.requested_by || "Admin",
    notes: payload.notes,
    items: payload.items,
    total_units: totalUnits,
    estimated_value: estimatedValue,
    status: "requested",
    created_at: new Date().toISOString(),
  };
  db.requisitions.unshift(created);
  saveStaticDb(db);
  return { ok: true, data: created };
}

export async function apiUpdateRequisitionStatus(
  id: string,
  status: RequisitionStatus
): Promise<{ ok: boolean; data?: WarehouseRequisition; error?: string }> {
  if (!IS_STATIC) {
    const res = await fetch(`/api/requisitions/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    const data = await res.json();
    return res.ok ? { ok: true, data } : { ok: false, error: data.error };
  }
  const db = getStaticDb();
  const idx = db.requisitions.findIndex((r) => r.id === id);
  if (idx === -1) return { ok: false, error: "Requisition not found" };
  db.requisitions[idx] = { ...db.requisitions[idx], status };
  saveStaticDb(db);
  return { ok: true, data: db.requisitions[idx] };
}

export async function apiCreateProforma(payload: {
  customer_name: string;
  customer_tin?: string;
  customer_contact?: string;
  payment_terms: string;
  valid_days: number;
  include_vat: boolean;
  notes?: string;
  items: OrderItem[];
  prepared_by?: string;
}): Promise<{ ok: boolean; data?: ProformaInvoice; error?: string }> {
  if (!IS_STATIC) {
    const res = await fetch("/api/proformas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    return res.ok ? { ok: true, data } : { ok: false, error: data.error };
  }
  const db = getStaticDb();
  const vatRate = db.settings.vat_rate;
  const subtotal = Number(
    payload.items.reduce((s, i) => s + i.price * i.quantity, 0).toFixed(2)
  );
  const vatAmount = payload.include_vat
    ? Number(((subtotal * vatRate) / 100).toFixed(2))
    : 0;
  const total = Number((subtotal + vatAmount).toFixed(2));
  const validUntil = new Date(Date.now() + payload.valid_days * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const nextNum = 1000 + db.proformas.length + 1;
  const created: ProformaInvoice = {
    id: `pi${Date.now()}`,
    proforma_number: `PI-2026-${nextNum}`,
    customer_name: payload.customer_name,
    customer_tin: payload.customer_tin,
    customer_contact: payload.customer_contact,
    payment_terms: payload.payment_terms,
    valid_days: payload.valid_days,
    valid_until: validUntil,
    prepared_by: payload.prepared_by || "Admin",
    notes: payload.notes,
    items: payload.items,
    subtotal,
    include_vat: payload.include_vat,
    vat_rate: vatRate,
    vat_amount: vatAmount,
    total,
    status: "issued",
    created_at: new Date().toISOString(),
  };
  db.proformas.unshift(created);
  saveStaticDb(db);
  return { ok: true, data: created };
}

export async function apiUpdateProformaStatus(
  id: string,
  status: ProformaStatus
): Promise<{ ok: boolean; data?: ProformaInvoice; error?: string }> {
  if (!IS_STATIC) {
    const res = await fetch(`/api/proformas/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    const data = await res.json();
    return res.ok ? { ok: true, data } : { ok: false, error: data.error };
  }
  const db = getStaticDb();
  const idx = db.proformas.findIndex((p) => p.id === id);
  if (idx === -1) return { ok: false, error: "Proforma not found" };
  db.proformas[idx] = { ...db.proformas[idx], status };
  saveStaticDb(db);
  return { ok: true, data: db.proformas[idx] };
}

export async function apiSaveProduct(
  id: string | undefined,
  payload: Omit<Product, "id">
): Promise<{ ok: boolean; data?: Product; error?: string }> {
  if (!IS_STATIC) {
    const res = await fetch(id ? `/api/products/${id}` : "/api/products", {
      method: id ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    return res.ok ? { ok: true, data } : { ok: false, error: data.error };
  }
  const db = getStaticDb();
  if (
    db.products.some(
      (p) => p.id !== id && p.sku.toUpperCase() === payload.sku.toUpperCase()
    )
  ) {
    return { ok: false, error: `SKU "${payload.sku}" already exists` };
  }
  if (id) {
    const idx = db.products.findIndex((p) => p.id === id);
    if (idx === -1) return { ok: false, error: "Product not found" };
    db.products[idx] = { ...db.products[idx], ...payload };
    saveStaticDb(db);
    return { ok: true, data: db.products[idx] };
  }
  const created: Product = { id: `p${Date.now()}`, ...payload };
  db.products.unshift(created);
  saveStaticDb(db);
  return { ok: true, data: created };
}

export async function apiToggleProduct(
  id: string,
  active: boolean
): Promise<{ ok: boolean; error?: string }> {
  if (!IS_STATIC) {
    const res = await fetch(`/api/products/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active }),
    });
    if (res.ok) return { ok: true };
    const d = await res.json();
    return { ok: false, error: d.error };
  }
  const db = getStaticDb();
  const idx = db.products.findIndex((p) => p.id === id);
  if (idx === -1) return { ok: false, error: "Product not found" };
  db.products[idx] = { ...db.products[idx], active };
  saveStaticDb(db);
  return { ok: true };
}

export async function apiSaveUser(
  id: string | undefined,
  payload: { name: string; role: Role; pin_code?: string; active: boolean }
): Promise<{ ok: boolean; data?: PublicStaffUser; error?: string }> {
  if (!IS_STATIC) {
    const res = await fetch(id ? `/api/users/${id}` : "/api/users", {
      method: id ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    return res.ok ? { ok: true, data } : { ok: false, error: data.error };
  }
  const db = getStaticDb();
  if (payload.pin_code) {
    const sig = simplePinSig(payload.pin_code);
    if (db.users.some((u) => u.id !== id && u.pin_sig === sig)) {
      return { ok: false, error: "That 4-digit PIN is already in use" };
    }
  }
  if (id) {
    const idx = db.users.findIndex((u) => u.id === id);
    if (idx === -1) return { ok: false, error: "User not found" };
    const cur = db.users[idx];
    const activeAdmins = db.users.filter((u) => u.role === "Admin" && u.active);
    if (
      cur.role === "Admin" &&
      cur.active &&
      (payload.role !== "Admin" || !payload.active) &&
      activeAdmins.length <= 1
    ) {
      return {
        ok: false,
        error: "Cannot demote or disable the last active Admin",
      };
    }
    db.users[idx] = {
      ...cur,
      name: payload.name,
      role: payload.role,
      active: payload.active,
      pin_sig: payload.pin_code ? simplePinSig(payload.pin_code) : cur.pin_sig,
    };
    saveStaticDb(db);
    return { ok: true, data: stripUser(db.users[idx]) };
  }
  const created: StaticUser = {
    id: `u${Date.now()}`,
    name: payload.name,
    role: payload.role,
    active: payload.active,
    pin_sig: simplePinSig(payload.pin_code || "0000"),
    created_at: new Date().toISOString(),
  };
  db.users.push(created);
  saveStaticDb(db);
  return { ok: true, data: stripUser(created) };
}

export async function apiToggleUser(
  id: string,
  active: boolean
): Promise<{ ok: boolean; data?: PublicStaffUser; error?: string }> {
  if (!IS_STATIC) {
    const res = await fetch(`/api/users/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active }),
    });
    const data = await res.json();
    return res.ok ? { ok: true, data } : { ok: false, error: data.error };
  }
  const db = getStaticDb();
  const idx = db.users.findIndex((u) => u.id === id);
  if (idx === -1) return { ok: false, error: "User not found" };
  const cur = db.users[idx];
  const activeAdmins = db.users.filter((u) => u.role === "Admin" && u.active);
  if (cur.role === "Admin" && cur.active && !active && activeAdmins.length <= 1) {
    return { ok: false, error: "Cannot disable the last active Admin" };
  }
  db.users[idx] = { ...cur, active };
  saveStaticDb(db);
  return { ok: true, data: stripUser(db.users[idx]) };
}

export async function apiDeleteUser(
  id: string,
  currentUserId?: string
): Promise<{ ok: boolean; error?: string }> {
  if (!IS_STATIC) {
    const res = await fetch(`/api/users/${id}`, { method: "DELETE" });
    if (res.ok) return { ok: true };
    const data = await res.json();
    return { ok: false, error: data.error };
  }
  if (currentUserId === id) {
    return {
      ok: false,
      error: "You cannot delete your own active Admin account",
    };
  }
  const db = getStaticDb();
  const idx = db.users.findIndex((u) => u.id === id);
  if (idx === -1) return { ok: false, error: "User not found" };
  const target = db.users[idx];
  const remainingAdmins = db.users.filter(
    (u) => u.id !== id && u.role === "Admin" && u.active
  );
  if (target.role === "Admin" && remainingAdmins.length === 0) {
    return { ok: false, error: "Cannot delete the last active Admin" };
  }
  db.users.splice(idx, 1);
  saveStaticDb(db);
  return { ok: true };
}

export async function apiUpdateOrderStatus(
  id: string,
  status: OrderStatus
): Promise<{ ok: boolean; data?: Order; error?: string }> {
  if (!IS_STATIC) {
    const res = await fetch(`/api/orders/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    const data = await res.json();
    return res.ok ? { ok: true, data } : { ok: false, error: data.error };
  }
  const db = getStaticDb();
  const idx = db.orders.findIndex((o) => o.id === id);
  if (idx === -1) return { ok: false, error: "Order not found" };
  const order = db.orders[idx];
  const paidAt =
    (status === "paid" || status === "completed") && !order.paid_at
      ? new Date().toISOString()
      : order.paid_at;
  db.orders[idx] = { ...order, status, paid_at: paidAt };
  saveStaticDb(db);
  return { ok: true, data: db.orders[idx] };
}

export async function apiSaveSettings(
  settings: StoreSettings
): Promise<{ ok: boolean; data?: StoreSettings; error?: string }> {
  if (!IS_STATIC) {
    const res = await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(settings),
    });
    const data = await res.json();
    return res.ok ? { ok: true, data } : { ok: false, error: data.error };
  }
  if (
    !Number.isFinite(settings.vat_rate) ||
    settings.vat_rate < 0 ||
    settings.vat_rate > 50
  ) {
    return { ok: false, error: "VAT rate must be between 0% and 50%" };
  }
  const db = getStaticDb();
  db.settings = { ...settings };
  saveStaticDb(db);
  return { ok: true, data: db.settings };
}
