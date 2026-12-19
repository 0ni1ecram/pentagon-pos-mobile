"use client";

import type {
  Order,
  OrderStatus,
  Product,
  PublicStaffUser,
  Role,
  StoreSettings,
} from "./types";

const IS_STATIC = process.env.NEXT_PUBLIC_STATIC_EXPORT === "true";
const DB_KEY = "pentagon_pos_static_db_v1";
const SESSION_KEY = "pentagon_pos_static_session_v1";

interface StaticUser extends PublicStaffUser {
  pin_sig: string;
}

interface StaticDb {
  products: Product[];
  users: StaticUser[];
  orders: Order[];
  settings: StoreSettings;
}

function simplePinSig(pin: string): string {
  // Deterministic non-plaintext signature for static demo mode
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
    settings: {
      store_name: "Pentagon POS",
      branch_name: "Main Hardware Branch",
      currency: "Tsh",
      vat_rate: 18,
      include_vat_default: true,
      low_stock_threshold: 50,
    },
    users: [
      { id: "u1", name: "Admin", role: "Admin", pin_sig: simplePinSig("1234"), active: true, created_at: "2026-07-01T08:00:00.000Z" },
      { id: "u2", name: "Cashier", role: "Cashier", pin_sig: simplePinSig("2345"), active: true, created_at: "2026-07-02T08:00:00.000Z" },
      { id: "u3", name: "Sales", role: "SalesPerson", pin_sig: simplePinSig("3456"), active: true, created_at: "2026-07-03T08:00:00.000Z" },
    ],
    products: [
      { id: "p1", sku: "BOLT-M10-50", name: "Hex Bolt M10 × 50mm", category: "Bolts", price: 2.5, cost_price: 1.6, stock: 1200, min_stock: 150, unit: "pcs", active: true },
      { id: "p2", sku: "BOLT-M10-75", name: "Hex Bolt M10 × 75mm", category: "Bolts", price: 3.0, cost_price: 1.95, stock: 42, min_stock: 100, unit: "pcs", active: true },
      { id: "p3", sku: "BOLT-M12-50", name: "Hex Bolt M12 × 50mm", category: "Bolts", price: 3.5, cost_price: 2.2, stock: 840, min_stock: 100, unit: "pcs", active: true },
      { id: "p4", sku: "BOLT-M12-75", name: "Hex Bolt M12 × 75mm", category: "Bolts", price: 4.0, cost_price: 2.6, stock: 310, min_stock: 80, unit: "pcs", active: true },
      { id: "p5", sku: "NUT-M10-ZN", name: "Hex Nut M10 Zinc Plated", category: "Nuts", price: 0.5, cost_price: 0.25, stock: 2400, min_stock: 200, unit: "pcs", active: true },
      { id: "p6", sku: "NUT-M12-ZN", name: "Hex Nut M12 Zinc Plated", category: "Nuts", price: 0.75, cost_price: 0.4, stock: 1850, min_stock: 200, unit: "pcs", active: true },
      { id: "p7", sku: "WASH-M10-FT", name: "Flat Washer M10", category: "Washers", price: 0.25, cost_price: 0.12, stock: 3200, min_stock: 300, unit: "pcs", active: true },
      { id: "p8", sku: "WASH-M12-FT", name: "Flat Washer M12", category: "Washers", price: 0.35, cost_price: 0.18, stock: 1900, min_stock: 300, unit: "pcs", active: true },
      { id: "p9", sku: "WASH-M10-SP", name: "Spring Washer M10", category: "Washers", price: 0.3, cost_price: 0.15, stock: 28, min_stock: 100, unit: "pcs", active: true },
      { id: "p10", sku: "WASH-M12-SP", name: "Spring Washer M12", category: "Washers", price: 0.4, cost_price: 0.2, stock: 740, min_stock: 100, unit: "pcs", active: true },
      { id: "p11", sku: "ROD-TH-M10-1M", name: "Threaded Rod M10 × 1m", category: "Rods", price: 8.5, cost_price: 5.8, stock: 95, min_stock: 30, unit: "bar", active: true },
      { id: "p12", sku: "ROD-TH-M12-1M", name: "Threaded Rod M12 × 1m", category: "Rods", price: 12.0, cost_price: 8.2, stock: 18, min_stock: 30, unit: "bar", active: true },
      { id: "p13", sku: "ANCH-SL-M10", name: "Sleeve Anchor M10", category: "Anchors", price: 1.8, cost_price: 1.05, stock: 460, min_stock: 80, unit: "pcs", active: true },
      { id: "p14", sku: "ANCH-SL-M12", name: "Sleeve Anchor M12", category: "Anchors", price: 2.2, cost_price: 1.3, stock: 290, min_stock: 80, unit: "pcs", active: true },
      { id: "p15", sku: "SCR-WD-4X30", name: "Wood Screw 4 × 30mm", category: "Screws", price: 0.1, cost_price: 0.05, stock: 5000, min_stock: 500, unit: "pcs", active: true },
      { id: "p16", sku: "SCR-WD-5X50", name: "Wood Screw 5 × 50mm", category: "Screws", price: 0.15, cost_price: 0.08, stock: 4100, min_stock: 500, unit: "pcs", active: true },
    ],
    orders: [
      {
        id: "o1784950120000",
        order_number: "SO-1003",
        sales_person_id: "u3",
        sales_person_name: "Sales",
        items: [
          { product_id: "p11", sku: "ROD-TH-M10-1M", name: "Threaded Rod M10 × 1m", price: 8.5, quantity: 40 },
          { product_id: "p12", sku: "ROD-TH-M12-1M", name: "Threaded Rod M12 × 1m", price: 12.0, quantity: 25 },
          { product_id: "p13", sku: "ANCH-SL-M10", name: "Sleeve Anchor M10", price: 1.8, quantity: 200 },
        ],
        subtotal: 1000.0,
        include_vat: true,
        vat_rate: 18,
        vat_amount: 180.0,
        total: 1180.0,
        status: "pending",
        created_at: "2026-07-24T11:20:00.000Z",
      },
      {
        id: "o1784884014778",
        order_number: "SO-1002",
        sales_person_id: "u3",
        sales_person_name: "Sales",
        items: [
          { product_id: "p1", sku: "BOLT-M10-50", name: "Hex Bolt M10 × 50mm", price: 2.5, quantity: 5500 },
          { product_id: "p3", sku: "BOLT-M12-50", name: "Hex Bolt M12 × 50mm", price: 3.5, quantity: 2151 },
          { product_id: "p5", sku: "NUT-M10-ZN", name: "Hex Nut M10 Zinc Plated", price: 0.5, quantity: 2002 },
        ],
        subtotal: 22279.5,
        include_vat: true,
        vat_rate: 18,
        vat_amount: 4010.31,
        total: 26289.81,
        status: "paid",
        created_at: "2026-07-24T09:06:54.778Z",
        paid_at: "2026-07-24T09:09:09.723Z",
      },
      {
        id: "o1784646639666",
        order_number: "SO-1001",
        sales_person_id: "u3",
        sales_person_name: "Sales",
        items: [
          { product_id: "p1", sku: "BOLT-M10-50", name: "Hex Bolt M10 × 50mm", price: 2.5, quantity: 1 },
          { product_id: "p4", sku: "BOLT-M12-75", name: "Hex Bolt M12 × 75mm", price: 4.0, quantity: 1 },
          { product_id: "p5", sku: "NUT-M10-ZN", name: "Hex Nut M10 Zinc Plated", price: 0.5, quantity: 100 },
        ],
        subtotal: 56.5,
        include_vat: true,
        vat_rate: 18,
        vat_amount: 10.17,
        total: 66.67,
        status: "completed",
        created_at: "2026-07-21T15:10:39.666Z",
        paid_at: "2026-07-21T15:11:00.898Z",
      },
    ],
  };
}

