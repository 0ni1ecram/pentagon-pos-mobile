"""
SQLite data layer for the Streamlit version of Pentagon POS.
Reads and writes the shared data/pentagon.db database (17,168 products,
5,231 proforma invoices, 681 customers, warehouse requisitions, orders, staff, settings).
"""

import datetime
import hashlib
import hmac
import os
import sqlite3
from typing import Any, Dict, List, Optional, Tuple

REPO_ROOT = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(REPO_ROOT, "data", "pentagon.db")
SESSION_SECRET = os.environ.get("SESSION_SECRET", "pentagon-pos-dev-signing-secret-v1")


def hash_pin(pin: str) -> str:
    return hmac.new(
        SESSION_SECRET.encode("utf-8"),
        f"pin:{pin}".encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()


def verify_pin(pin: str, pin_hash: str) -> bool:
    return hmac.compare_digest(hash_pin(pin), pin_hash)


def get_conn() -> sqlite3.Connection:
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    _ensure_core_seed(conn)
    return conn


def _ensure_core_seed(conn: sqlite3.Connection) -> None:
    conn.executescript(
        """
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
        """
    )
    if not conn.execute("SELECT id FROM settings WHERE id = 1").fetchone():
        conn.execute(
            "INSERT INTO settings (id, store_name, branch_name, currency, vat_rate, include_vat_default, low_stock_threshold) "
            "VALUES (1, 'Pentagon POS', 'Main Hardware Branch', 'Tsh', 18, 1, 50)"
        )
        conn.commit()
    cnt = conn.execute("SELECT COUNT(*) as c FROM users").fetchone()["c"]
    if cnt == 0:
        conn.executemany(
            "INSERT INTO users (id, name, role, pin_hash, active, created_at) VALUES (?, ?, ?, ?, 1, ?)",
            [
                ("u1", "Admin", "Admin", hash_pin("1234"), "2026-07-01T08:00:00.000Z"),
                ("u2", "Cashier", "Cashier", hash_pin("2345"), "2026-07-02T08:00:00.000Z"),
                ("u3", "Sales", "SalesPerson", hash_pin("3456"), "2026-07-03T08:00:00.000Z"),
            ],
        )
        conn.commit()


# ==================== AUTH & USERS ====================
def authenticate_pin(pin: str) -> Optional[Dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute("SELECT * FROM users WHERE active = 1").fetchall()
        for r in rows:
            if verify_pin(pin.strip(), r["pin_hash"]):
                return {
                    "id": r["id"],
                    "name": r["name"],
                    "role": r["role"],
                    "active": bool(r["active"]),
                    "created_at": r["created_at"],
                }
    return None


def list_users() -> List[Dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute("SELECT id, name, role, active, created_at FROM users ORDER BY created_at ASC").fetchall()
        return [dict(r) for r in rows]


def save_user(
    user_id: Optional[str], name: str, role: str, pin_code: Optional[str], active: bool
) -> Tuple[bool, str]:
    name = name.strip()
    if not name:
        return False, "Staff name is required."
    if not user_id and (not pin_code or not pin_code.isdigit() or len(pin_code) != 4):
        return False, "PIN must be exactly 4 digits."
    if pin_code and (not pin_code.isdigit() or len(pin_code) != 4):
        return False, "PIN must be exactly 4 digits."

    with get_conn() as conn:
        all_users = conn.execute("SELECT * FROM users").fetchall()
        if pin_code:
            ph = hash_pin(pin_code)
            if any(u["pin_hash"] == ph and u["id"] != user_id for u in all_users):
                return False, "That 4-digit PIN is already in use."
        if user_id:
            cur = next((u for u in all_users if u["id"] == user_id), None)
            if not cur:
                return False, "User not found."
            active_admins = [u for u in all_users if u["role"] == "Admin" and u["active"]]
            if cur["role"] == "Admin" and cur["active"] and (role != "Admin" or not active) and len(active_admins) <= 1:
                return False, "Cannot demote or disable the last active Admin."
            next_hash = hash_pin(pin_code) if pin_code else cur["pin_hash"]
            conn.execute(
                "UPDATE users SET name = ?, role = ?, pin_hash = ?, active = ? WHERE id = ?",
                (name, role, next_hash, 1 if active else 0, user_id),
            )
            conn.commit()
            return True, "Staff member updated."
        else:
            new_id = f"u{int(datetime.datetime.utcnow().timestamp() * 1000)}"
            conn.execute(
                "INSERT INTO users (id, name, role, pin_hash, active, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                (new_id, name, role, hash_pin(pin_code or "0000"), 1 if active else 0, datetime.datetime.utcnow().isoformat() + "Z"),
            )
            conn.commit()
            return True, "Staff member added."


def delete_user(user_id: str, current_user_id: str) -> Tuple[bool, str]:
    if user_id == current_user_id:
        return False, "You cannot delete your own active Admin account."
    with get_conn() as conn:
        all_users = conn.execute("SELECT * FROM users").fetchall()
        target = next((u for u in all_users if u["id"] == user_id), None)
        if not target:
            return False, "User not found."
        remaining_admins = [u for u in all_users if u["id"] != user_id and u["role"] == "Admin" and u["active"]]
        if target["role"] == "Admin" and not remaining_admins:
            return False, "Cannot delete the last active Admin."
        conn.execute("DELETE FROM users WHERE id = ?", (user_id,))
        conn.commit()
        return True, f"{target['name']} removed."


# ==================== SETTINGS & STATS ====================
def get_settings() -> Dict[str, Any]:
    with get_conn() as conn:
        r = conn.execute("SELECT * FROM settings WHERE id = 1").fetchone()
        return {
            "store_name": r["store_name"],
            "branch_name": r["branch_name"],
            "currency": r["currency"],
            "vat_rate": float(r["vat_rate"]),
            "include_vat_default": bool(r["include_vat_default"]),
            "low_stock_threshold": int(r["low_stock_threshold"]),
        }


def save_settings(s: Dict[str, Any]) -> None:
    with get_conn() as conn:
        conn.execute(
            "UPDATE settings SET store_name=?, branch_name=?, currency=?, vat_rate=?, include_vat_default=?, low_stock_threshold=? WHERE id=1",
            (
                s["store_name"].strip(),
                s["branch_name"].strip(),
                s["currency"].strip(),
                float(s["vat_rate"]),
                1 if s["include_vat_default"] else 0,
                int(s["low_stock_threshold"]),
            ),
        )
        conn.commit()


def get_overview_stats() -> Dict[str, Any]:
    with get_conn() as conn:
        total_products = conn.execute("SELECT COUNT(*) as c FROM products").fetchone()["c"]
        low_stock = conn.execute("SELECT COUNT(*) as c FROM products WHERE active=1 AND stock <= min_stock").fetchone()["c"]
        total_proformas = conn.execute("SELECT COUNT(*) as c FROM proformas").fetchone()["c"]
        total_customers = conn.execute("SELECT COUNT(*) as c FROM customers").fetchone()["c"]
        open_reqs = conn.execute("SELECT COUNT(*) as c FROM requisitions WHERE status != 'received'").fetchone()["c"]
        paid_rev = conn.execute(
            "SELECT COALESCE(SUM(total), 0) as s, COALESCE(SUM(vat_amount), 0) as v FROM orders WHERE status IN ('paid','completed')"
        ).fetchone()
        return {
            "total_products": total_products,
            "low_stock": low_stock,
            "total_proformas": total_proformas,
            "total_customers": total_customers,
            "open_reqs": open_reqs,
            "paid_revenue": float(paid_rev["s"]),
            "paid_vat": float(paid_rev["v"]),
        }


# ==================== PRODUCTS ====================
def get_product_filters() -> Tuple[List[str], List[str]]:
    with get_conn() as conn:
        cats = [r["category"] for r in conn.execute("SELECT DISTINCT category FROM products ORDER BY category ASC").fetchall()]
        godowns = [r["godown"] for r in conn.execute("SELECT DISTINCT godown FROM products WHERE godown IS NOT NULL ORDER BY godown ASC").fetchall()]
        return cats, godowns


def query_products(
    q: str = "",
    category: str = "All",
    godown: str = "All",
    status: str = "active",
    sort: str = "popular",
    page: int = 1,
    limit: int = 24,
) -> Tuple[List[Dict[str, Any]], int]:
    where: List[str] = []
    params: List[Any] = []
    if q.strip():
        like = f"%{q.strip()}%"
        where.append("(name LIKE ? COLLATE NOCASE OR sku LIKE ? COLLATE NOCASE OR category LIKE ? COLLATE NOCASE)")
        params.extend([like, like, like])
    if category and category != "All":
        where.append("category = ?")
        params.append(category)
    if godown and godown != "All":
        where.append("godown = ?")
        params.append(godown)
    if status == "active":
        where.append("active = 1")
    elif status == "disabled":
        where.append("active = 0")
    elif status == "low_stock":
        where.append("active = 1 AND stock <= min_stock")

    where_sql = f"WHERE {' AND '.join(where)}" if where else ""
    order_map = {
        "popular": "ORDER BY times_quoted DESC, name ASC",
        "name_asc": "ORDER BY name COLLATE NOCASE ASC",
        "price_asc": "ORDER BY price ASC",
        "price_desc": "ORDER BY price DESC",
        "stock_asc": "ORDER BY stock ASC",
    }
    order_sql = order_map.get(sort, order_map["popular"])
    offset = (max(1, page) - 1) * limit

    with get_conn() as conn:
        total = conn.execute(f"SELECT COUNT(*) as c FROM products {where_sql}", params).fetchone()["c"]
        rows = conn.execute(
            f"SELECT * FROM products {where_sql} {order_sql} LIMIT ? OFFSET ?",
            [*params, limit, offset],
        ).fetchall()
        return [dict(r) for r in rows], int(total)


def save_product(
    product_id: Optional[str],
    sku: str,
    name: str,
    category: str,
    godown: str,
    bin_loc: str,
    price: float,
    cost_price: float,
    stock: int,
    min_stock: int,
    unit: str,
    active: bool,
) -> Tuple[bool, str]:
    sku = sku.strip().upper()
    name = name.strip()
    if not name or not sku:
        return False, "Product name and SKU are required."
    with get_conn() as conn:
        dup = conn.execute(
            "SELECT id FROM products WHERE sku = ? COLLATE NOCASE AND id != ?",
            (sku, product_id or ""),
        ).fetchone()
        if dup:
            return False, f'SKU "{sku}" already exists.'
        if product_id:
            conn.execute(
                "UPDATE products SET sku=?, name=?, category=?, godown=?, bin=?, price=?, cost_price=?, stock=?, min_stock=?, unit=?, active=? WHERE id=?",
                (sku, name, category.strip() or "General Hardware", godown, bin_loc, price, cost_price, stock, min_stock, unit, 1 if active else 0, product_id),
            )
            conn.commit()
            return True, "Product updated."
        new_id = f"p{int(datetime.datetime.utcnow().timestamp() * 1000)}"
        conn.execute(
            "INSERT INTO products (id, sku, name, category, godown, bin, price, cost_price, stock, min_stock, unit, active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (new_id, sku, name, category.strip() or "General Hardware", godown, bin_loc, price, cost_price, stock, min_stock, unit, 1 if active else 0),
        )
        conn.commit()
        return True, "Product created."


def toggle_product_active(product_id: str, active: bool) -> None:
    with get_conn() as conn:
        conn.execute("UPDATE products SET active = ? WHERE id = ?", (1 if active else 0, product_id))
        conn.commit()


# ==================== CUSTOMERS ====================
def query_customers(q: str = "", limit: int = 30) -> List[Dict[str, Any]]:
    with get_conn() as conn:
        if q.strip():
            rows = conn.execute(
                "SELECT * FROM customers WHERE name LIKE ? COLLATE NOCASE ORDER BY proforma_count DESC, name ASC LIMIT ?",
                (f"%{q.strip()}%", limit),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM customers ORDER BY proforma_count DESC, name ASC LIMIT ?",
                (limit,),
            ).fetchall()
        return [dict(r) for r in rows]


# ==================== PROFORMAS ====================
def query_proformas(q: str = "", page: int = 1, limit: int = 20) -> Tuple[List[Dict[str, Any]], int]:
    where = ""
    params: List[Any] = []
    if q.strip():
        like = f"%{q.strip()}%"
        where = "WHERE proforma_number LIKE ? COLLATE NOCASE OR customer_name LIKE ? COLLATE NOCASE OR prepared_by LIKE ? COLLATE NOCASE"
        params = [like, like, like]
    offset = (max(1, page) - 1) * limit
    with get_conn() as conn:
        total = conn.execute(f"SELECT COUNT(*) as c FROM proformas {where}", params).fetchone()["c"]
        rows = conn.execute(
            f"SELECT * FROM proformas {where} ORDER BY created_at DESC LIMIT ? OFFSET ?",
            [*params, limit, offset],
        ).fetchall()
        result = []
        for r in rows:
            pf = dict(r)
            items = conn.execute(
                "SELECT product_id, sku, name, unit, price, quantity FROM proforma_items WHERE proforma_id = ? ORDER BY id ASC",
                (pf["id"],),
            ).fetchall()
            pf["items"] = [dict(i) for i in items]
            result.append(pf)
        return result, int(total)


def create_proforma(
    customer_name: str,
    customer_tin: str,
    customer_contact: str,
    payment_terms: str,
    valid_days: int,
    include_vat: bool,
    notes: str,
    prepared_by: str,
    items: List[Dict[str, Any]],
) -> Dict[str, Any]:
    settings = get_settings()
    vat_rate = settings["vat_rate"]
    subtotal = round(sum(float(i["price"]) * float(i["quantity"]) for i in items), 2)
    vat_amount = round((subtotal * vat_rate) / 100.0, 2) if include_vat else 0.0
    total = round(subtotal + vat_amount, 2)
    now = datetime.datetime.utcnow()
    created_at = now.strftime("%Y-%m-%dT%H:%M:%S.000Z")
    valid_until = (now + datetime.timedelta(days=max(1, valid_days))).strftime("%Y-%m-%d")

    with get_conn() as conn:
        cnt = conn.execute("SELECT COUNT(*) as c FROM proformas").fetchone()["c"]
        pf_num = f"PI-2026-{1000 + int(cnt) + 1}"
        pf_id = f"pi{int(now.timestamp() * 1000)}"
        conn.execute(
            """
            INSERT INTO proformas (
              id, proforma_number, customer_name, customer_tin, customer_contact,
              payment_terms, valid_days, valid_until, prepared_by, notes,
              subtotal, include_vat, vat_rate, vat_amount, total, status, item_count, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'issued', ?, ?)
            """,
            (
                pf_id,
                pf_num,
                customer_name.strip(),
                customer_tin.strip() or None,
                customer_contact.strip() or None,
                payment_terms,
                valid_days,
                valid_until,
                prepared_by,
                notes.strip() or None,
                subtotal,
                1 if include_vat else 0,
                vat_rate,
                vat_amount,
                total,
                len(items),
                created_at,
            ),
        )
        for it in items:
            amt = round(float(it["price"]) * float(it["quantity"]), 2)
            v_amt = round((amt * vat_rate) / 100.0, 2) if include_vat else 0.0
            conn.execute(
                "INSERT INTO proforma_items (proforma_id, product_id, sku, name, unit, price, quantity, amount, vat_amount, total_amount) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (pf_id, it["product_id"], it["sku"], it["name"], it.get("unit", "pcs"), float(it["price"]), float(it["quantity"]), amt, v_amt, round(amt + v_amt, 2)),
            )
        # Upsert customer
        ex = conn.execute("SELECT id FROM customers WHERE name = ? COLLATE NOCASE", (customer_name.strip(),)).fetchone()
        if ex:
            conn.execute(
                "UPDATE customers SET proforma_count = proforma_count + 1, total_value = total_value + ?, last_proforma_at = ? WHERE id = ?",
                (total, created_at, ex["id"]),
            )
        else:
            conn.execute(
                "INSERT INTO customers (id, name, tin, contact, proforma_count, total_value, last_proforma_at) VALUES (?, ?, ?, ?, 1, ?, ?)",
                (f"cust_{int(now.timestamp() * 1000)}", customer_name.strip(), customer_tin.strip() or None, customer_contact.strip() or None, total, created_at),
            )
        conn.commit()
    return {
        "id": pf_id,
        "proforma_number": pf_num,
        "customer_name": customer_name.strip(),
        "total": total,
        "valid_until": valid_until,
    }


def update_proforma_status(pf_id: str, status: str) -> None:
    with get_conn() as conn:
        conn.execute("UPDATE proformas SET status = ? WHERE id = ?", (status, pf_id))
        conn.commit()


# ==================== WAREHOUSE REQUISITIONS ====================
def list_requisitions() -> List[Dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute("SELECT * FROM requisitions ORDER BY created_at DESC LIMIT 100").fetchall()
        res = []
        for r in rows:
            req = dict(r)
            items = conn.execute(
                "SELECT product_id, sku, name, unit, price, quantity FROM requisition_items WHERE requisition_id = ? ORDER BY id ASC",
                (req["id"],),
            ).fetchall()
            req["items"] = [dict(i) for i in items]
            res.append(req)
        return res


def create_requisition(
    source_warehouse: str,
    destination: str,
    priority: str,
    requested_by: str,
    notes: str,
    items: List[Dict[str, Any]],
) -> Dict[str, Any]:
    now = datetime.datetime.utcnow()
    total_units = sum(float(i["quantity"]) for i in items)
    est_val = round(sum(float(i["price"]) * float(i["quantity"]) for i in items), 2)
    with get_conn() as conn:
        cnt = conn.execute("SELECT COUNT(*) as c FROM requisitions").fetchone()["c"]
        req_num = f"WR-2026-{100 + int(cnt) + 1}"
        req_id = f"wr{int(now.timestamp() * 1000)}"
        conn.execute(
            "INSERT INTO requisitions (id, req_number, source_warehouse, destination, priority, requested_by, notes, total_units, estimated_value, status, created_at) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'requested', ?)",
            (req_id, req_num, source_warehouse, destination, priority, requested_by, notes.strip() or None, total_units, est_val, now.strftime("%Y-%m-%dT%H:%M:%S.000Z")),
        )
        for it in items:
            conn.execute(
                "INSERT INTO requisition_items (requisition_id, product_id, sku, name, unit, price, quantity) VALUES (?, ?, ?, ?, ?, ?, ?)",
                (req_id, it["product_id"], it["sku"], it["name"], it.get("unit", "pcs"), float(it["price"]), float(it["quantity"])),
            )
        conn.commit()
    return {"id": req_id, "req_number": req_num}


def update_requisition_status(req_id: str, status: str) -> None:
    with get_conn() as conn:
        conn.execute("UPDATE requisitions SET status = ? WHERE id = ?", (status, req_id))
        conn.commit()


# ==================== ORDERS ====================
def list_orders() -> List[Dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute("SELECT * FROM orders ORDER BY created_at DESC LIMIT 100").fetchall()
        res = []
        for r in rows:
            o = dict(r)
            items = conn.execute(
                "SELECT product_id, sku, name, unit, price, quantity FROM order_items WHERE order_id = ? ORDER BY id ASC",
                (o["id"],),
            ).fetchall()
            o["items"] = [dict(i) for i in items]
            res.append(o)
        return res


def update_order_status(order_id: str, status: str) -> None:
    with get_conn() as conn:
        existing = conn.execute("SELECT paid_at FROM orders WHERE id = ?", (order_id,)).fetchone()
        if not existing:
            return
        paid_at = existing["paid_at"]
        if status in ("paid", "completed") and not paid_at:
            paid_at = datetime.datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%S.000Z")
        conn.execute("UPDATE orders SET status = ?, paid_at = ? WHERE id = ?", (status, paid_at, order_id))
        conn.commit()
