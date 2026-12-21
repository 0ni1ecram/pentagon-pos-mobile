"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRightLeft,
  Check,
  ClipboardList,
  Copy,
  Eye,
  EyeOff,
  FileText,
  LayoutGrid,
  List,
  LogOut,
  MapPin,
  Minus,
  Package,
  Plus,
  Printer,
  Search,
  Shield,
  SlidersHorizontal,
  Trash2,
  Truck,
  Warehouse,
  X,
} from "lucide-react";
import { BottomSheet } from "@/components/BottomSheet";
import { RequisitionStepper } from "@/components/RequisitionStepper";
import { SparkMark } from "@/components/SparkMark";
import {
  apiCreateProforma,
  apiCreateRequisition,
  apiLoadOperations,
  apiLogout,
  apiMe,
  apiQueryCustomers,
  apiQueryProducts,
  apiQueryProformas,
  apiUpdateProformaStatus,
  apiUpdateRequisitionStatus,
} from "@/lib/clientApi";
import { formatMoney, formatShortDate } from "@/lib/format";
import type {
  Customer,
  OrderItem,
  Product,
  ProformaInvoice,
  PublicStaffUser,
  RequisitionStatus,
  StoreSettings,
  WarehouseRequisition,
} from "@/lib/types";

type OpsTab = "catalog" | "warehouse" | "proformas";
type DraftMode = "warehouse" | "proforma";
type SortBy = "popular" | "name_asc" | "price_asc" | "price_desc" | "stock_asc";

const WAREHOUSES = [
  "Godown-A (Main)",
  "Godown-B (Fasteners)",
  "Godown-C (Heavy Hardware)",
];

const DESTINATIONS = [
  "Main Sales Counter",
  "Workshop Bay",
  "Site Dispatch Bay",
];

const PAYMENT_TERMS = [
  "Cash / Mobile Money",
  "50% Deposit, Balance on Dispatch",
  "Net 14 Days (Approved Account)",
  "Net 30 Days (Corporate LPO)",
];

