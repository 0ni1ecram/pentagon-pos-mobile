#!/usr/bin/env python3
"""
Import ERPAG proformas_items.xlsx into the Pentagon POS SQLite database (data/pentagon.db).
Uses only Python stdlib (zipfile, xml.etree.ElementTree, sqlite3).
"""

import datetime
import os
import re
import sqlite3
import sys
import xml.etree.ElementTree as ET
import zipfile

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_XLSX = "/home/ubuntu/attachments/37660a31-4bcc-4199-b466-3e88cbe59302/proformas_items.xlsx"
DEFAULT_DB = os.path.join(REPO_ROOT, "data", "pentagon.db")

EXCEL_EPOCH = datetime.datetime(1899, 12, 30)


def excel_serial_to_iso(val):
    if val is None or val == "":
        return None
    try:
        days = float(val)
        if days < 10000 or days > 100000:
            return None
        dt = EXCEL_EPOCH + datetime.timedelta(days=days)
        return dt.strftime("%Y-%m-%dT%H:%M:%S.000Z")
    except Exception:
        return None


def parse_header_date(text):
    m = re.search(r"Date and time:\s*(\d{2})/(\d{2})/(\d{4})", text or "")
    if not m:
        return None
    d, mo, y = int(m.group(1)), int(m.group(2)), int(m.group(3))
    try:
        return f"{y:04d}-{mo:02d}-{d:02d}T09:00:00.000Z"
    except Exception:
        return None


def infer_category(name: str) -> str:
    u = (name or "").upper()
    if any(k in u for k in ("BOLT", "931", "933", "912", "ALLEN", "HEX ", "CARRIAGE", "SCREW", "ANCHOR")):
        return "Bolts & Fasteners"
    if "NUT" in u:
        return "Nuts"
    if "WASHER" in u:
        return "Washers"
    if any(k in u for k in ("ROD", "STUD", "THREADED BAR", "BAR ")):
        return "Rods & Studs"
    if any(k in u for k in ("BEARING", "PILLOW BLOCK", "V-BELT", "BELT", "CHAIN", "SPROCKET")):
        return "Bearings & Drives"
    if any(k in u for k in ("VALVE", "COCK", "TAP", "GATE ", "BALL VALVE", "CHECK VALVE")):
        return "Valves"
    if any(k in u for k in ("PIPE", "ELBOW", "TEE ", "NIPPLE", "FLANGE", "UNION", "COUPLING", "SOCKET", "REDUCER", "HOSE", "CLAMP")):
        return "Pipes & Fittings"
    if any(k in u for k in ("GASKET", "O-RING", "SEAL", "PACKING", "GLAND")):
        return "Seals & Gaskets"
    if any(k in u for k in ("CABLE", "WIRE", "SWITCH", "BREAKER", "BATTERY", "LAMP", "LED", "BULB", "MOTOR", "FUSE", "CONTACTOR")):
        return "Electrical"
    if any(k in u for k in ("GLOVE", "HELMET", "BOOT", "GOGGLE", "VEST", "MASK", "SAFETY", "HARNESS")):
        return "Safety & PPE"
    if any(k in u for k in ("PAINT", "PRIMER", "THINNER", "GLUE", "ARALDITE", "SILICONE", "EPOXY", "GREASE", "OIL", "WD-40")):
        return "Paints & Chemicals"
    if any(k in u for k in ("WRENCH", "SPANNER", "DRILL", "DISC", "GRIND", "BLADE", "HAMMER", "PLIER", "FILE", "SAW", "ELECTRODE", "WELD")):
        return "Tools & Welding"
    return "General Hardware"


def infer_godown(category: str) -> str:
    if category in ("Bolts & Fasteners", "Nuts", "Washers"):
        return "Godown-A"
    if category in ("Pipes & Fittings", "Valves", "Seals & Gaskets", "Bearings & Drives"):
        return "Godown-B"
    return "Godown-C"


def to_float(val, default=0.0):
    if val is None or val == "":
        return default
    try:
        return float(val)
    except Exception:
        return default