function getStaticDb(): StaticDb {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) return JSON.parse(raw) as StaticDb;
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

export async function apiLogin(pin: string): Promise<{ ok: boolean; user?: PublicStaffUser; error?: string }> {
  if (!IS_STATIC) {
    const res = await fetch("/api/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pin }),
    });
    const data = await res.json();
    return res.ok ? { ok: true, user: data.user } : { ok: false, error: data.error || "Invalid PIN" };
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

export async function apiLoadDashboard(): Promise<{
  products: Product[];
  users: PublicStaffUser[];
  orders: Order[];
  settings: StoreSettings;
}> {
  if (!IS_STATIC) {
    const [pRes, uRes, oRes, sRes] = await Promise.all([
      fetch("/api/products"),
      fetch("/api/users"),
      fetch("/api/orders"),
      fetch("/api/settings"),
    ]);
    return {
      products: pRes.ok ? await pRes.json() : [],
      users: uRes.ok ? await uRes.json() : [],
      orders: oRes.ok ? await oRes.json() : [],
      settings: sRes.ok ? await sRes.json() : seedStaticDb().settings,
    };
  }
  const db = getStaticDb();
  return {
    products: db.products,
    users: db.users.map(stripUser),
    orders: db.orders,
    settings: db.settings,
  };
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
  if (db.products.some((p) => p.id !== id && p.sku.toUpperCase() === payload.sku.toUpperCase())) {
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
      return { ok: false, error: "Cannot demote or disable the last active Admin" };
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
    return { ok: false, error: "You cannot delete your own active Admin account" };
  }
  const db = getStaticDb();
  const idx = db.users.findIndex((u) => u.id === id);
  if (idx === -1) return { ok: false, error: "User not found" };
  const target = db.users[idx];
  const remainingAdmins = db.users.filter((u) => u.id !== id && u.role === "Admin" && u.active);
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
  if (!Number.isFinite(settings.vat_rate) || settings.vat_rate < 0 || settings.vat_rate > 50) {
    return { ok: false, error: "VAT rate must be between 0% and 50%" };
  }
  const db = getStaticDb();
  db.settings = { ...settings };
  saveStaticDb(db);
  return { ok: true, data: db.settings };
}
