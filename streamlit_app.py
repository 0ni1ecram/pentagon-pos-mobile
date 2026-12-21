"""
Pentagon POS — Mobile-First Walmart iOS-Inspired Streamlit App
Linked 2-Page Operations:
  1. Internal Operations (/hardware): 17,168+ Hardware Catalog, Warehouse Orders (WR), Proforma Invoices (PI)
  2. Admin Panel (/admin): Overview KPIs, Products CRUD + CSV Export, POS Orders, Staff Management, Store Settings
Backed directly by data/pentagon.db (SQLite).
"""

import csv
import html
import io
from typing import Any, Dict, List

import streamlit as st

import streamlit_db as db

st.set_page_config(
    page_title="Pentagon POS — Internal Ops & Admin",
    page_icon="⚡",
    layout="centered",
    initial_sidebar_state="collapsed",
)

# ==================== WALMART iOS MOBILE CSS ====================
st.markdown(
    """
    <style>
      .stApp {
        background-color: #F5F6F8;
      }
      .block-container {
        max-width: 480px !important;
        padding-top: 0.75rem !important;
        padding-bottom: 3rem !important;
        padding-left: 0.9rem !important;
        padding-right: 0.9rem !important;
      }
      #MainMenu, footer, header[data-testid="stHeader"] {
        visibility: hidden;
        height: 0;
      }
      .wm-header {
        background: linear-gradient(135deg, #0053E2 0%, #003EA8 100%);
        color: #FFFFFF;
        border-radius: 20px;
        padding: 14px 16px;
        margin-bottom: 12px;
        box-shadow: 0 4px 14px rgba(0, 83, 226, 0.22);
      }
      .wm-brand {
        font-size: 1.15rem;
        font-weight: 800;
        letter-spacing: -0.02em;
      }
      .wm-spark {
        color: #FFC220;
        font-weight: 900;
      }
      .wm-sub {
        font-size: 0.75rem;
        color: #DBEAFE;
        margin-top: 2px;
      }
      .wm-banner {
        background: #FFF4CC;
        border: 1px solid #FDE68A;
        color: #78350F;
        border-radius: 14px;
        padding: 10px 12px;
        font-size: 0.78rem;
        margin-bottom: 10px;
      }
      .wm-card {
        background: #FFFFFF;
        border: 1px solid #E5E7EB;
        border-radius: 16px;
        padding: 12px 14px;
        margin-bottom: 10px;
        box-shadow: 0 1px 3px rgba(0,0,0,0.04);
      }
      .wm-price {
        color: #2A8703;
        font-weight: 800;
        font-size: 1rem;
      }
      .wm-pill {
        display: inline-block;
        padding: 2px 8px;
        border-radius: 999px;
        font-size: 0.68rem;
        font-weight: 700;
        margin-right: 4px;
      }
      .wm-pill-blue { background: #E6F0FF; color: #0053E2; }
      .wm-pill-green { background: #EAF7E4; color: #2A8703; }
      .wm-pill-yellow { background: #FFF4CC; color: #92400E; }
      .wm-pill-red { background: #FEE2E2; color: #B91C1C; }
      .wm-pill-gray { background: #F3F4F6; color: #4B5563; }
      .wm-kpi {
        background: #FFFFFF;
        border: 1px solid #E5E7EB;
        border-radius: 16px;
        padding: 12px;
        text-align: left;
      }
      .wm-kpi-label {
        font-size: 0.72rem;
        color: #6B7280;
        font-weight: 600;
      }
      .wm-kpi-val {
        font-size: 1.15rem;
        font-weight: 800;
        color: #111827;
        margin-top: 2px;
      }
      div.stButton > button {
        border-radius: 999px !important;
        font-weight: 700 !important;
      }
      div[data-testid="stDownloadButton"] > button {
        border-radius: 999px !important;
        font-weight: 700 !important;
      }
      .stepper {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 4px;
        margin: 8px 0 4px 0;
      }
      .step-item {
        flex: 1;
        text-align: center;
        font-size: 0.68rem;
        font-weight: 700;
        padding: 4px 2px;
        border-radius: 999px;
      }
      .step-done { background: #0053E2; color: #FFFFFF; }
      .step-active { background: #FFC220; color: #111827; }
      .step-todo { background: #E5E7EB; color: #6B7280; }
    </style>
    """,
    unsafe_allow_html=True,
)


# ==================== SESSION STATE ====================
def init_state() -> None:
    defaults: Dict[str, Any] = {
        "user": None,
        "active_page": "Internal Ops",
        "draft": {},  # product_id -> item dict
        "ops_page_num": 1,
        "pf_page_num": 1,
        "admin_prod_page": 1,
        "hide_prices": False,
        "incl_vat": False,
    }
    for k, v in defaults.items():
        if k not in st.session_state:
            st.session_state[k] = v


