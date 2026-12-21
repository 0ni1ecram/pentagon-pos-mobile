import fs from "fs";
import path from "path";
import { hashPin } from "./auth";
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
  StaffUserRecord,
  StoreSettings,
  WarehouseRequisition,
} from "./types";

type SqliteDb = {
  exec: (sql: string) => void;
  prepare: (sql: string) => {
    get: (...params: unknown[]) => Record<string, unknown> | undefined;
    all: (...params: unknown[]) => Record<string, unknown>[];
    run: (...params: unknown[]) => { changes: number; lastInsertRowid: number };
  };
};

const DB_PATH = path.join(process.cwd(), "data", "pentagon.db");

declare global {
  // eslint-disable-next-line no-var
  var __pentagonSqliteDb: SqliteDb | undefined;
}

function openSqlite(): SqliteDb {
  if (globalThis.__pentagonSqliteDb) {
    return globalThis.__pentagonSqliteDb;
  }

  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  // Load Node 24 built-in node:sqlite without webpack bundling it
  const { DatabaseSync } = (eval("require") as NodeRequire)("node:sqlite") as {
    DatabaseSync: new (filename: string) => SqliteDb;
  };
  const db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");

  // Ensure core tables exist if running on a fresh DB
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      store_name TEXT NOT NULL,
      branch_name TEXT NOT NULL,
      currency TEXT NOT NULL,
      vat_rate REAL NOT NULL,
      include_vat_default INTEGER NOT NULL,
      low_stock_threshold INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      pin_hash TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );
  `);

  // Seed default settings if missing
  const hasSettings = db.prepare("SELECT id FROM settings WHERE id = 1").get();
  if (!hasSettings) {
    db.prepare(
      "INSERT INTO settings (id, store_name, branch_name, currency, vat_rate, include_vat_default, low_stock_threshold) VALUES (1, 'Pentagon POS', 'Main Hardware Branch', 'Tsh', 18, 1, 50)"
    ).run();
  }

  // Seed default staff users with HMAC-hashed PINs if empty
  const userCount = db.prepare("SELECT COUNT(*) as c FROM users").get() as
    | { c: number }
    | undefined;
  if (!userCount || userCount.c === 0) {
    const insertUser = db.prepare(
      "INSERT INTO users (id, name, role, pin_hash, active, created_at) VALUES (?, ?, ?, ?, 1, ?)"
    );
    insertUser.run("u1", "Admin", "Admin", hashPin("1234"), "2026-07-01T08:00:00.000Z");
    insertUser.run("u2", "Cashier", "Cashier", hashPin("2345"), "2026-07-02T08:00:00.000Z");
    insertUser.run("u3", "Sales", "SalesPerson", hashPin("3456"), "2026-07-03T08:00:00.000Z");
  }

  globalThis.__pentagonSqliteDb = db;
  return db;
}

export function getDb(): SqliteDb {
  return openSqlite();
}

// ==================== SETTINGS ====================
export function dbGetSettings(): StoreSettings {
  const row = getDb().prepare("SELECT * FROM settings WHERE id = 1").get()!;
  return {
    store_name: String(row.store_name),
    branch_name: String(row.branch_name),
    currency: String(row.currency),
    vat_rate: Number(row.vat_rate),
    include_vat_default: Boolean(row.include_vat_default),
    low_stock_threshold: Number(row.low_stock_threshold),
  };
}

export function dbSaveSettings(s: StoreSettings): StoreSettings {
  getDb()
    .prepare(
      `UPDATE settings SET store_name = ?, branch_name = ?, currency = ?, vat_rate = ?, include_vat_default = ?, low_stock_threshold = ? WHERE id = 1`
    )
    .run(
      s.store_name,
      s.branch_name,
      s.currency,
      s.vat_rate,
      s.include_vat_default ? 1 : 0,
      s.low_stock_threshold
    );
  return dbGetSettings();
}

// ==================== USERS ====================
function mapUser(r: Record<string, unknown>): StaffUserRecord {
  return {
    id: String(r.id),
    name: String(r.name),
    role: String(r.role) as Role,
    pin_hash: String(r.pin_hash),
    active: Boolean(r.active),
    created_at: String(r.created_at),
  };
}

export function toPublicUser(u: StaffUserRecord): PublicStaffUser {
  return {
    id: u.id,
    name: u.name,
    role: u.role,
    active: u.active,
    created_at: u.created_at,
  };
}

export function dbListUsers(): StaffUserRecord[] {
  return getDb()
    .prepare("SELECT * FROM users ORDER BY created_at ASC")
    .all()
    .map(mapUser);
}

export function dbGetUser(id: string): StaffUserRecord | null {
  const r = getDb().prepare("SELECT * FROM users WHERE id = ?").get(id);
  return r ? mapUser(r) : null;
}

export function dbCreateUser(u: StaffUserRecord): StaffUserRecord {
  getDb()
    .prepare(
      "INSERT INTO users (id, name, role, pin_hash, active, created_at) VALUES (?, ?, ?, ?, ?, ?)"
    )
    .run(u.id, u.name, u.role, u.pin_hash, u.active ? 1 : 0, u.created_at);
  return u;
}

export function dbUpdateUser(u: StaffUserRecord): StaffUserRecord {
  getDb()
    .prepare(
      "UPDATE users SET name = ?, role = ?, pin_hash = ?, active = ? WHERE id = ?"
    )
    .run(u.name, u.role, u.pin_hash, u.active ? 1 : 0, u.id);
  return u;
}

export function dbDeleteUser(id: string): boolean {
  const res = getDb().prepare("DELETE FROM users WHERE id = ?").run(id);
  return res.changes > 0;
}

// ==================== PRODUCTS ====================
function mapProduct(r: Record<string, unknown>): Product {
  return {
    id: String(r.id),
    sku: String(r.sku),
    name: String(r.name),
    category: String(r.category),
    spec: r.spec ? String(r.spec) : undefined,
    godown: r.godown ? String(r.godown) : "Godown-A",
    bin: r.bin ? String(r.bin) : "A-01",
    price: Number(r.price),
    cost_price: Number(r.cost_price),
    stock: Number(r.stock),
    min_stock: Number(r.min_stock),
    unit: String(r.unit || "pcs"),
    active: Boolean(r.active),
    times_quoted: r.times_quoted ? Number(r.times_quoted) : 0,
  };
}

export function dbQueryProducts(opts: {
  q?: string;
  category?: string;
  godown?: string;
  status?: "all" | "active" | "disabled" | "low_stock";
  sort?: string;
  page?: number;
  limit?: number;
}): PaginatedProducts {
  const db = getDb();
  const page = Math.max(1, opts.page || 1);
  const limit = Math.min(200, Math.max(1, opts.limit || 50));
  const offset = (page - 1) * limit;

  const where: string[] = [];
  const params: unknown[] = [];

  if (opts.q && opts.q.trim()) {
    const like = `%${opts.q.trim()}%`;
    where.push(
      "(name LIKE ? COLLATE NOCASE OR sku LIKE ? COLLATE NOCASE OR category LIKE ? COLLATE NOCASE)"
    );
    params.push(like, like, like);
  }
  if (opts.category && opts.category !== "All") {
    where.push("category = ?");
    params.push(opts.category);
  }
  if (opts.godown && opts.godown !== "All") {
    where.push("godown = ?");
    params.push(opts.godown);
  }
  if (opts.status === "active") {
    where.push("active = 1");
  } else if (opts.status === "disabled") {
    where.push("active = 0");
  } else if (opts.status === "low_stock") {
    where.push("active = 1 AND stock <= min_stock");
  }

  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

  let orderSql = "ORDER BY times_quoted DESC, name ASC";
  if (opts.sort === "name_asc") orderSql = "ORDER BY name COLLATE NOCASE ASC";
  else if (opts.sort === "price_asc") orderSql = "ORDER BY price ASC";
  else if (opts.sort === "price_desc") orderSql = "ORDER BY price DESC";
  else if (opts.sort === "stock_asc") orderSql = "ORDER BY stock ASC";
  else if (opts.sort === "popular") orderSql = "ORDER BY times_quoted DESC, name ASC";

  const totalRow = db
    .prepare(`SELECT COUNT(*) as c FROM products ${whereSql}`)
    .get(...params) as { c: number };
  const rows = db
    .prepare(
      `SELECT * FROM products ${whereSql} ${orderSql} LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset);

  const categories = db
    .prepare("SELECT DISTINCT category FROM products ORDER BY category ASC")
    .all()
    .map((r) => String(r.category));

  const godowns = db
    .prepare(
      "SELECT DISTINCT godown FROM products WHERE godown IS NOT NULL ORDER BY godown ASC"
    )
    .all()
    .map((r) => String(r.godown));

  return {
    items: rows.map(mapProduct),
    total: Number(totalRow?.c || 0),
    page,
    limit,
    categories,
    godowns,
  };
}

