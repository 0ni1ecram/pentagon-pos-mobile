import fs from "fs";
import path from "path";
import { hashPin } from "./auth";
import type { Database, PublicStaffUser, StaffUserRecord } from "./types";

const DATA_DIR = path.join(process.cwd(), ".data");
const DATA_FILE = path.join(DATA_DIR, "pentagon-pos.json");

function createSeedDatabase(): Database {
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
      {
        id: "u1",
        name: "Admin",
        role: "Admin",
        pin_hash: hashPin("1234"),
        active: true,
        created_at: "2026-07-01T08:00:00.000Z",
      },
      {
        id: "u2",
        name: "Cashier",
        role: "Cashier",
        pin_hash: hashPin("2345"),
        active: true,
        created_at: "2026-07-02T08:00:00.000Z",
      },
      {
        id: "u3",
        name: "Sales",
        role: "SalesPerson",
        pin_hash: hashPin("3456"),
        active: true,
        created_at: "2026-07-03T08:00:00.000Z",
      },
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

export function readDb(): Database {
  if (!fs.existsSync(DATA_FILE)) {
    const seed = createSeedDatabase();
    writeDb(seed);
    return seed;
  }
  try {
    const raw = fs.readFileSync(DATA_FILE, "utf8");
    return JSON.parse(raw) as Database;
  } catch {
    const seed = createSeedDatabase();
    writeDb(seed);
    return seed;
  }
}

export function writeDb(db: Database): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2), "utf8");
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