init_state()


def fmt_money(val: float, currency: str = "Tsh") -> str:
    return f"{currency} {val:,.2f}"


def render_stepper(steps: List[str], current: str) -> None:
    idx = steps.index(current) if current in steps else 0
    parts = []
    for i, s in enumerate(steps):
        cls = "step-done" if i < idx else ("step-active" if i == idx else "step-todo")
        parts.append(f'<div class="step-item {cls}">{s.title()}</div>')
    st.markdown(f'<div class="stepper">{"".join(parts)}</div>', unsafe_allow_html=True)


def build_proforma_html(pf: Dict[str, Any], settings: Dict[str, Any]) -> str:
    cur = settings["currency"]
    rows_html = "".join(
        f"""
        <tr>
          <td style="padding:8px;border-bottom:1px solid #E5E7EB;">{i+1}</td>
          <td style="padding:8px;border-bottom:1px solid #E5E7EB;font-family:monospace;">{html.escape(str(it['sku']))}</td>
          <td style="padding:8px;border-bottom:1px solid #E5E7EB;font-weight:600;">{html.escape(str(it['name']))}</td>
          <td style="padding:8px;border-bottom:1px solid #E5E7EB;text-align:right;">{it['quantity']:g} {html.escape(str(it.get('unit','pcs')))}</td>
          <td style="padding:8px;border-bottom:1px solid #E5E7EB;text-align:right;">{fmt_money(it['price'], cur)}</td>
          <td style="padding:8px;border-bottom:1px solid #E5E7EB;text-align:right;font-weight:700;">{fmt_money(it['price']*it['quantity'], cur)}</td>
        </tr>
        """
        for i, it in enumerate(pf["items"])
    )
    return f"""<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Proforma Invoice {html.escape(pf['proforma_number'])}</title>
  <style>
    body {{ font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #111827; max-width: 820px; margin: 24px auto; padding: 24px; }}
    .top {{ display: flex; justify-content: space-between; border-bottom: 3px solid #0053E2; padding-bottom: 14px; margin-bottom: 18px; }}
    table {{ width: 100%; border-collapse: collapse; margin-top: 14px; font-size: 13px; }}
    th {{ background: #F3F4F6; text-align: left; padding: 8px; border-bottom: 2px solid #D1D5DB; }}
    .totals {{ margin-top: 18px; width: 320px; margin-left: auto; font-size: 14px; }}
    .totals div {{ display: flex; justify-content: space-between; padding: 4px 0; }}
    .grand {{ font-size: 17px; font-weight: 800; color: #0053E2; border-top: 2px solid #111827; padding-top: 8px !important; }}
    @media print {{ .no-print {{ display: none; }} }}
  </style>
</head>
<body>
  <div class="no-print" style="margin-bottom:14px;text-align:right;">
    <button onclick="window.print()" style="background:#0053E2;color:#fff;border:none;padding:8px 18px;border-radius:999px;font-weight:700;cursor:pointer;">Print / Save as PDF</button>
  </div>
  <div class="top">
    <div>
      <div style="font-size:22px;font-weight:800;color:#0053E2;">{html.escape(settings['store_name'])}</div>
      <div style="color:#6B7280;font-size:13px;">{html.escape(settings['branch_name'])}</div>
    </div>
    <div style="text-align:right;">
      <div style="font-size:18px;font-weight:800;">PROFORMA INVOICE</div>
      <div style="font-family:monospace;font-size:15px;color:#0053E2;font-weight:700;">{html.escape(pf['proforma_number'])}</div>
      <div style="font-size:12px;color:#6B7280;">Date: {str(pf['created_at'])[:10]} · Valid Until: {html.escape(str(pf['valid_until']))}</div>
    </div>
  </div>
  <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:10px;">
    <div>
      <strong>Bill To:</strong><br/>
      {html.escape(str(pf['customer_name']))}<br/>
      {f"TIN: {html.escape(str(pf['customer_tin']))}<br/>" if pf.get('customer_tin') else ""}
      {f"Contact: {html.escape(str(pf['customer_contact']))}" if pf.get('customer_contact') else ""}
    </div>
    <div style="text-align:right;">
      <strong>Prepared By:</strong> {html.escape(str(pf['prepared_by']))}<br/>
      <strong>Terms:</strong> {html.escape(str(pf['payment_terms']))}
    </div>
  </div>
  <table>
    <thead>
      <tr>
        <th>#</th><th>SKU</th><th>Description</th>
        <th style="text-align:right;">Qty</th>
        <th style="text-align:right;">Unit Price</th>
        <th style="text-align:right;">Amount</th>
      </tr>
    </thead>
    <tbody>{rows_html}</tbody>
  </table>
  <div class="totals">
    <div><span>Subtotal</span><span>{fmt_money(pf['subtotal'], cur)}</span></div>
    <div><span>VAT ({pf['vat_rate'] if pf['include_vat'] else 0}%)</span><span>{fmt_money(pf['vat_amount'], cur)}</span></div>
    <div class="grand"><span>GRAND TOTAL</span><span>{fmt_money(pf['total'], cur)}</span></div>
  </div>
  {f"<p style='margin-top:18px;font-size:12px;color:#4B5563;'><strong>Notes:</strong> {html.escape(str(pf['notes']))}</p>" if pf.get('notes') else ""}
</body>
</html>"""