def init_schema(conn: sqlite3.Connection):
    conn.executescript(
        """
        PRAGMA journal_mode = WAL;
        PRAGMA synchronous = NORMAL;
        PRAGMA foreign_keys = ON;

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

        CREATE TABLE IF NOT EXISTS products (
          id TEXT PRIMARY KEY,
          sku TEXT NOT NULL UNIQUE,
          name TEXT NOT NULL,
          category TEXT NOT NULL,
          spec TEXT,
          godown TEXT DEFAULT 'Godown-A',
          bin TEXT DEFAULT 'A-01',
          price REAL NOT NULL DEFAULT 0,
          cost_price REAL NOT NULL DEFAULT 0,
          stock INTEGER NOT NULL DEFAULT 100,
          min_stock INTEGER NOT NULL DEFAULT 25,
          unit TEXT NOT NULL DEFAULT 'pcs',
          active INTEGER NOT NULL DEFAULT 1,
          times_quoted INTEGER NOT NULL DEFAULT 0,
          last_quoted_at TEXT
        );

        CREATE TABLE IF NOT EXISTS customers (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL UNIQUE,
          tin TEXT,
          contact TEXT,
          proforma_count INTEGER NOT NULL DEFAULT 0,
          total_value REAL NOT NULL DEFAULT 0,
          last_proforma_at TEXT
        );

        CREATE TABLE IF NOT EXISTS proformas (
          id TEXT PRIMARY KEY,
          proforma_number TEXT NOT NULL UNIQUE,
          customer_name TEXT NOT NULL,
          customer_tin TEXT,
          customer_contact TEXT,
          payment_terms TEXT NOT NULL DEFAULT '50% Deposit, Balance on Dispatch',
          valid_days INTEGER NOT NULL DEFAULT 14,
          valid_until TEXT NOT NULL,
          prepared_by TEXT NOT NULL,
          notes TEXT,
          subtotal REAL NOT NULL DEFAULT 0,
          include_vat INTEGER NOT NULL DEFAULT 1,
          vat_rate REAL NOT NULL DEFAULT 18,
          vat_amount REAL NOT NULL DEFAULT 0,
          total REAL NOT NULL DEFAULT 0,
          status TEXT NOT NULL DEFAULT 'issued',
          item_count INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS proforma_items (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          proforma_id TEXT NOT NULL REFERENCES proformas(id) ON DELETE CASCADE,
          product_id TEXT NOT NULL,
          sku TEXT NOT NULL,
          name TEXT NOT NULL,
          unit TEXT NOT NULL DEFAULT 'pcs',
          price REAL NOT NULL DEFAULT 0,
          quantity REAL NOT NULL DEFAULT 0,
          amount REAL NOT NULL DEFAULT 0,
          vat_amount REAL NOT NULL DEFAULT 0,
          total_amount REAL NOT NULL DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS orders (
          id TEXT PRIMARY KEY,
          order_number TEXT NOT NULL UNIQUE,
          sales_person_id TEXT NOT NULL,
          sales_person_name TEXT NOT NULL,
          subtotal REAL NOT NULL,
          include_vat INTEGER NOT NULL DEFAULT 1,
          vat_rate REAL NOT NULL DEFAULT 18,
          vat_amount REAL NOT NULL,
          total REAL NOT NULL,
          status TEXT NOT NULL,
          created_at TEXT NOT NULL,
          paid_at TEXT
        );

        CREATE TABLE IF NOT EXISTS order_items (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
          product_id TEXT NOT NULL,
          sku TEXT NOT NULL,
          name TEXT NOT NULL,
          unit TEXT DEFAULT 'pcs',
          price REAL NOT NULL,
          quantity REAL NOT NULL
        );

        CREATE TABLE IF NOT EXISTS requisitions (
          id TEXT PRIMARY KEY,
          req_number TEXT NOT NULL UNIQUE,
          source_warehouse TEXT NOT NULL,
          destination TEXT NOT NULL,
          priority TEXT NOT NULL DEFAULT 'Standard',
          requested_by TEXT NOT NULL,
          notes TEXT,
          total_units REAL NOT NULL DEFAULT 0,
          estimated_value REAL NOT NULL DEFAULT 0,
          status TEXT NOT NULL DEFAULT 'requested',
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS requisition_items (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          requisition_id TEXT NOT NULL REFERENCES requisitions(id) ON DELETE CASCADE,
          product_id TEXT NOT NULL,
          sku TEXT NOT NULL,
          name TEXT NOT NULL,
          unit TEXT DEFAULT 'pcs',
          price REAL NOT NULL,
          quantity REAL NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_products_name ON products(name COLLATE NOCASE);
        CREATE INDEX IF NOT EXISTS idx_products_sku ON products(sku COLLATE NOCASE);
        CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);
        CREATE INDEX IF NOT EXISTS idx_products_godown ON products(godown);
        CREATE INDEX IF NOT EXISTS idx_products_quoted ON products(times_quoted DESC);
        CREATE INDEX IF NOT EXISTS idx_customers_name ON customers(name COLLATE NOCASE);
        CREATE INDEX IF NOT EXISTS idx_proformas_number ON proformas(proforma_number COLLATE NOCASE);
        CREATE INDEX IF NOT EXISTS idx_proformas_customer ON proformas(customer_name COLLATE NOCASE);
        CREATE INDEX IF NOT EXISTS idx_proformas_created ON proformas(created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_proforma_items_pid ON proforma_items(proforma_id);
        """
    )