export function dbGetProduct(id: string): Product | null {
  const r = getDb().prepare("SELECT * FROM products WHERE id = ?").get(id);
  return r ? mapProduct(r) : null;
}

export function dbFindProductBySku(sku: string, excludeId?: string): Product | null {
  const r = excludeId
    ? getDb()
        .prepare("SELECT * FROM products WHERE sku = ? COLLATE NOCASE AND id != ?")
        .get(sku, excludeId)
    : getDb()
        .prepare("SELECT * FROM products WHERE sku = ? COLLATE NOCASE")
        .get(sku);
  return r ? mapProduct(r) : null;
}

export function dbCreateProduct(p: Product): Product {
  getDb()
    .prepare(
      `INSERT INTO products (id, sku, name, category, spec, godown, bin, price, cost_price, stock, min_stock, unit, active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      p.id,
      p.sku,
      p.name,
      p.category,
      p.spec || null,
      p.godown || "Godown-A",
      p.bin || "A-01",
      p.price,
      p.cost_price,
      p.stock,
      p.min_stock,
      p.unit,
      p.active ? 1 : 0
    );
  return p;
}

export function dbUpdateProduct(p: Product): Product {
  getDb()
    .prepare(
      `UPDATE products SET sku = ?, name = ?, category = ?, spec = ?, godown = ?, bin = ?, price = ?, cost_price = ?, stock = ?, min_stock = ?, unit = ?, active = ? WHERE id = ?`
    )
    .run(
      p.sku,
      p.name,
      p.category,
      p.spec || null,
      p.godown || "Godown-A",
      p.bin || "A-01",
      p.price,
      p.cost_price,
      p.stock,
      p.min_stock,
      p.unit,
      p.active ? 1 : 0,
      p.id
    );
  return p;
}

// ==================== CUSTOMERS ====================
export function dbQueryCustomers(q?: string, limit = 25): Customer[] {
  const db = getDb();
  const rows =
    q && q.trim()
      ? db
          .prepare(
            "SELECT * FROM customers WHERE name LIKE ? COLLATE NOCASE ORDER BY proforma_count DESC, name ASC LIMIT ?"
          )
          .all(`%${q.trim()}%`, limit)
      : db
          .prepare(
            "SELECT * FROM customers ORDER BY proforma_count DESC, name ASC LIMIT ?"
          )
          .all(limit);

  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    tin: r.tin ? String(r.tin) : undefined,
    contact: r.contact ? String(r.contact) : undefined,
    proforma_count: Number(r.proforma_count || 0),
    total_value: Number(r.total_value || 0),
    last_proforma_at: r.last_proforma_at ? String(r.last_proforma_at) : undefined,
  }));
}

// ==================== PROFORMAS ====================
function mapProformaItems(proformaId: string): OrderItem[] {
  return getDb()
    .prepare("SELECT * FROM proforma_items WHERE proforma_id = ? ORDER BY id ASC")
    .all(proformaId)
    .map((r) => ({
      product_id: String(r.product_id),
      sku: String(r.sku),
      name: String(r.name),
      unit: String(r.unit || "pcs"),
      price: Number(r.price),
      quantity: Number(r.quantity),
    }));
}

function mapProforma(r: Record<string, unknown>, includeItems = true): ProformaInvoice {
  const id = String(r.id);
  return {
    id,
    proforma_number: String(r.proforma_number),
    customer_name: String(r.customer_name),
    customer_tin: r.customer_tin ? String(r.customer_tin) : undefined,
    customer_contact: r.customer_contact ? String(r.customer_contact) : undefined,
    payment_terms: String(r.payment_terms),
    valid_days: Number(r.valid_days),
    valid_until: String(r.valid_until),
    prepared_by: String(r.prepared_by),
    notes: r.notes ? String(r.notes) : undefined,
    items: includeItems ? mapProformaItems(id) : [],
    subtotal: Number(r.subtotal),
    include_vat: Boolean(r.include_vat),
    vat_rate: Number(r.vat_rate),
    vat_amount: Number(r.vat_amount),
    total: Number(r.total),
    status: String(r.status) as ProformaStatus,
    created_at: String(r.created_at),
  };
}

export function dbQueryProformas(opts: {
  q?: string;
  page?: number;
  limit?: number;
}): PaginatedProformas {
  const db = getDb();
  const page = Math.max(1, opts.page || 1);
  const limit = Math.min(100, Math.max(1, opts.limit || 25));
  const offset = (page - 1) * limit;

  const where: string[] = [];
  const params: unknown[] = [];
  if (opts.q && opts.q.trim()) {
    const like = `%${opts.q.trim()}%`;
    where.push(
      "(proforma_number LIKE ? COLLATE NOCASE OR customer_name LIKE ? COLLATE NOCASE OR prepared_by LIKE ? COLLATE NOCASE)"
    );
    params.push(like, like, like);
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

  const totalRow = db
    .prepare(`SELECT COUNT(*) as c FROM proformas ${whereSql}`)
    .get(...params) as { c: number };
  const rows = db
    .prepare(
      `SELECT * FROM proformas ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset);

  return {
    items: rows.map((r) => mapProforma(r, true)),
    total: Number(totalRow?.c || 0),
    page,
    limit,
  };
}