# ==================== LOGIN SCREEN ====================
if not st.session_state["user"]:
    st.markdown(
        """
        <div class="wm-header" style="text-align:center;padding:24px 16px;">
          <div class="wm-brand" style="font-size:1.5rem;">Pentagon <span class="wm-spark">✦</span></div>
          <div class="wm-sub">Mobile Internal Operations & Admin Console</div>
        </div>
        """,
        unsafe_allow_html=True,
    )
    with st.container():
        st.markdown('<div class="wm-card">', unsafe_allow_html=True)
        st.subheader("Staff PIN Sign In")
        pin = st.text_input("Enter 4-digit Staff PIN", type="password", max_chars=4, placeholder="••••")
        c1, c2 = st.columns(2)
        with c1:
            if st.button("Sign In", type="primary", use_container_width=True):
                user = db.authenticate_pin(pin)
                if user:
                    st.session_state["user"] = user
                    st.rerun()
                else:
                    st.error("Invalid or disabled PIN.")
        with c2:
            if st.button("Demo Admin (1234)", use_container_width=True):
                user = db.authenticate_pin("1234")
                if user:
                    st.session_state["user"] = user
                    st.rerun()
        st.caption("Connected directly to SQLite (`data/pentagon.db`) · 17,168 SKUs · 5,231 Proformas · 681 Customers")
        st.markdown("</div>", unsafe_allow_html=True)
    st.stop()


# ==================== SHARED WALMART HEADER + 2-PAGE SWITCHER ====================
user = st.session_state["user"]
settings = db.get_settings()
cur = settings["currency"]
draft_items = list(st.session_state["draft"].values())
draft_units = sum(int(i["quantity"]) for i in draft_items)
draft_sub = sum(float(i["price"]) * float(i["quantity"]) for i in draft_items)

st.markdown(
    f"""
    <div class="wm-header">
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <div>
          <div style="font-size:0.85rem;font-weight:700;">Hi, {html.escape(user['name'])}</div>
          <div class="wm-sub">{html.escape(settings['branch_name'])} · VAT {settings['vat_rate']:g}%</div>
        </div>
        <div class="wm-brand">Pentagon <span class="wm-spark">✦</span></div>
        <div style="text-align:right;font-size:0.75rem;">
          <span style="background:#FFC220;color:#111827;padding:2px 8px;border-radius:999px;font-weight:800;">
            Draft: {len(draft_items)}
          </span>
        </div>
      </div>
    </div>
    """,
    unsafe_allow_html=True,
)

nav1, nav2, nav3 = st.columns([2, 2, 1])
with nav1:
    if st.button(
        "🏭 Internal Ops",
        type="primary" if st.session_state["active_page"] == "Internal Ops" else "secondary",
        use_container_width=True,
    ):
        st.session_state["active_page"] = "Internal Ops"
        st.rerun()
with nav2:
    if st.button(
        "🛡️ Admin Panel",
        type="primary" if st.session_state["active_page"] == "Admin Panel" else "secondary",
        use_container_width=True,
    ):
        st.session_state["active_page"] = "Admin Panel"
        st.rerun()
with nav3:
    if st.button("Exit", use_container_width=True):
        st.session_state["user"] = None
        st.rerun()