export default function HardwareOpsPage() {
  const router = useRouter();
  const [me, setMe] = useState<PublicStaffUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<OpsTab>("catalog");

  const [products, setProducts] = useState<Product[]>([]);
  const [totalProducts, setTotalProducts] = useState(0);
  const [productPage, setProductPage] = useState(1);
  const [loadingMoreProducts, setLoadingMoreProducts] = useState(false);
  const [categories, setCategories] = useState<string[]>([]);
  const [godowns, setGodowns] = useState<string[]>([]);

  const [requisitions, setRequisitions] = useState<WarehouseRequisition[]>([]);
  const [proformas, setProformas] = useState<ProformaInvoice[]>([]);
  const [totalProformas, setTotalProformas] = useState(0);
  const [proformaPage, setProformaPage] = useState(1);
  const [loadingMoreProformas, setLoadingMoreProformas] = useState(false);
  const [customerSuggestions, setCustomerSuggestions] = useState<Customer[]>([]);
  const [settings, setSettings] = useState<StoreSettings>({
    store_name: "Pentagon POS",
    branch_name: "Main Hardware Branch",
    currency: "Tsh",
    vat_rate: 18,
    include_vat_default: true,
    low_stock_threshold: 50,
  });

  // Catalog view controls
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [godownFilter, setGodownFilter] = useState("All");
  const [sortBy, setSortBy] = useState<SortBy>("popular");
  const [hidePrices, setHidePrices] = useState(false);
  const [showInclVat, setShowInclVat] = useState(false);
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");

  // Internal ops draft bag (used for BOTH Warehouse Order & Proforma Invoice)
  const [draftItems, setDraftItems] = useState<OrderItem[]>([]);
  const [draftOpen, setDraftOpen] = useState(false);
  const [draftMode, setDraftMode] = useState<DraftMode>("warehouse");
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);

  // Warehouse Requisition form
  const [sourceWarehouse, setSourceWarehouse] = useState(WAREHOUSES[0]);
  const [destination, setDestination] = useState(DESTINATIONS[0]);
  const [priority, setPriority] = useState<"Standard" | "Urgent">("Standard");
  const [reqNotes, setReqNotes] = useState("");

  // Proforma Invoice form
  const [customerName, setCustomerName] = useState("");
  const [customerTin, setCustomerTin] = useState("");
  const [customerContact, setCustomerContact] = useState("");
  const [paymentTerms, setPaymentTerms] = useState(PAYMENT_TERMS[1]);
  const [validDays, setValidDays] = useState(14);
  const [includeVat, setIncludeVat] = useState(true);
  const [proformaNotes, setProformaNotes] = useState("");

  // Detail sheets
  const [selectedReq, setSelectedReq] = useState<WarehouseRequisition | null>(null);
  const [selectedProforma, setSelectedProforma] = useState<ProformaInvoice | null>(null);

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const showToast = useCallback((type: "ok" | "err", text: string) => {
    setToast({ type, text });
    setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3000);
  }, []);

  const loadOps = useCallback(async () => {
    setLoading(true);
    try {
      const user = await apiMe();
      if (!user) {
        router.replace("/");
        return;
      }
      setMe(user);
      const data = await apiLoadOperations();
      setProducts(data.products.items);
      setTotalProducts(data.products.total);
      setProductPage(1);
      setCategories(data.products.categories);
      setGodowns(data.products.godowns);
      setRequisitions(data.requisitions);
      setProformas(data.proformas.items);
      setTotalProformas(data.proformas.total);
      setProformaPage(1);
      setSettings(data.settings);
    } catch {
      showToast("err", "Failed to load operations catalog");
    } finally {
      setLoading(false);
    }
  }, [router, showToast]);

  useEffect(() => {
    loadOps();
  }, [loadOps]);

  // Live SQLite-backed search/filter for products
  useEffect(() => {
    if (loading) return;
    const t = setTimeout(async () => {
      if (tab === "proformas") {
        const res = await apiQueryProformas({ q: query, page: 1, limit: 25 });
        setProformas(res.items);
        setTotalProformas(res.total);
        setProformaPage(1);
      } else {
        const res = await apiQueryProducts({
          q: query,
          category: categoryFilter,
          godown: godownFilter,
          status: "active",
          sort: sortBy,
          page: 1,
          limit: 40,
        });
        setProducts(res.items);
        setTotalProducts(res.total);
        setProductPage(1);
        if (res.categories.length) setCategories(res.categories);
        if (res.godowns.length) setGodowns(res.godowns);
      }
    }, 180);
    return () => clearTimeout(t);
  }, [query, categoryFilter, godownFilter, sortBy, tab, loading]);

  // Customer autocomplete from SQLite customers table (681 imported customers)
  useEffect(() => {
    if (!draftOpen || draftMode !== "proforma") return;
    const t = setTimeout(async () => {
      const list = await apiQueryCustomers(customerName);
      setCustomerSuggestions(list);
    }, 150);
    return () => clearTimeout(t);
  }, [customerName, draftOpen, draftMode]);

  const loadMoreProducts = async () => {
    setLoadingMoreProducts(true);
    try {
      const next = productPage + 1;
      const res = await apiQueryProducts({
        q: query,
        category: categoryFilter,
        godown: godownFilter,
        status: "active",
        sort: sortBy,
        page: next,
        limit: 40,
      });
      setProducts((prev) => [...prev, ...res.items]);
      setProductPage(next);
    } finally {
      setLoadingMoreProducts(false);
    }
  };

  const loadMoreProformas = async () => {
    setLoadingMoreProformas(true);
    try {
      const next = proformaPage + 1;
      const res = await apiQueryProformas({ q: query, page: next, limit: 25 });
      setProformas((prev) => [...prev, ...res.items]);
      setProformaPage(next);
    } finally {
      setLoadingMoreProformas(false);
    }
  };

  const logout = async () => {
    await apiLogout();
    router.replace("/");
  };

  const filteredProducts = products;

  // Draft item helpers
  const getQty = (productId: string) =>
    draftItems.find((i) => i.product_id === productId)?.quantity || 0;

  const setQty = (p: Product, nextQty: number) => {
    const qty = Math.max(0, Math.round(nextQty));
    setDraftItems((prev) => {
      if (qty === 0) return prev.filter((i) => i.product_id !== p.id);
      const exists = prev.find((i) => i.product_id === p.id);
      if (exists) {
        return prev.map((i) =>
          i.product_id === p.id ? { ...i, quantity: qty } : i
        );
      }
      return [
        ...prev,
        {
          product_id: p.id,
          sku: p.sku,
          name: p.name,
          unit: p.unit,
          price: p.price,
          quantity: qty,
        },
      ];
    });
  };

  const draftLineCount = draftItems.length;
  const draftTotalUnits = useMemo(
    () => draftItems.reduce((s, i) => s + i.quantity, 0),
    [draftItems]
  );
  const draftSubtotal = useMemo(
    () => draftItems.reduce((s, i) => s + i.price * i.quantity, 0),
    [draftItems]
  );
  const draftVat = includeVat ? (draftSubtotal * settings.vat_rate) / 100 : 0;
  const draftGrandTotal = draftSubtotal + draftVat;

  const displayPrice = (price: number) =>
    showInclVat ? price * (1 + settings.vat_rate / 100) : price;

  const openRequisitionsCount = useMemo(
    () => requisitions.filter((r) => r.status !== "received").length,
    [requisitions]
  );

  // Submit Warehouse Requisition
  const submitRequisition = async () => {
    setFormError("");
    if (draftItems.length === 0) {
      return setFormError("Add at least one hardware item first.");
    }
    setSaving(true);
    try {
      const res = await apiCreateRequisition({
        source_warehouse: sourceWarehouse,
        destination,
        priority,
        notes: reqNotes.trim() || undefined,
        items: draftItems,
        requested_by: me?.name,
      });
      if (!res.ok || !res.data) {
        setFormError(res.error || "Could not create warehouse order");
        return;
      }
      setRequisitions((prev) => [res.data!, ...prev]);
      setDraftItems([]);
      setReqNotes("");
      setDraftOpen(false);
      setTab("warehouse");
      setSelectedReq(res.data);
      showToast("ok", `Warehouse order ${res.data.req_number} created`);
    } catch {
      setFormError("Network error");
    } finally {
      setSaving(false);
    }
  };

  // Submit Proforma Invoice
  const submitProforma = async () => {
    setFormError("");
    if (draftItems.length === 0) {
      return setFormError("Add at least one hardware item first.");
    }
    if (!customerName.trim()) {
      return setFormError("Enter the customer or company name.");
    }
    setSaving(true);
    try {
      const res = await apiCreateProforma({
        customer_name: customerName.trim(),
        customer_tin: customerTin.trim() || undefined,
        customer_contact: customerContact.trim() || undefined,
        payment_terms: paymentTerms,
        valid_days: validDays,
        include_vat: includeVat,
        notes: proformaNotes.trim() || undefined,
        items: draftItems,
        prepared_by: me?.name,
      });
      if (!res.ok || !res.data) {
        setFormError(res.error || "Could not generate proforma invoice");
        return;
      }
      setProformas((prev) => [res.data!, ...prev]);
      setTotalProformas((n) => n + 1);
      setDraftItems([]);
      setCustomerName("");
      setCustomerTin("");
      setCustomerContact("");
      setProformaNotes("");
      setDraftOpen(false);
      setTab("proformas");
      setSelectedProforma(res.data);
      showToast("ok", `Proforma ${res.data.proforma_number} generated`);
    } catch {
      setFormError("Network error");
    } finally {
      setSaving(false);
    }
  };

  const advanceRequisition = async (
    req: WarehouseRequisition,
    status: RequisitionStatus
  ) => {
    setSaving(true);
    try {
      const res = await apiUpdateRequisitionStatus(req.id, status);
      if (!res.ok || !res.data) {
        showToast("err", res.error || "Update failed");
        return;
      }
      setRequisitions((prev) =>
        prev.map((r) => (r.id === req.id ? res.data! : r))
      );
      setSelectedReq(res.data);
      showToast("ok", `${req.req_number} marked ${status}`);
    } catch {
      showToast("err", "Network error");
    } finally {
      setSaving(false);
    }
  };

  const convertProformaToWarehouse = async (pf: ProformaInvoice) => {
    setSaving(true);
    try {
      const reqRes = await apiCreateRequisition({
        source_warehouse: WAREHOUSES[0],
        destination: "Site Dispatch Bay",
        priority: "Standard",
        notes: `Generated from Proforma ${pf.proforma_number} (${pf.customer_name})`,
        items: pf.items,
        requested_by: me?.name,
      });
      if (!reqRes.ok || !reqRes.data) {
        showToast("err", reqRes.error || "Could not create warehouse order");
        return;
      }
      const pfRes = await apiUpdateProformaStatus(pf.id, "converted");
      if (pfRes.ok && pfRes.data) {
        setProformas((prev) =>
          prev.map((x) => (x.id === pf.id ? pfRes.data! : x))
        );
        setSelectedProforma(pfRes.data);
      }
      setRequisitions((prev) => [reqRes.data!, ...prev]);
      showToast(
        "ok",
        `Created ${reqRes.data.req_number} from ${pf.proforma_number}`
      );
    } catch {
      showToast("err", "Network error");
    } finally {
      setSaving(false);
    }
  };

  const copyProformaSummary = async (pf: ProformaInvoice) => {
    const lines = [
      `PROFORMA INVOICE ${pf.proforma_number}`,
      `${settings.store_name} — ${settings.branch_name}`,
      `Customer: ${pf.customer_name}${pf.customer_tin ? ` (TIN: ${pf.customer_tin})` : ""}`,
      `Valid Until: ${pf.valid_until} | Terms: ${pf.payment_terms}`,
      "",
      ...pf.items.map(
        (i, idx) =>
          `${idx + 1}. ${i.name} (${i.sku}) — ${i.quantity} ${i.unit || "PC"} × ${formatMoney(i.price, settings.currency)} = ${formatMoney(i.price * i.quantity, settings.currency)}`
      ),
      "",
      `Subtotal: ${formatMoney(pf.subtotal, settings.currency)}`,
      pf.include_vat
        ? `VAT (${pf.vat_rate}%): ${formatMoney(pf.vat_amount, settings.currency)}`
        : "VAT: Excluded",
      `TOTAL: ${formatMoney(pf.total, settings.currency)}`,
    ].join("\n");

    try {
      await navigator.clipboard.writeText(lines);
      showToast("ok", "Proforma summary copied");
    } catch {
      showToast("err", "Could not access clipboard");
    }
  };

  return (
    <div className="max-w-[430px] mx-auto min-h-screen bg-wm-bg sm:border-x sm:border-gray-200 flex flex-col relative pb-24 print:max-w-none print:border-0 print:pb-0">
      {/* WALMART iOS ROYAL BLUE STICKY HEADER */}
      <header className="sticky top-0 z-40 bg-wm-blue text-white shadow-sm print:hidden">
        {/* Top Row: Greeting | Brand Spark | Draft Bag & Logout */}
        <div className="flex items-center justify-between px-4 pt-3 pb-2">
          <div className="min-w-0">
            <p className="text-sm font-bold leading-tight truncate">
              Hi, {me?.name || "Staff"}
            </p>
            <p className="text-[11px] text-blue-100 leading-tight">
              Internal Operations
            </p>
          </div>

          <div className="flex items-center gap-1">
            <span className="text-base font-extrabold tracking-tight">
              Pentagon
            </span>
            <SparkMark size={20} />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setFormError("");
                setDraftOpen(true);
              }}
              aria-label="Open requisition or proforma draft"
              className="flex flex-col items-center justify-center relative px-1"
            >
              <div className="relative">
                <ClipboardList size={20} />
                <span className="absolute -top-1.5 -right-2.5 min-w-[18px] h-[18px] px-1 rounded-full bg-wm-yellow text-wm-ink text-[10px] font-extrabold flex items-center justify-center">
                  {draftLineCount}
                </span>
              </div>
              <span className="text-[10px] font-semibold text-blue-100 mt-0.5 leading-none max-w-[68px] truncate">
                {hidePrices
                  ? `${draftTotalUnits} pcs`
                  : formatMoney(draftSubtotal, settings.currency)}
              </span>
            </button>

            <button
              type="button"
              onClick={logout}
              aria-label="Sign out"
              title="Sign out"
              className="w-9 h-9 rounded-full bg-white/15 active:bg-white/25 flex items-center justify-center"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>

        {/* 2-Page Linked Switcher Bar */}
        <div className="px-4 pb-2">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-full bg-wm-blueDark/60">
            <Link
              href="/admin"
              className="h-8 rounded-full text-xs font-semibold text-blue-100 flex items-center justify-center gap-1.5 active:bg-white/10"
            >
              <Shield size={13} />
              Admin Panel
            </Link>
            <span className="h-8 rounded-full bg-white text-wm-blue text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-sm">
              <Warehouse size={13} />
              Internal Ops
            </span>
          </div>
        </div>

        {/* White Pill Search Bar */}
        <div className="px-4 pb-2.5">
          <div className="flex items-center bg-white rounded-full h-11 px-3.5 shadow-sm">
            <Search size={18} className="text-gray-500 shrink-0 mr-2" />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
              }}
              placeholder={
                tab === "proformas"
                  ? "Search QT number, customer, or owner..."
                  : "Search 17,000+ hardware items or SKU..."
              }
              aria-label="Search internal hardware catalog"
              className="w-full text-sm text-wm-ink placeholder:text-gray-400 bg-transparent focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="p-1 text-gray-400 active:text-gray-600"
              >
                <X size={16} />
              </button>
            )}
          </div>
        </div>

        {/* Sub-header Context Strip: Mode Quick-Toggle */}
        <div className="w-full flex items-center justify-between px-4 py-2 bg-wm-blueDark/45 border-t border-white/10 text-xs">
          <span className="flex items-center gap-1.5 font-semibold truncate">
            <MapPin size={13} className="text-wm-yellow shrink-0" />
            <span className="truncate">
              {godownFilter === "All" ? "All Godowns (A/B/C)" : godownFilter}
            </span>
          </span>
          <button
            type="button"
            onClick={() => {
              setDraftMode((m) => (m === "warehouse" ? "proforma" : "warehouse"));
            }}
            className="flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/15 text-white font-semibold shrink-0 active:bg-white/25"
          >
            <ArrowRightLeft size={11} className="text-wm-yellow" />
            {draftMode === "warehouse" ? "Warehouse Order" : "Proforma Mode"}
          </button>
        </div>
      </header>

      {/* MAIN CONTENT */}
      <main className="flex-1 px-4 pt-4 space-y-3.5 print:hidden">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 gap-3">
            <div className="w-8 h-8 border-2 border-wm-blue border-t-transparent rounded-full animate-spin" />
            <p className="text-xs text-wm-muted">Loading internal catalog...</p>
          </div>
        ) : tab === "catalog" ? (
          /* ================= HARDWARE CATALOG TAB ================= */
          <>
            {/* Yellow Internal Operations Mode Banner */}
            <div className="rounded-2xl bg-wm-yellowSoft border border-amber-200 px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-bold text-amber-950">
                  {draftMode === "warehouse"
                    ? "Warehouse Requisition Mode"
                    : "Proforma Invoice Mode"}
                </p>
                <p className="text-[11px] text-amber-900">
                  {draftLineCount > 0
                    ? `${draftLineCount} SKU${draftLineCount === 1 ? "" : "s"} (${draftTotalUnits.toLocaleString()} units) ready in draft`
                    : "Tap + Add on items to request from godown or quote"}
                </p>
              </div>
              {draftLineCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setFormError("");
                    setDraftOpen(true);
                  }}
                  className="px-3 py-1.5 rounded-full bg-wm-blue text-white text-xs font-bold shrink-0 active:bg-wm-blueDark"
                >
                  Open Draft
                </button>
              )}
            </div>

            {/* Category Filter Pills */}
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 pb-0.5">
              <button
                type="button"
                onClick={() => setFilterSheetOpen(true)}
                className="shrink-0 h-9 px-3.5 rounded-full bg-gray-200/80 text-wm-ink text-xs font-semibold flex items-center gap-1.5 active:bg-gray-300"
              >
                <SlidersHorizontal size={14} />
                Filter
              </button>

              {["All", ...categories].map((cat) => {
                const active = categoryFilter === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`shrink-0 h-9 px-3.5 rounded-full text-xs font-semibold border transition-colors ${
                      active
                        ? "bg-wm-blue text-white border-wm-blue"
                        : "bg-white text-wm-ink border-gray-200 active:bg-gray-50"
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            {/* Controls Row: Count + Hide Prices + VAT + List/Grid */}
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-wm-ink">
                {totalProducts.toLocaleString()} items
              </span>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setHidePrices((v) => !v)}
                  className={`h-8 px-2.5 rounded-full text-[11px] font-semibold border flex items-center gap-1 ${
                    hidePrices
                      ? "bg-wm-ink text-white border-wm-ink"
                      : "bg-white text-wm-ink border-gray-300"
                  }`}
                >
                  {hidePrices ? <EyeOff size={12} /> : <Eye size={12} />}
                  {hidePrices ? "Hidden" : "Prices"}
                </button>

                {!hidePrices && (
                  <button
                    type="button"
                    onClick={() => setShowInclVat((v) => !v)}
                    className={`h-8 px-2.5 rounded-full text-[11px] font-semibold border ${
                      showInclVat
                        ? "bg-wm-blueSoft text-wm-blue border-wm-blue/40"
                        : "bg-white text-wm-muted border-gray-300"
                    }`}
                  >
                    {showInclVat ? "INCL VAT" : "EXCL VAT"}
                  </button>
                )}

                <div className="flex rounded-full border border-gray-300 bg-white overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setViewMode("list")}
                    aria-label="List view"
                    className={`w-8 h-8 flex items-center justify-center ${
                      viewMode === "list"
                        ? "bg-wm-blue text-white"
                        : "text-gray-500"
                    }`}
                  >
                    <List size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("grid")}
                    aria-label="Grid view"
                    className={`w-8 h-8 flex items-center justify-center ${
                      viewMode === "grid"
                        ? "bg-wm-blue text-white"
                        : "text-gray-500"
                    }`}
                  >
                    <LayoutGrid size={14} />
                  </button>
                </div>
              </div>
            </div>

            {/* Catalog Items (List or 2-Col Grid) */}
            {filteredProducts.length === 0 ? (
              <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center">
                <Package size={28} className="mx-auto text-gray-300 mb-2" />
                <p className="text-sm font-semibold text-wm-ink">
                  No hardware items match
                </p>
                <p className="text-xs text-wm-muted mt-1">
                  Try clearing search, category, or godown filters.
                </p>
              </div>
            ) : viewMode === "grid" ? (
              <div className="grid grid-cols-2 gap-2.5">
                {filteredProducts.map((p) => {
                  const qty = getQty(p.id);
                  const isLow = p.stock <= p.min_stock;
                  return (
                    <div
                      key={p.id}
                      className="bg-white rounded-2xl border border-gray-200 shadow-card p-3 flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1 mb-1.5">
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-gray-100 text-gray-600 truncate">
                            {p.godown || "Godown-A"} · {p.bin || "A-01"}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                              isLow
                                ? "bg-wm-yellowSoft text-amber-900"
                                : "bg-wm-greenSoft text-wm-green"
                            }`}
                          >
                            {p.stock}
                          </span>
                        </div>

                        {!hidePrices && (
                          <p className="text-sm font-extrabold text-wm-green leading-tight">
                            {formatMoney(displayPrice(p.price), settings.currency)}
                          </p>
                        )}
                        <p className="text-xs font-bold text-wm-ink mt-1 line-clamp-2 min-h-[32px]">
                          {p.name}
                        </p>
                        <p className="text-[10px] text-wm-muted truncate mt-0.5">
                          {p.spec || p.category} · {p.unit}
                        </p>
                      </div>

                      <div className="mt-2.5">
                        {qty === 0 ? (
                          <button
                            type="button"
                            onClick={() => setQty(p, 10)}
                            className="w-full h-8 rounded-full bg-wm-blue text-white text-xs font-bold flex items-center justify-center gap-1 active:bg-wm-blueDark"
                          >
                            <Plus size={13} />
                            Add
                          </button>
                        ) : (
                          <div className="h-8 rounded-full bg-wm-blue text-white flex items-center justify-between px-1.5">
                            <button
                              type="button"
                              onClick={() => setQty(p, qty - 10)}
                              aria-label="Decrease quantity"
                              className="w-6 h-6 rounded-full hover:bg-white/15 flex items-center justify-center"
                            >
                              <Minus size={13} />
                            </button>
                            <span className="text-xs font-extrabold">{qty}</span>
                            <button
                              type="button"
                              onClick={() => setQty(p, qty + 10)}
                              aria-label="Increase quantity"
                              className="w-6 h-6 rounded-full hover:bg-white/15 flex items-center justify-center"
                            >
                              <Plus size={13} />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredProducts.map((p) => {
                  const qty = getQty(p.id);
                  const isLow = p.stock <= p.min_stock;
                  return (
                    <div
                      key={p.id}
                      className="bg-white rounded-2xl border border-gray-200 shadow-card p-3.5"
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center flex-wrap gap-1.5 mb-1">
                            <span className="text-[11px] font-mono text-gray-400">
                              {p.sku}
                            </span>
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-wm-blueSoft text-wm-blue font-semibold">
                              {p.godown || "Godown-A"} · {p.bin || "A-01"}
                            </span>
                            {isLow && (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-wm-yellowSoft text-amber-900 font-semibold">
                                Low ({p.stock})
                              </span>
                            )}
                          </div>

                          <p className="text-sm font-bold text-wm-ink leading-snug">
                            {p.name}
                          </p>
                          <p className="text-xs text-wm-muted mt-0.5">
                            {p.spec || p.category} · Unit: <strong>{p.unit}</strong> · Stock:{" "}
                            <strong>{p.stock.toLocaleString()}</strong>
                          </p>

                          {!hidePrices && (
                            <div className="flex items-baseline gap-1.5 mt-1.5">
                              <span className="text-base font-extrabold text-wm-green">
                                {formatMoney(
                                  displayPrice(p.price),
                                  settings.currency
                                )}
                              </span>
                              <span className="text-[10px] font-semibold text-gray-400 uppercase">
                                {showInclVat ? "INCL VAT" : "EXCL VAT"}
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="shrink-0 self-center">
                          {qty === 0 ? (
                            <button
                              type="button"
                              onClick={() => setQty(p, 10)}
                              className="h-9 px-4 rounded-full bg-wm-blue text-white text-xs font-bold flex items-center gap-1 active:bg-wm-blueDark"
                            >
                              <Plus size={14} />
                              Add
                            </button>
                          ) : (
                            <div className="h-9 rounded-full bg-wm-blue text-white flex items-center gap-2 px-2">
                              <button
                                type="button"
                                onClick={() => setQty(p, qty - 10)}
                                aria-label={`Decrease ${p.name}`}
                                className="w-6 h-6 rounded-full active:bg-white/20 flex items-center justify-center"
                              >
                                <Minus size={14} />
                              </button>
                              <span className="text-xs font-extrabold min-w-[24px] text-center">
                                {qty}
                              </span>
                              <button
                                type="button"
                                onClick={() => setQty(p, qty + 10)}
                                aria-label={`Increase ${p.name}`}
                                className="w-6 h-6 rounded-full active:bg-white/20 flex items-center justify-center"
                              >
                                <Plus size={14} />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {products.length < totalProducts && (
              <button
                type="button"
                disabled={loadingMoreProducts}
                onClick={loadMoreProducts}
                className="w-full h-11 rounded-full bg-white border border-wm-ink text-wm-ink text-xs font-bold active:bg-gray-100 disabled:opacity-50"
              >
                {loadingMoreProducts
                  ? "Loading..."
                  : `Load more (${products.length.toLocaleString()} of ${totalProducts.toLocaleString()})`}
              </button>
            )}
          </>
        ) : tab === "warehouse" ? (
          /* ================= WAREHOUSE REQUISITIONS TAB ================= */
          <>
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-wm-ink">
                  Warehouse Orders ({requisitions.length})
                </h2>
                <p className="text-xs text-wm-muted">
                  {openRequisitionsCount} active internal stock transfer
                  {openRequisitionsCount === 1 ? "" : "s"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDraftMode("warehouse");
                  setTab("catalog");
                }}
                className="h-9 px-3.5 rounded-full bg-wm-blue text-white text-xs font-bold flex items-center gap-1"
              >
                <Plus size={14} />
                New Order
              </button>
            </div>

            <div className="space-y-3">
              {requisitions.map((r) => (
                <div
                  key={r.id}
                  className="bg-white rounded-2xl border border-gray-200 shadow-card p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-extrabold text-wm-ink">
                          {r.req_number}
                        </span>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                            r.priority === "Urgent"
                              ? "bg-wm-redSoft text-wm-red"
                              : "bg-gray-100 text-gray-600"
                          }`}
                        >
                          {r.priority}
                        </span>
                      </div>
                      <p className="text-xs text-wm-muted mt-0.5">
                        {r.source_warehouse} → <strong>{r.destination}</strong>
                      </p>
                      <p className="text-[11px] text-gray-400">
                        By {r.requested_by} · {formatShortDate(r.created_at)}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-extrabold text-wm-blue">
                        {r.total_units.toLocaleString()} pcs
                      </p>
                      {!hidePrices && (
                        <p className="text-[11px] font-semibold text-wm-green">
                          {formatMoney(r.estimated_value, settings.currency)}
                        </p>
                      )}
                    </div>
                  </div>

                  <RequisitionStepper status={r.status} />

                  <div className="pt-2 border-t border-gray-100 flex items-center justify-between text-xs">
                    <span className="text-wm-muted">
                      {r.items.length} SKU{r.items.length === 1 ? "" : "s"}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedReq(r)}
                      className="px-3.5 py-1.5 rounded-full border border-wm-ink text-wm-ink font-bold active:bg-gray-100"
                    >
                      Manage
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        ) : (
          /* ================= PROFORMA INVOICES TAB ================= */
          <>
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-wm-ink">
                  Proforma Invoices ({totalProformas.toLocaleString()})
                </h2>
                <p className="text-xs text-wm-muted">
                  Print, share, or convert to warehouse dispatch
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDraftMode("proforma");
                  setTab("catalog");
                }}
                className="h-9 px-3.5 rounded-full bg-wm-blue text-white text-xs font-bold flex items-center gap-1"
              >
                <Plus size={14} />
                New Proforma
              </button>
            </div>

            <div className="space-y-3">
              {proformas.map((pf) => (
                <div
                  key={pf.id}
                  className="bg-white rounded-2xl border border-gray-200 shadow-card p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-extrabold text-wm-ink">
                          {pf.proforma_number}
                        </span>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full font-bold capitalize ${
                            pf.status === "converted"
                              ? "bg-wm-greenSoft text-wm-green"
                              : "bg-wm-blueSoft text-wm-blue"
                          }`}
                        >
                          {pf.status}
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-wm-ink mt-1 truncate">
                        {pf.customer_name}
                      </p>
                      <p className="text-[11px] text-wm-muted">
                        Valid until {pf.valid_until} · {pf.items.length} item
                        {pf.items.length === 1 ? "" : "s"}
                      </p>
                    </div>
                    <span className="text-sm font-extrabold text-wm-green shrink-0">
                      {formatMoney(pf.total, settings.currency)}
                    </span>
                  </div>

                  <div className="pt-2 border-t border-gray-100 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => copyProformaSummary(pf)}
                      className="px-3 py-1.5 rounded-full bg-gray-100 text-wm-ink text-xs font-semibold flex items-center gap-1 active:bg-gray-200"
                    >
                      <Copy size={12} />
                      Copy Quote
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedProforma(pf)}
                      className="px-3.5 py-1.5 rounded-full border border-wm-ink text-wm-ink text-xs font-bold flex items-center gap-1 active:bg-gray-100"
                    >
                      <FileText size={12} />
                      View / Print
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {proformas.length < totalProformas && (
              <button
                type="button"
                disabled={loadingMoreProformas}
                onClick={loadMoreProformas}
                className="w-full h-11 rounded-full bg-white border border-wm-ink text-wm-ink text-xs font-bold active:bg-gray-100 disabled:opacity-50"
              >
                {loadingMoreProformas
                  ? "Loading..."
                  : `Load more (${proformas.length.toLocaleString()} of ${totalProformas.toLocaleString()})`}
              </button>
            )}
          </>
        )}
      </main>

      {/* FLOATING TOAST */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-full shadow-lg text-xs font-bold flex items-center gap-2 print:hidden ${
            toast.type === "ok"
              ? "bg-wm-ink text-white"
              : "bg-wm-red text-white"
          }`}
        >
          {toast.type === "ok" ? <Check size={14} /> : <AlertTriangle size={14} />}
          {toast.text}
        </div>
      )}

      {/* WALMART iOS 5-TAB STICKY BOTTOM NAVIGATION */}
      <nav
        aria-label="Operations navigation"
        className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] z-40 bg-white border-t border-gray-200 shadow-nav px-2 pt-1.5 pb-2.5 print:hidden"
      >
        <div className="grid grid-cols-5 items-center">
          <button
            type="button"
            onClick={() => setTab("catalog")}
            className={`flex flex-col items-center gap-0.5 py-1 ${
              tab === "catalog" ? "text-wm-blue" : "text-gray-500"
            }`}
          >
            <Package size={21} strokeWidth={tab === "catalog" ? 2.4 : 1.8} />
            <span className="text-[10px] font-semibold">Catalog</span>
          </button>

          <button
            type="button"
            onClick={() => setTab("warehouse")}
            className={`flex flex-col items-center gap-0.5 py-1 ${
              tab === "warehouse" ? "text-wm-blue" : "text-gray-500"
            }`}
          >
            <Truck size={21} strokeWidth={tab === "warehouse" ? 2.4 : 1.8} />
            <span className="text-[10px] font-semibold">Warehouse</span>
          </button>

          {/* Center Yellow Spark Action: Open Draft (Warehouse Order / Proforma) */}
          <button
            type="button"
            onClick={() => {
              setFormError("");
              setDraftOpen(true);
            }}
            aria-label="Open draft builder"
            className="flex flex-col items-center gap-0.5 py-0.5 relative"
          >
            <span className="relative w-10 h-10 -mt-3 rounded-full bg-wm-yellow border-2 border-white shadow-md flex items-center justify-center text-wm-ink active:scale-95 transition-transform">
              <ClipboardList size={20} strokeWidth={2.3} />
              {draftLineCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-wm-blue text-white text-[10px] font-extrabold flex items-center justify-center">
                  {draftLineCount}
                </span>
              )}
            </span>
            <span className="text-[10px] font-bold text-wm-ink">
              {draftMode === "warehouse" ? "Order" : "Proforma"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setTab("proformas")}
            className={`flex flex-col items-center gap-0.5 py-1 ${
              tab === "proformas" ? "text-wm-blue" : "text-gray-500"
            }`}
          >
            <FileText size={21} strokeWidth={tab === "proformas" ? 2.4 : 1.8} />
            <span className="text-[10px] font-semibold">Proformas</span>
          </button>

          <Link
            href="/admin"
            className="flex flex-col items-center gap-0.5 py-1 text-gray-500 active:text-wm-blue"
          >
            <Shield size={21} strokeWidth={1.8} />
            <span className="text-[10px] font-semibold">Admin</span>
          </Link>
        </div>
      </nav>

      {/* ================= BOTTOM SHEETS ================= */}

      {/* Filter & Sort Sheet */}
      <BottomSheet
        open={filterSheetOpen}
        title="Filter & Sort Hardware"
        onClose={() => setFilterSheetOpen(false)}
      >
        <div className="space-y-4">
          <div>
            <p className="text-xs font-bold text-wm-ink mb-2">Godown / Warehouse</p>
            <div className="flex flex-wrap gap-2">
              {["All", ...godowns].map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGodownFilter(g)}
                  className={`h-9 px-3.5 rounded-full text-xs font-semibold border ${
                    godownFilter === g
                      ? "bg-wm-blue text-white border-wm-blue"
                      : "bg-white text-wm-ink border-gray-200"
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs font-bold text-wm-ink mb-2">Sort by</p>
            <div className="space-y-1.5">
              {(
                [
                  ["popular", "Most Quoted (Default)"],
                  ["name_asc", "Name (A → Z)"],
                  ["price_asc", "Price (Low → High)"],
                  ["price_desc", "Price (High → Low)"],
                  ["stock_asc", "Stock (Lowest first)"],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setSortBy(val)}
                  className={`w-full h-11 px-4 rounded-xl text-left text-xs font-semibold flex items-center justify-between border ${
                    sortBy === val
                      ? "bg-wm-blueSoft border-wm-blue text-wm-blue"
                      : "bg-white border-gray-200 text-wm-ink"
                  }`}
                >
                  {label}
                  {sortBy === val && <Check size={15} />}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setFilterSheetOpen(false)}
            className="w-full h-11 rounded-full bg-wm-blue text-white font-bold text-sm"
          >
            Apply
          </button>
        </div>
      </BottomSheet>

      {/* Draft Builder Sheet: Order from Warehouse OR Proforma Invoice */}
      <BottomSheet
        open={draftOpen}
        title="Internal Operations Draft"
        subtitle={`${draftLineCount} SKU${draftLineCount === 1 ? "" : "s"} · ${draftTotalUnits.toLocaleString()} total units`}
        onClose={() => setDraftOpen(false)}
      >
        <div className="space-y-4">
          {/* Segmented Mode Switcher */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-full bg-gray-100">
            <button
              type="button"
              onClick={() => {
                setFormError("");
                setDraftMode("warehouse");
              }}
              className={`h-10 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                draftMode === "warehouse"
                  ? "bg-wm-blue text-white shadow-sm"
                  : "text-wm-muted"
              }`}
            >
              <Warehouse size={14} />
              Warehouse Order
            </button>
            <button
              type="button"
              onClick={() => {
                setFormError("");
                setDraftMode("proforma");
              }}
              className={`h-10 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                draftMode === "proforma"
                  ? "bg-wm-blue text-white shadow-sm"
                  : "text-wm-muted"
              }`}
            >
              <FileText size={14} />
              Proforma Invoice
            </button>
          </div>

          {formError && (
            <div className="px-3 py-2 rounded-xl bg-wm-redSoft text-wm-red text-xs font-semibold">
              {formError}
            </div>
          )}

          {/* Selected Line Items */}
          {draftItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-gray-300 p-6 text-center">
              <p className="text-xs font-semibold text-wm-ink">
                No items in your draft yet
              </p>
              <p className="text-[11px] text-wm-muted mt-1">
                Tap <strong>+ Add</strong> on any hardware item in the catalog.
              </p>
            </div>
          ) : (
            <div className="rounded-2xl border border-gray-200 divide-y divide-gray-100">
              {draftItems.map((item) => {
                const prod = products.find((p) => p.id === item.product_id);
                return (
                  <div
                    key={item.product_id}
                    className="p-3 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-wm-ink truncate">
                        {item.name}
                      </p>
                      <p className="text-[11px] text-wm-muted">
                        {item.sku} · {formatMoney(item.price, settings.currency)} /{" "}
                        {item.unit || "PC"}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <input
                        type="number"
                        min={1}
                        value={item.quantity}
                        onChange={(e) => {
                          if (!prod) return;
                          setQty(prod, parseInt(e.target.value, 10) || 0);
                        }}
                        aria-label={`Quantity for ${item.name}`}
                        className="w-16 h-8 px-2 rounded-lg border border-gray-300 text-xs font-bold text-center"
                      />
                      <button
                        type="button"
                        onClick={() => prod && setQty(prod, 0)}
                        aria-label={`Remove ${item.name}`}
                        className="w-8 h-8 rounded-full bg-wm-redSoft text-wm-red flex items-center justify-center"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {draftMode === "warehouse" ? (
            /* WAREHOUSE REQUISITION FORM */
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-wm-ink mb-1">
                  Source Warehouse / Godown
                </label>
                <select
                  value={sourceWarehouse}
                  onChange={(e) => setSourceWarehouse(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-gray-300 text-sm bg-white"
                >
                  {WAREHOUSES.map((w) => (
                    <option key={w} value={w}>
                      {w}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-wm-ink mb-1">
                  Destination Counter / Bay
                </label>
                <select
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-gray-300 text-sm bg-white"
                >
                  {DESTINATIONS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-wm-ink mb-1">
                  Priority
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(["Standard", "Urgent"] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPriority(p)}
                      className={`h-10 rounded-full text-xs font-bold border ${
                        priority === p
                          ? p === "Urgent"
                            ? "bg-wm-red text-white border-wm-red"
                            : "bg-wm-blue text-white border-wm-blue"
                          : "bg-white text-wm-ink border-gray-300"
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-wm-ink mb-1">
                  Internal Notes (optional)
                </label>
                <input
                  value={reqNotes}
                  onChange={(e) => setReqNotes(e.target.value)}
                  placeholder="e.g. Needed before 3pm site truck"
                  className="w-full h-11 px-3.5 rounded-xl border border-gray-300 text-sm"
                />
              </div>

              <button
                type="button"
                disabled={saving || draftItems.length === 0}
                onClick={submitRequisition}
                className="w-full h-12 rounded-full bg-wm-blue text-white font-bold text-sm active:bg-wm-blueDark disabled:opacity-40"
              >
                {saving ? "Submitting..." : "Submit Warehouse Order"}
              </button>
            </div>
          ) : (
            /* PROFORMA INVOICE FORM */
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-wm-ink mb-1">
                  Customer / Company Name*
                </label>
                <input
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Type to search 680+ customers..."
                  className="w-full h-11 px-3.5 rounded-xl border border-gray-300 text-sm"
                />
                {customerSuggestions.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {customerSuggestions.slice(0, 5).map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setCustomerName(c.name);
                          if (c.tin) setCustomerTin(c.tin);
                          if (c.contact) setCustomerContact(c.contact);
                        }}
                        className="text-[10px] px-2.5 py-1 rounded-full bg-wm-blueSoft text-wm-blue font-semibold active:bg-wm-blue active:text-white truncate max-w-full"
                      >
                        {c.name} ({c.proforma_count})
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-wm-ink mb-1">
                    TIN / VRN
                  </label>
                  <input
                    value={customerTin}
                    onChange={(e) => setCustomerTin(e.target.value)}
                    placeholder="104-882-910"
                    className="w-full h-11 px-3.5 rounded-xl border border-gray-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-wm-ink mb-1">
                    Phone / Contact
                  </label>
                  <input
                    value={customerContact}
                    onChange={(e) => setCustomerContact(e.target.value)}
                    placeholder="+255 7..."
                    className="w-full h-11 px-3.5 rounded-xl border border-gray-300 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-wm-ink mb-1">
                    Payment Terms
                  </label>
                  <select
                    value={paymentTerms}
                    onChange={(e) => setPaymentTerms(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl border border-gray-300 text-xs bg-white"
                  >
                    {PAYMENT_TERMS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-wm-ink mb-1">
                    Valid For
                  </label>
                  <select
                    value={validDays}
                    onChange={(e) => setValidDays(Number(e.target.value))}
                    className="w-full h-11 px-3 rounded-xl border border-gray-300 text-xs bg-white"
                  >
                    <option value={7}>7 Days</option>
                    <option value={14}>14 Days</option>
                    <option value={30}>30 Days</option>
                  </select>
                </div>
              </div>

              <label className="flex items-center justify-between p-3 rounded-xl bg-gray-50 border border-gray-200 text-xs font-semibold text-wm-ink">
                <span>Include VAT ({settings.vat_rate}%)</span>
                <input
                  type="checkbox"
                  checked={includeVat}
                  onChange={(e) => setIncludeVat(e.target.checked)}
                  className="w-4 h-4 accent-wm-blue"
                />
              </label>

              <div>
                <label className="block text-xs font-bold text-wm-ink mb-1">
                  Quote Notes (optional)
                </label>
                <input
                  value={proformaNotes}
                  onChange={(e) => setProformaNotes(e.target.value)}
                  placeholder="Delivery timeline or special terms"
                  className="w-full h-11 px-3.5 rounded-xl border border-gray-300 text-sm"
                />
              </div>

              {/* Totals Preview */}
              <div className="rounded-2xl bg-gray-50 p-3.5 space-y-1 text-xs">
                <div className="flex justify-between text-wm-muted">
                  <span>Subtotal</span>
                  <span>{formatMoney(draftSubtotal, settings.currency)}</span>
                </div>
                <div className="flex justify-between text-wm-muted">
                  <span>VAT ({includeVat ? `${settings.vat_rate}%` : "0%"})</span>
                  <span>{formatMoney(draftVat, settings.currency)}</span>
                </div>
                <div className="flex justify-between text-sm font-extrabold text-wm-ink pt-1.5 border-t border-gray-200">
                  <span>Grand Total</span>
                  <span className="text-wm-green">
                    {formatMoney(draftGrandTotal, settings.currency)}
                  </span>
                </div>
              </div>

              <button
                type="button"
                disabled={saving || draftItems.length === 0}
                onClick={submitProforma}
                className="w-full h-12 rounded-full bg-wm-blue text-white font-bold text-sm active:bg-wm-blueDark disabled:opacity-40"
              >
                {saving ? "Generating..." : "Generate Proforma Invoice"}
              </button>
            </div>
          )}
        </div>
      </BottomSheet>

      {/* Warehouse Requisition Detail Sheet */}
      <BottomSheet
        open={Boolean(selectedReq)}
        title={selectedReq ? selectedReq.req_number : "Warehouse Order"}
        subtitle={
          selectedReq
            ? `${selectedReq.source_warehouse} → ${selectedReq.destination}`
            : undefined
        }
        onClose={() => setSelectedReq(null)}
      >
        {selectedReq && (
          <div className="space-y-4">
            <RequisitionStepper status={selectedReq.status} />

            <div className="grid grid-cols-2 gap-2">
              {(["requested", "picking", "dispatched", "received"] as const).map(
                (st) => (
                  <button
                    key={st}
                    type="button"
                    disabled={saving || selectedReq.status === st}
                    onClick={() => advanceRequisition(selectedReq, st)}
                    className={`h-10 rounded-full text-xs font-bold capitalize border ${
                      selectedReq.status === st
                        ? "bg-wm-blue text-white border-wm-blue"
                        : "bg-white text-wm-ink border-wm-ink active:bg-gray-100"
                    }`}
                  >
                    Mark {st}
                  </button>
                )
              )}
            </div>

            {selectedReq.notes && (
              <div className="p-3 rounded-xl bg-wm-yellowSoft text-xs text-amber-950">
                <strong>Note:</strong> {selectedReq.notes}
              </div>
            )}

            <div className="rounded-2xl border border-gray-200 divide-y divide-gray-100">
              {selectedReq.items.map((item, idx) => (
                <div
                  key={`${item.product_id}-${idx}`}
                  className="p-3 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-wm-ink truncate">
                      {item.name}
                    </p>
                    <p className="text-[11px] text-wm-muted">{item.sku}</p>
                  </div>
                  <span className="text-xs font-extrabold text-wm-blue shrink-0">
                    {item.quantity.toLocaleString()} {item.unit || "PC"}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </BottomSheet>

      {/* Proforma Invoice Document Sheet (Printable!) */}
      <BottomSheet
        open={Boolean(selectedProforma)}
        title={
          selectedProforma
            ? `Proforma ${selectedProforma.proforma_number}`
            : "Proforma Invoice"
        }
        subtitle={selectedProforma?.customer_name}
        onClose={() => setSelectedProforma(null)}
      >
        {selectedProforma && (
          <div className="space-y-4">
            {/* Printable Document Box */}
            <div className="rounded-2xl border border-gray-200 bg-white p-4 space-y-3 text-xs">
              <div className="flex items-start justify-between border-b border-gray-200 pb-3">
                <div>
                  <p className="text-sm font-extrabold text-wm-blue">
                    {settings.store_name}
                  </p>
                  <p className="text-[11px] text-wm-muted">
                    {settings.branch_name}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] font-extrabold uppercase text-wm-ink">
                    Proforma Invoice
                  </p>
                  <p className="text-xs font-mono font-bold text-wm-blue">
                    {selectedProforma.proforma_number}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div>
                  <p className="text-gray-400 uppercase font-semibold">Bill To</p>
                  <p className="font-bold text-wm-ink">
                    {selectedProforma.customer_name}
                  </p>
                  {selectedProforma.customer_tin && (
                    <p className="text-wm-muted">
                      TIN: {selectedProforma.customer_tin}
                    </p>
                  )}
                  {selectedProforma.customer_contact && (
                    <p className="text-wm-muted">
                      {selectedProforma.customer_contact}
                    </p>
                  )}
                </div>
                <div className="text-right">
                  <p className="text-gray-400 uppercase font-semibold">Details</p>
                  <p className="text-wm-ink">
                    Date: {selectedProforma.created_at.slice(0, 10)}
                  </p>
                  <p className="text-wm-ink">
                    Valid Until: <strong>{selectedProforma.valid_until}</strong>
                  </p>
                  <p className="text-wm-muted">
                    By: {selectedProforma.prepared_by}
                  </p>
                </div>
              </div>

              <div className="border-t border-gray-200 pt-2 divide-y divide-gray-100">
                {selectedProforma.items.map((item, idx) => (
                  <div
                    key={`${item.product_id}-${idx}`}
                    className="py-2 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-wm-ink truncate">
                        {item.name}
                      </p>
                      <p className="text-[11px] text-wm-muted">
                        {item.quantity.toLocaleString()} {item.unit || "PC"} ×{" "}
                        {formatMoney(item.price, settings.currency)}
                      </p>
                    </div>
                    <span className="font-extrabold text-wm-ink shrink-0">
                      {formatMoney(item.price * item.quantity, settings.currency)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="border-t border-gray-200 pt-2.5 space-y-1">
                <div className="flex justify-between text-wm-muted">
                  <span>Subtotal</span>
                  <span>
                    {formatMoney(selectedProforma.subtotal, settings.currency)}
                  </span>
                </div>
                <div className="flex justify-between text-wm-muted">
                  <span>
                    VAT (
                    {selectedProforma.include_vat
                      ? `${selectedProforma.vat_rate}%`
                      : "Excluded"}
                    )
                  </span>
                  <span>
                    {formatMoney(selectedProforma.vat_amount, settings.currency)}
                  </span>
                </div>
                <div className="flex justify-between text-sm font-extrabold text-wm-ink pt-1.5 border-t border-gray-200">
                  <span>Grand Total</span>
                  <span className="text-wm-green">
                    {formatMoney(selectedProforma.total, settings.currency)}
                  </span>
                </div>
              </div>

              <div className="pt-2 border-t border-gray-100 text-[11px] text-wm-muted">
                <p>
                  <strong>Terms:</strong> {selectedProforma.payment_terms}
                </p>
                {selectedProforma.notes && (
                  <p className="mt-0.5">{selectedProforma.notes}</p>
                )}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="h-11 rounded-full border border-wm-ink text-wm-ink text-xs font-bold flex items-center justify-center gap-1.5 active:bg-gray-100"
              >
                <Printer size={14} />
                Print / PDF
              </button>
              <button
                type="button"
                onClick={() => copyProformaSummary(selectedProforma)}
                className="h-11 rounded-full border border-wm-ink text-wm-ink text-xs font-bold flex items-center justify-center gap-1.5 active:bg-gray-100"
              >
                <Copy size={14} />
                Copy Quote
              </button>
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={() => convertProformaToWarehouse(selectedProforma)}
              className="w-full h-12 rounded-full bg-wm-blue text-white font-bold text-sm flex items-center justify-center gap-2 active:bg-wm-blueDark disabled:opacity-50"
            >
              <Warehouse size={16} />
              Convert to Warehouse Order
            </button>
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