export function dbCreateProforma(pf: ProformaInvoice): ProformaInvoice {
  const db = getDb();
  db.prepare(
    `INSERT INTO proformas (
      id, proforma_number, customer_name, customer_tin, customer_contact,
      payment_terms, valid_days, valid_until, prepared_by, notes,
      subtotal, include_vat, vat_rate, vat_amount, total, status, item_count, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    pf.id,
    pf.proforma_number,
    pf.customer_name,
    pf.customer_tin || null,
    pf.customer_contact || null,
    pf.payment_terms,
    pf.valid_days,
    pf.valid_until,
    pf.prepared_by,
    pf.notes || null,
    pf.subtotal,
    pf.include_vat ? 1 : 0,
    pf.vat_rate,
    pf.vat_amount,
    pf.total,
    pf.status,
    pf.items.length,
    pf.created_at
  );

  const insertItem = db.prepare(
    `INSERT INTO proforma_items (proforma_id, product_id, sku, name, unit, price, quantity, amount, vat_amount, total_amount)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const item of pf.items) {
    const amount = Number((item.price * item.quantity).toFixed(2));
    const vat = pf.include_vat
      ? Number(((amount * pf.vat_rate) / 100).toFixed(2))
      : 0;
    insertItem.run(
      pf.id,
      item.product_id,
      item.sku,
      item.name,
      item.unit || "pcs",
      item.price,
      item.quantity,
      amount,
      vat,
      Number((amount + vat).toFixed(2))
    );
  }

  // Upsert customer record
  const existingCust = db
    .prepare("SELECT id FROM customers WHERE name = ? COLLATE NOCASE")
    .get(pf.customer_name);
  if (existingCust) {
    db.prepare(
      "UPDATE customers SET proforma_count = proforma_count + 1, total_value = total_value + ?, last_proforma_at = ?, tin = COALESCE(?, tin), contact = COALESCE(?, contact) WHERE id = ?"
    ).run(
      pf.total,
      pf.created_at,
      pf.customer_tin || null,
      pf.customer_contact || null,
      String(existingCust.id)
    );
  } else {
    db.prepare(
      "INSERT INTO customers (id, name, tin, contact, proforma_count, total_value, last_proforma_at) VALUES (?, ?, ?, ?, 1, ?, ?)"
    ).run(
      `cust_${Date.now()}`,
      pf.customer_name,
      pf.customer_tin || null,
      pf.customer_contact || null,
      pf.total,
      pf.created_at
    );
  }

  return pf;
}

