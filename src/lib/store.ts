import fs from "fs";
import path from "path";
import { hashPin } from "./auth";
import {
  SEED_ORDERS,
  SEED_PRODUCTS,
  SEED_PROFORMAS,
  SEED_REQUISITIONS,
  SEED_SETTINGS,
} from "./seedData";
import type { Database, PublicStaffUser, StaffUserRecord } from "./types";

const DATA_DIR = path.join(process.cwd(), ".data");
const DATA_FILE = path.join(DATA_DIR, "pentagon-pos.json");

function createSeedDatabase(): Database {
  return {
    settings: { ...SEED_SETTINGS },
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
    products: SEED_PRODUCTS.map((p) => ({ ...p })),
    orders: SEED_ORDERS.map((o) => ({ ...o })),
    requisitions: SEED_REQUISITIONS.map((r) => ({ ...r })),
    proformas: SEED_PROFORMAS.map((p) => ({ ...p })),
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
    const parsed = JSON.parse(raw) as Partial<Database>;
    // Backfill new collections if upgrading an existing local data file
    let dirty = false;
    if (!parsed.requisitions) {
      parsed.requisitions = SEED_REQUISITIONS.map((r) => ({ ...r }));
      dirty = true;
    }
    if (!parsed.proformas) {
      parsed.proformas = SEED_PROFORMAS.map((p) => ({ ...p }));
      dirty = true;
    }
    if (parsed.products && !parsed.products.some((p) => p.id.startsWith("hw"))) {
      parsed.products = [
        ...SEED_PRODUCTS.filter((p) => p.id.startsWith("hw")),
        ...parsed.products,
      ];
      dirty = true;
    }
    const db = parsed as Database;
    if (dirty) writeDb(db);
    return db;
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