# ==================== PAGE 1: INTERNAL OPERATIONS (/hardware) ====================
if st.session_state["active_page"] == "Internal Ops":
    t_cat, t_draft, t_wh, t_pf = st.tabs(
        [
            "📦 Catalog",
            f"📋 Draft ({len(draft_items)})",
            "🚚 Warehouse",
            "📄 Proformas",
        ]
    )

    # ---------- CATALOG TAB ----------
    with t_cat:
        if draft_items:
            st.markdown(
                f'<div class="wm-banner"><strong>Draft ready:</strong> {len(draft_items)} SKU(s) · {draft_units:,} units · {fmt_money(draft_sub, cur)} — open the <strong>Draft</strong> tab to submit a Warehouse Order or Proforma Invoice.</div>',
                unsafe_allow_html=True,
            )

        q = st.text_input(
            "Search 17,168+ hardware items or SKU",
            placeholder="e.g. WASHER 16MM, BATTERY, 14530, BOLT...",
            label_visibility="collapsed",
        )

        cats, godowns = db.get_product_filters()
        fc1, fc2, fc3 = st.columns(3)
        with fc1:
            cat_sel = st.selectbox("Category", ["All"] + cats, key="ops_cat")
        with fc2:
            gd_sel = st.selectbox("Godown", ["All"] + godowns, key="ops_gd")
        with fc3:
            sort_sel = st.selectbox(
                "Sort",
                ["popular", "name_asc", "price_asc", "price_desc", "stock_asc"],
                format_func=lambda x: {
                    "popular": "Most Quoted",
                    "name_asc": "Name A→Z",
                    "price_asc": "Price Low→High",
                    "price_desc": "Price High→Low",
                    "stock_asc": "Stock Lowest",
                }[x],
                key="ops_sort",
            )

        tc1, tc2 = st.columns(2)
        with tc1:
            hide_prices = st.toggle("Hide Prices", value=st.session_state["hide_prices"])
            st.session_state["hide_prices"] = hide_prices
        with tc2:
            incl_vat = st.toggle(f"INCL VAT ({settings['vat_rate']:g}%)", value=st.session_state["incl_vat"])
            st.session_state["incl_vat"] = incl_vat

        per_page = 15
        items, total = db.query_products(
            q=q,
            category=cat_sel,
            godown=gd_sel,
            status="active",
            sort=sort_sel,
            page=st.session_state["ops_page_num"],
            limit=per_page,
        )
        max_page = max(1, (total + per_page - 1) // per_page)
        if st.session_state["ops_page_num"] > max_page:
            st.session_state["ops_page_num"] = 1

        st.caption(f"Showing {len(items)} of **{total:,}** items (Page {st.session_state['ops_page_num']}/{max_page})")

        for p in items:
            disp_price = p["price"] * (1 + settings["vat_rate"] / 100.0) if incl_vat else p["price"]
            in_draft = st.session_state["draft"].get(p["id"], {}).get("quantity", 0)
            low_badge = '<span class="wm-pill wm-pill-yellow">Low Stock</span>' if p["stock"] <= p["min_stock"] else ""
            price_html = (
                ""
                if hide_prices
                else f'<div class="wm-price">{fmt_money(disp_price, cur)} <span style="font-size:0.65rem;color:#6B7280;font-weight:600;">{"INCL VAT" if incl_vat else "EXCL VAT"}</span></div>'
            )
            st.markdown(
                f"""
                <div class="wm-card">
                  <div>
                    <span class="wm-pill wm-pill-gray">{html.escape(p['sku'])}</span>
                    <span class="wm-pill wm-pill-blue">{html.escape(p.get('godown') or 'Godown-A')} · {html.escape(p.get('bin') or 'A-01')}</span>
                    {low_badge}
                  </div>
                  <div style="font-weight:700;font-size:0.9rem;margin-top:4px;color:#111827;">{html.escape(p['name'])}</div>
                  <div style="font-size:0.74rem;color:#6B7280;margin-top:2px;">
                    {html.escape(p['category'])} · Unit: <strong>{html.escape(p['unit'])}</strong> · Stock: <strong>{p['stock']:,}</strong>
                  </div>
                  {price_html}
                </div>
                """,
                unsafe_allow_html=True,
            )
            b1, b2, b3 = st.columns([2, 1, 1])
            with b1:
                qty_val = st.number_input(
                    "Qty",
                    min_value=0,
                    value=int(in_draft) if in_draft else 10,
                    step=10,
                    key=f"qty_{p['id']}",
                    label_visibility="collapsed",
                )
            with b2:
                if st.button("Add" if not in_draft else f"Set ({int(in_draft)})", key=f"add_{p['id']}", type="primary", use_container_width=True):
                    if qty_val > 0:
                        st.session_state["draft"][p["id"]] = {
                            "product_id": p["id"],
                            "sku": p["sku"],
                            "name": p["name"],
                            "unit": p["unit"],
                            "price": float(p["price"]),
                            "quantity": int(qty_val),
                        }
                    else:
                        st.session_state["draft"].pop(p["id"], None)
                    st.rerun()
            with b3:
                if in_draft and st.button("✕", key=f"rm_{p['id']}", use_container_width=True):
                    st.session_state["draft"].pop(p["id"], None)
                    st.rerun()

        pc1, pc2 = st.columns(2)
        with pc1:
            if st.button("← Previous", disabled=st.session_state["ops_page_num"] <= 1, use_container_width=True, key="cat_prev"):
                st.session_state["ops_page_num"] -= 1
                st.rerun()
        with pc2:
            if st.button("Next →", disabled=st.session_state["ops_page_num"] >= max_page, use_container_width=True, key="cat_next"):
                st.session_state["ops_page_num"] += 1
                st.rerun()

    # ---------- DRAFT BUILDER TAB (WAREHOUSE ORDER OR PROFORMA) ----------
    with t_draft:
        mode = st.radio(
            "Operation Type",
            ["Order from Warehouse", "Generate Proforma Invoice"],
            horizontal=True,
        )
        if not draft_items:
            st.info("Your draft is empty. Add items from the **Catalog** tab first.")
        else:
            for it in draft_items:
                dc1, dc2 = st.columns([4, 1])
                with dc1:
                    st.markdown(
                        f"**{it['name']}** (`{it['sku']}`)  \n"
                        f"{it['quantity']} {it.get('unit','pcs')} × {fmt_money(it['price'], cur)} = **{fmt_money(it['price']*it['quantity'], cur)}**"
                    )
                with dc2:
                    if st.button("Remove", key=f"draft_rm_{it['product_id']}"):
                        st.session_state["draft"].pop(it["product_id"], None)
                        st.rerun()
            st.divider()

            if mode == "Order from Warehouse":
                src = st.selectbox("Source Warehouse / Godown", ["Godown-A (Main)", "Godown-B (Fasteners)", "Godown-C (Heavy Hardware)"])
                dst = st.selectbox("Destination Bay", ["Main Sales Counter", "Workshop Bay", "Site Dispatch Bay"])
                prio = st.radio("Priority", ["Standard", "Urgent"], horizontal=True)
                notes = st.text_input("Internal Notes (optional)", placeholder="e.g. Needed before 3pm dispatch truck")
                if st.button("Submit Warehouse Order", type="primary", use_container_width=True):
                    created = db.create_requisition(src, dst, prio, user["name"], notes, draft_items)
                    st.session_state["draft"] = {}
                    st.success(f"Created Warehouse Order **{created['req_number']}**")
                    st.rerun()
            else:
                cust_search = st.text_input("Search 681 Existing Customers", placeholder="e.g. KILOMBERO, MTIBWA, ALAF...")
                cust_matches = db.query_customers(cust_search, limit=25)
                cust_options = ["-- Enter Custom Customer --"] + [
                    f"{c['name']} ({c['proforma_count']} quotes)" for c in cust_matches
                ]
                chosen = st.selectbox("Pick Existing Customer", cust_options)
                default_cust = ""
                if chosen != "-- Enter Custom Customer --":
                    default_cust = chosen.rsplit(" (", 1)[0]
                customer_name = st.text_input("Customer / Company Name*", value=default_cust)
                cc1, cc2 = st.columns(2)
                with cc1:
                    customer_tin = st.text_input("TIN / VRN", placeholder="104-882-910")
                with cc2:
                    customer_contact = st.text_input("Phone / Contact", placeholder="+255 7...")
                pc1, pc2 = st.columns(2)
                with pc1:
                    terms = st.selectbox(
                        "Payment Terms",
                        [
                            "50% Deposit, Balance on Dispatch",
                            "Cash / Mobile Money",
                            "Net 14 Days (Approved Account)",
                            "Net 30 Days (Corporate LPO)",
                        ],
                    )
                with pc2:
                    valid_days = st.selectbox("Valid For (Days)", [7, 14, 30], index=1)
                inc_vat = st.checkbox(f"Include VAT ({settings['vat_rate']:g}%)", value=True)
                pf_notes = st.text_input("Quote Notes (optional)", placeholder="Delivery timeline or LPO reference")

                vat_val = round(draft_sub * settings["vat_rate"] / 100.0, 2) if inc_vat else 0.0
                grand = draft_sub + vat_val
                st.markdown(
                    f"""
                    <div class="wm-card">
                      <div style="display:flex;justify-content:space-between;font-size:0.82rem;"><span>Subtotal</span><span>{fmt_money(draft_sub, cur)}</span></div>
                      <div style="display:flex;justify-content:space-between;font-size:0.82rem;"><span>VAT ({settings['vat_rate'] if inc_vat else 0:g}%)</span><span>{fmt_money(vat_val, cur)}</span></div>
                      <div style="display:flex;justify-content:space-between;font-size:1rem;font-weight:800;margin-top:6px;padding-top:6px;border-top:1px solid #E5E7EB;">
                        <span>Grand Total</span><span style="color:#2A8703;">{fmt_money(grand, cur)}</span>
                      </div>
                    </div>
                    """,
                    unsafe_allow_html=True,
                )
                if st.button("Generate Proforma Invoice", type="primary", use_container_width=True):
                    if not customer_name.strip():
                        st.error("Please enter or select a customer name.")
                    else:
                        created = db.create_proforma(
                            customer_name, customer_tin, customer_contact, terms, int(valid_days), inc_vat, pf_notes, user["name"], draft_items
                        )
                        st.session_state["draft"] = {}
                        st.success(f"Generated Proforma **{created['proforma_number']}** ({fmt_money(created['total'], cur)})")
                        st.rerun()

    # ---------- WAREHOUSE ORDERS TAB ----------
    with t_wh:
        reqs = db.list_requisitions()
        st.caption(f"**{len(reqs)}** internal warehouse requisitions")
        for r in reqs:
            prio_cls = "wm-pill-red" if r["priority"] == "Urgent" else "wm-pill-gray"
            st.markdown(
                f"""
                <div class="wm-card">
                  <div style="display:flex;justify-content:space-between;align-items:flex-start;">
                    <div>
                      <strong>{html.escape(r['req_number'])}</strong>
                      <span class="wm-pill {prio_cls}">{html.escape(r['priority'])}</span>
                      <div style="font-size:0.78rem;color:#4B5563;margin-top:2px;">
                        {html.escape(r['source_warehouse'])} → <strong>{html.escape(r['destination'])}</strong>
                      </div>
                      <div style="font-size:0.7rem;color:#9CA3AF;">By {html.escape(r['requested_by'])} · {str(r['created_at'])[:10]}</div>
                    </div>
                    <div style="text-align:right;">
                      <div style="font-weight:800;color:#0053E2;">{r['total_units']:g} pcs</div>
                      <div style="font-size:0.74rem;color:#2A8703;font-weight:700;">{fmt_money(r['estimated_value'], cur)}</div>
                    </div>
                  </div>
                </div>
                """,
                unsafe_allow_html=True,
            )
            render_stepper(["requested", "picking", "dispatched", "received"], r["status"])
            with st.expander(f"Manage {r['req_number']} ({len(r['items'])} SKUs)"):
                for it in r["items"]:
                    st.write(f"- **{it['name']}** (`{it['sku']}`) — {it['quantity']:g} {it.get('unit','pcs')}")
                if r.get("notes"):
                    st.caption(f"Note: {r['notes']}")
                sc = st.columns(4)
                for idx_s, st_val in enumerate(["requested", "picking", "dispatched", "received"]):
                    with sc[idx_s]:
                        if st.button(st_val.title(), key=f"req_{r['id']}_{st_val}", disabled=r["status"] == st_val, use_container_width=True):
                            db.update_requisition_status(r["id"], st_val)
                            st.rerun()

    # ---------- PROFORMAS TAB ----------
    with t_pf:
        pf_q = st.text_input("Search 5,231 Proformas (QT/PI number, customer, owner)", placeholder="e.g. QT-005697, KILOMBERO, ALAF...")
        pf_per_page = 12
        pfs, pf_total = db.query_proformas(q=pf_q, page=st.session_state["pf_page_num"], limit=pf_per_page)
        pf_max = max(1, (pf_total + pf_per_page - 1) // pf_per_page)
        if st.session_state["pf_page_num"] > pf_max:
            st.session_state["pf_page_num"] = 1

        st.caption(f"Showing {len(pfs)} of **{pf_total:,}** proforma invoices (Page {st.session_state['pf_page_num']}/{pf_max})")

        for pf in pfs:
            st_cls = "wm-pill-green" if pf["status"] == "converted" else "wm-pill-blue"
            st.markdown(
                f"""
                <div class="wm-card">
                  <div style="display:flex;justify-content:space-between;align-items:flex-start;">
                    <div>
                      <strong>{html.escape(pf['proforma_number'])}</strong>
                      <span class="wm-pill {st_cls}">{html.escape(pf['status'].title())}</span>
                      <div style="font-size:0.82rem;font-weight:700;margin-top:3px;">{html.escape(pf['customer_name'])}</div>
                      <div style="font-size:0.72rem;color:#6B7280;">By {html.escape(pf['prepared_by'])} · {str(pf['created_at'])[:10]} · {len(pf['items'])} item(s)</div>
                    </div>
                    <div class="wm-price">{fmt_money(pf['total'], cur)}</div>
                  </div>
                </div>
                """,
                unsafe_allow_html=True,
            )
            with st.expander(f"View / Print {pf['proforma_number']}"):
                for it in pf["items"]:
                    st.write(f"- **{it['name']}** (`{it['sku']}`) — {it['quantity']:g} {it.get('unit','pcs')} × {fmt_money(it['price'], cur)} = **{fmt_money(it['price']*it['quantity'], cur)}**")
                st.caption(f"Subtotal: {fmt_money(pf['subtotal'], cur)} | VAT: {fmt_money(pf['vat_amount'], cur)} | Total: {fmt_money(pf['total'], cur)}")
                ac1, ac2 = st.columns(2)
                with ac1:
                    html_doc = build_proforma_html(pf, settings)
                    st.download_button(
                        "🖨️ Printable HTML",
                        data=html_doc,
                        file_name=f"{pf['proforma_number']}.html",
                        mime="text/html",
                        key=f"dl_{pf['id']}",
                        use_container_width=True,
                    )
                with ac2:
                    if st.button("🏭 Convert to Warehouse", key=f"conv_{pf['id']}", type="primary", use_container_width=True):
                        created = db.create_requisition(
                            "Godown-A (Main)",
                            "Site Dispatch Bay",
                            "Standard",
                            user["name"],
                            f"From Proforma {pf['proforma_number']} ({pf['customer_name']})",
                            pf["items"],
                        )
                        db.update_proforma_status(pf["id"], "converted")
                        st.success(f"Created {created['req_number']}")
                        st.rerun()

        pp1, pp2 = st.columns(2)
        with pp1:
            if st.button("← Previous", disabled=st.session_state["pf_page_num"] <= 1, use_container_width=True, key="pf_prev"):
                st.session_state["pf_page_num"] -= 1
                st.rerun()
        with pp2:
            if st.button("Next →", disabled=st.session_state["pf_page_num"] >= pf_max, use_container_width=True, key="pf_next"):
                st.session_state["pf_page_num"] += 1
                st.rerun()


# ==================== PAGE 2: ADMIN PANEL (/admin) ====================
else:
    if user["role"] != "Admin":
        st.warning("Admin role required to manage products, staff, and settings.")
        st.stop()

    a_over, a_prod, a_ord, a_staff, a_set = st.tabs(
        ["🏠 Overview", "📦 Products", "🧾 Orders", "👥 Staff", "⚙️ Settings"]
    )

    with a_over:
        stats = db.get_overview_stats()
        k1, k2 = st.columns(2)
        with k1:
            st.markdown(f'<div class="wm-kpi"><div class="wm-kpi-label">Hardware SKUs</div><div class="wm-kpi-val">{stats["total_products"]:,}</div></div>', unsafe_allow_html=True)
        with k2:
            st.markdown(f'<div class="wm-kpi"><div class="wm-kpi-label">Proforma Invoices</div><div class="wm-kpi-val">{stats["total_proformas"]:,}</div></div>', unsafe_allow_html=True)
        st.write("")
        k3, k4 = st.columns(2)
        with k3:
            st.markdown(f'<div class="wm-kpi"><div class="wm-kpi-label">Customers</div><div class="wm-kpi-val">{stats["total_customers"]:,}</div></div>', unsafe_allow_html=True)
        with k4:
            st.markdown(f'<div class="wm-kpi"><div class="wm-kpi-label">Open Warehouse Orders</div><div class="wm-kpi-val">{stats["open_reqs"]:,}</div></div>', unsafe_allow_html=True)
        st.write("")
        if st.button("🏭 Open Internal Hardware Operations →", type="primary", use_container_width=True):
            st.session_state["active_page"] = "Internal Ops"
            st.rerun()

    with a_prod:
        with st.expander("➕ Add New Product"):
            with st.form("add_prod_form", clear_on_submit=True):
                p_name = st.text_input("Product Name*")
                c1, c2 = st.columns(2)
                with c1:
                    p_sku = st.text_input("SKU*")
                    p_price = st.number_input("Selling Price", min_value=0.0, step=100.0)
                    p_stock = st.number_input("Stock", min_value=0, value=100, step=10)
                with c2:
                    p_cat = st.text_input("Category", value="Bolts & Fasteners")
                    p_cost = st.number_input("Cost Price", min_value=0.0, step=100.0)
                    p_unit = st.text_input("Unit", value="pcs")
                p_gd = st.selectbox("Godown", ["Godown-A", "Godown-B", "Godown-C"])
                if st.form_submit_button("Save Product", type="primary", use_container_width=True):
                    ok, msg = db.save_product(None, p_sku, p_name, p_cat, p_gd, f"{p_gd[-1]}-01", p_price, p_cost, int(p_stock), 25, p_unit, True)
                    if ok:
                        st.success(msg)
                        st.rerun()
                    else:
                        st.error(msg)

        aq = st.text_input("Search products by name or SKU", key="admin_pq")
        a_items, a_total = db.query_products(q=aq, status="all", sort="popular", page=st.session_state["admin_prod_page"], limit=15)
        st.caption(f"**{a_total:,}** total products in SQLite")

        # CSV export of current page
        buf = io.StringIO()
        w = csv.writer(buf)
        w.writerow(["SKU", "Name", "Category", "Godown", "Price", "Stock", "Unit", "Active"])
        for p in a_items:
            w.writerow([p["sku"], p["name"], p["category"], p["godown"], p["price"], p["stock"], p["unit"], p["active"]])
        st.download_button("⬇️ Export Visible CSV", data=buf.getvalue(), file_name="pentagon_products.csv", mime="text/csv")

        for p in a_items:
            st.markdown(
                f"""
                <div class="wm-card">
                  <div style="display:flex;justify-content:space-between;">
                    <div>
                      <span class="wm-pill wm-pill-gray">{html.escape(p['sku'])}</span>
                      <span class="wm-pill {'wm-pill-green' if p['active'] else 'wm-pill-red'}">{'Active' if p['active'] else 'Disabled'}</span>
                      <div style="font-weight:700;font-size:0.88rem;margin-top:3px;">{html.escape(p['name'])}</div>
                      <div style="font-size:0.72rem;color:#6B7280;">{html.escape(p['category'])} · Stock: {p['stock']} {html.escape(p['unit'])}</div>
                    </div>
                    <div class="wm-price">{fmt_money(p['price'], cur)}</div>
                  </div>
                </div>
                """,
                unsafe_allow_html=True,
            )
            if st.button("Disable" if p["active"] else "Enable", key=f"tog_p_{p['id']}"):
                db.toggle_product_active(p["id"], not p["active"])
                st.rerun()

    with a_ord:
        orders = db.list_orders()
        for o in orders:
            st.markdown(
                f"""
                <div class="wm-card">
                  <div style="display:flex;justify-content:space-between;">
                    <div><strong>{html.escape(o['order_number'])}</strong> · {html.escape(o['sales_person_name'])}</div>
                    <div class="wm-price">{fmt_money(o['total'], cur)}</div>
                  </div>
                </div>
                """,
                unsafe_allow_html=True,
            )
            render_stepper(["pending", "preparing", "paid", "completed"], o["status"])
            oc = st.columns(4)
            for idx_o, st_o in enumerate(["pending", "preparing", "paid", "completed"]):
                with oc[idx_o]:
                    if st.button(st_o.title(), key=f"ord_{o['id']}_{st_o}", disabled=o["status"] == st_o, use_container_width=True):
                        db.update_order_status(o["id"], st_o)
                        st.rerun()

    with a_staff:
        with st.expander("➕ Add Staff Member"):
            with st.form("add_staff_form", clear_on_submit=True):
                s_name = st.text_input("Full Name*")
                s_role = st.selectbox("Role", ["SalesPerson", "Cashier", "Admin"])
                s_pin = st.text_input("4-Digit PIN*", max_chars=4, type="password")
                if st.form_submit_button("Add Staff", type="primary", use_container_width=True):
                    ok, msg = db.save_user(None, s_name, s_role, s_pin, True)
                    if ok:
                        st.success(msg)
                        st.rerun()
                    else:
                        st.error(msg)

        for u in db.list_users():
            st.markdown(
                f"""
                <div class="wm-card">
                  <strong>{html.escape(u['name'])}</strong>
                  <span class="wm-pill wm-pill-blue">{html.escape(u['role'])}</span>
                  <span class="wm-pill {'wm-pill-green' if u['active'] else 'wm-pill-red'}">{'Active' if u['active'] else 'Disabled'}</span>
                  <div style="font-size:0.72rem;color:#6B7280;margin-top:2px;">PIN: •••• (HMAC hashed)</div>
                </div>
                """,
                unsafe_allow_html=True,
            )
            uc1, uc2 = st.columns(2)
            with uc1:
                if st.button("Disable" if u["active"] else "Enable", key=f"tog_u_{u['id']}", use_container_width=True):
                    ok, msg = db.save_user(u["id"], u["name"], u["role"], None, not u["active"])
                    if not ok:
                        st.error(msg)
                    else:
                        st.rerun()
            with uc2:
                if st.button("Delete", key=f"del_u_{u['id']}", use_container_width=True):
                    ok, msg = db.delete_user(u["id"], user["id"])
                    if not ok:
                        st.error(msg)
                    else:
                        st.rerun()

    with a_set:
        with st.form("settings_form"):
            sn = st.text_input("Store Name", value=settings["store_name"])
            bn = st.text_input("Branch Name", value=settings["branch_name"])
            c1, c2 = st.columns(2)
            with c1:
                cu = st.text_input("Currency", value=settings["currency"])
            with c2:
                vr = st.number_input("VAT Rate (%)", min_value=0.0, max_value=50.0, value=float(settings["vat_rate"]))
            ls = st.number_input("Low-Stock Threshold", min_value=0, value=int(settings["low_stock_threshold"]))
            iv = st.checkbox("Include VAT by default", value=bool(settings["include_vat_default"]))
            if st.form_submit_button("Save Settings", type="primary", use_container_width=True):
                db.save_settings({
                    "store_name": sn,
                    "branch_name": bn,
                    "currency": cu,
                    "vat_rate": vr,
                    "low_stock_threshold": ls,
                    "include_vat_default": iv,
                })
                st.success("Settings saved to SQLite.")
                st.rerun()