export function dbUpdateProformaStatus(
  id: string,
  status: ProformaStatus
): ProformaInvoice | null {
  const db = getDb();
  const res = db
    .prepare("UPDATE proformas SET status = ? WHERE id = ?")
    .run(status, id);
  if (res.changes === 0) return null;
  const row = db.prepare("SELECT * FROM proformas WHERE id = ?").get(id);
  return row ? mapProforma(row, true) : null;
}

export function dbNextProformaNumber(): string {
  const row = getDb()
    .prepare("SELECT COUNT(*) as c FROM proformas")
    .get() as { c: number };
  return `PI-2026-${1000 + Number(row?.c || 0) + 1}`;
}

// ==================== REQUISITIONS ====================
function mapRequisition(r: Record<string, unknown>): WarehouseRequisition {
  const id = String(r.id);
  const items = getDb()
    .prepare("SELECT * FROM requisition_items WHERE requisition_id = ? ORDER BY id ASC")
    .all(id)
    .map((it) => ({
      product_id: String(it.product_id),
      sku: String(it.sku),
      name: String(it.name),
      unit: String(it.unit || "pcs"),
      price: Number(it.price),
      quantity: Number(it.quantity),
    }));
  return {
    id,
    req_number: String(r.req_number),
    source_warehouse: String(r.source_warehouse),
    destination: String(r.destination),
    priority: (String(r.priority) === "Urgent" ? "Urgent" : "Standard"),
    requested_by: String(r.requested_by),
    notes: r.notes ? String(r.notes) : undefined,
    items,
    total_units: Number(r.total_units),
    estimated_value: Number(r.estimated_value),
    status: String(r.status) as RequisitionStatus,
    created_at: String(r.created_at),
  };
}