def import_xlsx(xlsx_path: str, db_path: str):
    if os.path.exists(db_path):
        os.remove(db_path)
    for ext in ("-wal", "-shm"):
        if os.path.exists(db_path + ext):
            os.remove(db_path + ext)

    conn = sqlite3.connect(db_path)
    init_schema(conn)

    # Seed settings
    conn.execute(
        """
        INSERT INTO settings (id, store_name, branch_name, currency, vat_rate, include_vat_default, low_stock_threshold)
        VALUES (1, 'Pentagon POS', 'Main Hardware Branch', 'Tsh', 18, 1, 50)
        """
    )

    print(f"Reading {xlsx_path} ...")
    ns = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
    with zipfile.ZipFile(xlsx_path) as z:
        shared = []
        if "xl/sharedStrings.xml" in z.namelist():
            root = ET.fromstring(z.read("xl/sharedStrings.xml"))
            for si in root.findall("m:si", ns):
                shared.append("".join(t.text or "" for t in si.findall(".//m:t", ns)))

        sroot = ET.fromstring(z.read("xl/worksheets/sheet1.xml"))
        rows = sroot.findall(".//m:sheetData/m:row", ns)

    proforma_map = {}   # qt_number -> dict
    proforma_items = [] # list of tuples
    product_map = {}    # sku -> dict
    customer_map = {}   # customer_name -> dict
    header_dates = {}   # qt_number -> iso date from group header

    current_header_date = None
    auto_sku_counter = 1

    for r in rows[1:]:
        vals = {}
        for c in r.findall("m:c", ns):
            ref = "".join(ch for ch in c.attrib.get("r", "") if ch.isalpha())
            t = c.attrib.get("t")
            v = c.find("m:v", ns)
            if t == "s" and v is not None:
                vals[ref] = shared[int(v.text)]
            elif t == "inlineStr":
                vals[ref] = "".join(x.text or "" for x in c.findall(".//m:t", ns))
            elif v is not None:
                vals[ref] = v.text

        col_a = (vals.get("A") or "").strip()
        if not col_a or col_a == "Total:":
            continue

        if col_a.startswith("Follow-up date:"):
            # Group header row e.g. "Follow-up date: QT-000462 | Customer: ... | Date and time: 01/12/2020"
            m_qt = re.search(r"Follow-up date:\s*([^|]+)", col_a)
            dt = parse_header_date(col_a)
            current_header_date = dt
            if m_qt and dt:
                header_dates[m_qt.group(1).strip()] = dt
            continue

        qt_num = col_a
        sku = (vals.get("B") or "").strip()
        item_name = (vals.get("C") or "").strip()
        qty = to_float(vals.get("D"), 0.0)
        uom = (vals.get("E") or "").strip() or "pcs"
        price = to_float(vals.get("F"), 0.0)
        amount = to_float(vals.get("G"), price * qty)
        customer = (vals.get("H") or "").strip() or "Walk-in / General"
        owner = (vals.get("I") or "").strip() or "Staff"
        vat = to_float(vals.get("J"), 0.0)
        total_incl = to_float(vals.get("K"), amount + vat)
        created_iso = (
            excel_serial_to_iso(vals.get("L"))
            or header_dates.get(qt_num)
            or current_header_date
            or "2024-01-01T09:00:00.000Z"
        )

        # Skip completely blank phantom lines with no SKU, no name, and 0 amount
        if not sku and not item_name and amount == 0 and total_incl == 0:
            continue

        if not sku:
            sku = f"MISC-{auto_sku_counter:05d}"
            auto_sku_counter += 1
        if not item_name:
            item_name = f"Item {sku}"

        # Upsert product (keep latest non-zero price & count quotes)
        prod = product_map.get(sku)
        if not prod:
            cat = infer_category(item_name)
            godown = infer_godown(cat)
            prod = {
                "id": f"prod_{re.sub(r'[^A-Za-z0-9_-]', '_', sku)}",
                "sku": sku,
                "name": item_name,
                "category": cat,
                "godown": godown,
                "bin": f"{godown[-1]}-{(len(product_map) % 40) + 1:02d}",
                "price": price,
                "cost_price": round(price * 0.7, 2) if price > 0 else 0,
                "stock": 200,
                "min_stock": 30,
                "unit": uom,
                "active": 1,
                "times_quoted": 1,
                "last_quoted_at": created_iso,
            }
            product_map[sku] = prod
        else:
            prod["times_quoted"] += 1
            if created_iso >= (prod["last_quoted_at"] or ""):
                prod["last_quoted_at"] = created_iso
                if price > 0:
                    prod["price"] = price
                    prod["cost_price"] = round(price * 0.7, 2)
                if uom:
                    prod["unit"] = uom

        # Upsert proforma header
        pf = proforma_map.get(qt_num)
        if not pf:
            pf_id = f"pi_{re.sub(r'[^A-Za-z0-9_-]', '_', qt_num)}"
            try:
                base_dt = datetime.datetime.fromisoformat(created_iso.replace("Z", ""))
                valid_until = (base_dt + datetime.timedelta(days=14)).strftime("%Y-%m-%d")
            except Exception:
                valid_until = created_iso[:10]
            pf = {
                "id": pf_id,
                "proforma_number": qt_num,
                "customer_name": customer,
                "prepared_by": owner,
                "valid_until": valid_until,
                "subtotal": 0.0,
                "vat_amount": 0.0,
                "total": 0.0,
                "item_count": 0,
                "created_at": created_iso,
            }
            proforma_map[qt_num] = pf

        pf["subtotal"] += amount
        pf["vat_amount"] += vat
        pf["total"] += total_incl
        pf["item_count"] += 1
        if created_iso > pf["created_at"]:
            pf["created_at"] = created_iso

        proforma_items.append(
            (
                pf["id"],
                prod["id"],
                sku,
                item_name,
                uom,
                price,
                qty,
                amount,
                vat,
                total_incl,
            )
        )

    # Aggregate customers from proformas
    for pf in proforma_map.values():
        cname = pf["customer_name"]
        cust = customer_map.get(cname)
        if not cust:
            cust = {
                "id": f"cust_{len(customer_map) + 1:04d}",
                "name": cname,
                "proforma_count": 0,
                "total_value": 0.0,
                "last_proforma_at": pf["created_at"],
            }
            customer_map[cname] = cust
        cust["proforma_count"] += 1
        cust["total_value"] += pf["total"]
        if pf["created_at"] > cust["last_proforma_at"]:
            cust["last_proforma_at"] = pf["created_at"]

    # Insert into SQLite in a single fast transaction
    with conn:
        conn.executemany(
            """
            INSERT INTO products (id, sku, name, category, spec, godown, bin, price, cost_price, stock, min_stock, unit, active, times_quoted, last_quoted_at)
            VALUES (:id, :sku, :name, :category, NULL, :godown, :bin, :price, :cost_price, :stock, :min_stock, :unit, :active, :times_quoted, :last_quoted_at)
            """,
            list(product_map.values()),
        )

        conn.executemany(
            """
            INSERT INTO customers (id, name, tin, contact, proforma_count, total_value, last_proforma_at)
            VALUES (:id, :name, NULL, NULL, :proforma_count, :total_value, :last_proforma_at)
            """,
            list(customer_map.values()),
        )

        conn.executemany(
            """
            INSERT INTO proformas (
              id, proforma_number, customer_name, customer_tin, customer_contact,
              payment_terms, valid_days, valid_until, prepared_by, notes,
              subtotal, include_vat, vat_rate, vat_amount, total, status, item_count, created_at
            )
            VALUES (
              :id, :proforma_number, :customer_name, NULL, NULL,
              '50% Deposit, Balance on Dispatch', 14, :valid_until, :prepared_by, NULL,
              round(:subtotal, 2), CASE WHEN :vat_amount > 0 THEN 1 ELSE 0 END, 18,
              round(:vat_amount, 2), round(:total, 2), 'issued', :item_count, :created_at
            )
            """,
            list(proforma_map.values()),
        )

        conn.executemany(
            """
            INSERT INTO proforma_items (proforma_id, product_id, sku, name, unit, price, quantity, amount, vat_amount, total_amount)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            proforma_items,
        )

        # Seed initial POS orders & warehouse requisitions using real imported products
        sample_prods = list(product_map.values())[:6]
        if len(sample_prods) >= 2:
            p0, p1 = sample_prods[0], sample_prods[1]
            sub = round(p0["price"] * 10 + p1["price"] * 20, 2)
            vat_a = round(sub * 0.18, 2)
            tot = round(sub + vat_a, 2)
            conn.execute(
                """
                INSERT INTO orders (id, order_number, sales_person_id, sales_person_name, subtotal, include_vat, vat_rate, vat_amount, total, status, created_at, paid_at)
                VALUES ('o1001', 'SO-1001', 'u3', 'Sales', ?, 1, 18, ?, ?, 'pending', '2026-12-20T09:30:00.000Z', NULL)
                """,
                (sub, vat_a, tot),
            )
            conn.executemany(
                "INSERT INTO order_items (order_id, product_id, sku, name, unit, price, quantity) VALUES (?, ?, ?, ?, ?, ?, ?)",
                [
                    ("o1001", p0["id"], p0["sku"], p0["name"], p0["unit"], p0["price"], 10),
                    ("o1001", p1["id"], p1["sku"], p1["name"], p1["unit"], p1["price"], 20),
                ],
            )
            conn.execute(
                """
                INSERT INTO requisitions (id, req_number, source_warehouse, destination, priority, requested_by, notes, total_units, estimated_value, status, created_at)
                VALUES ('wr101', 'WR-2026-101', 'Godown-A (Main)', 'Main Sales Counter', 'Urgent', 'Admin', 'Restock fast-moving proforma items', 30, ?, 'picking', '2026-12-20T10:15:00.000Z')
                """,
                (sub,),
            )
            conn.executemany(
                "INSERT INTO requisition_items (requisition_id, product_id, sku, name, unit, price, quantity) VALUES (?, ?, ?, ?, ?, ?, ?)",
                [
                    ("wr101", p0["id"], p0["sku"], p0["name"], p0["unit"], p0["price"], 10),
                    ("wr101", p1["id"], p1["sku"], p1["name"], p1["unit"], p1["price"], 20),
                ],
            )

    conn.close()
    size_mb = os.path.getsize(db_path) / (1024 * 1024)
    print(f"Done! Created {db_path} ({size_mb:.2f} MB)")
    print(f"  Products imported:       {len(product_map):,}")
    print(f"  Customers imported:      {len(customer_map):,}")
    print(f"  Proformas imported:      {len(proforma_map):,}")
    print(f"  Proforma items imported: {len(proforma_items):,}")


if __name__ == "__main__":
    xlsx = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_XLSX
    db = sys.argv[2] if len(sys.argv) > 2 else DEFAULT_DB
    import_xlsx(xlsx, db)