export function dbListRequisitions(): WarehouseRequisition[] {
  return getDb()
    .prepare("SELECT * FROM requisitions ORDER BY created_at DESC LIMIT 100")
    .all()
    .map(mapRequisition);
}

export function dbCreateRequisition(req: WarehouseRequisition): WarehouseRequisition {
  const db = getDb();
  db.prepare(
    `INSERT INTO requisitions (id, req_number, source_warehouse, destination, priority, requested_by, notes, total_units, estimated_value, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    req.id,
    req.req_number,
    req.source_warehouse,
    req.destination,
    req.priority,
    req.requested_by,
    req.notes || null,
    req.total_units,
    req.estimated_value,
    req.status,
    req.created_at
  );
  const insertItem = db.prepare(
    "INSERT INTO requisition_items (requisition_id, product_id, sku, name, unit, price, quantity) VALUES (?, ?, ?, ?, ?, ?, ?)"
  );
  for (const item of req.items) {
    insertItem.run(
      req.id,
      item.product_id,
      item.sku,
      item.name,
      item.unit || "pcs",
      item.price,
      item.quantity
    );
  }
  return req;
}

export function dbUpdateRequisitionStatus(
  id: string,
  status: RequisitionStatus
): WarehouseRequisition | null {
  const db = getDb();
  const res = db
    .prepare("UPDATE requisitions SET status = ? WHERE id = ?")
    .run(status, id);
  if (res.changes === 0) return null;
  const row = db.prepare("SELECT * FROM requisitions WHERE id = ?").get(id);
  return row ? mapRequisition(row) : null;
}

export function dbNextRequisitionNumber(): string {
  const row = getDb()
    .prepare("SELECT COUNT(*) as c FROM requisitions")
    .get() as { c: number };
  return `WR-2026-${100 + Number(row?.c || 0) + 1}`;
}

// ==================== ORDERS ====================
function mapOrder(r: Record<string, unknown>): Order {
  const id = String(r.id);
  const items = getDb()
    .prepare("SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC")
    .all(id)
    .map((it) => ({
      product_id: String(it.product_id),
      sku: String(it.sku),
      name: String(it.name),
      unit: it.unit ? String(it.unit) : undefined,
      price: Number(it.price),
      quantity: Number(it.quantity),
    }));
  return {
    id,
    order_number: String(r.order_number),
    sales_person_id: String(r.sales_person_id),
    sales_person_name: String(r.sales_person_name),
    items,
    subtotal: Number(r.subtotal),
    include_vat: Boolean(r.include_vat),
    vat_rate: Number(r.vat_rate),
    vat_amount: Number(r.vat_amount),
    total: Number(r.total),
    status: String(r.status) as OrderStatus,
    created_at: String(r.created_at),
    paid_at: r.paid_at ? String(r.paid_at) : undefined,
  };
}

export function dbListOrders(): Order[] {
  return getDb()
    .prepare("SELECT * FROM orders ORDER BY created_at DESC LIMIT 100")
    .all()
    .map(mapOrder);
}

export function dbUpdateOrderStatus(id: string, status: OrderStatus): Order | null {
  const db = getDb();
  const existing = db.prepare("SELECT * FROM orders WHERE id = ?").get(id);
  if (!existing) return null;
  const paidAt =
    (status === "paid" || status === "completed") && !existing.paid_at
      ? new Date().toISOString()
      : existing.paid_at
      ? String(existing.paid_at)
      : null;
  db.prepare("UPDATE orders SET status = ?, paid_at = ? WHERE id = ?").run(
    status,
    paidAt,
    id
  );
  const updated = db.prepare("SELECT * FROM orders WHERE id = ?").get(id);
  return updated ? mapOrder(updated) : null;
}
