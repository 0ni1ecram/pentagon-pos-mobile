"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  FileText,
  Home,
  LogOut,
  Package,
  Pencil,
  Plus,
  Receipt,
  Search,
  Settings,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Store,
  Trash2,
  UserCircle,
  Warehouse,
  X,
} from "lucide-react";
import { BottomSheet } from "@/components/BottomSheet";
import { OrderStepper } from "@/components/OrderStepper";
import { SparkMark } from "@/components/SparkMark";
import { formatMoney, formatShortDate, generateSku } from "@/lib/format";
import {
  apiDeleteUser,
  apiLoadDashboard,
  apiLogout,
  apiMe,
  apiQueryProducts,
  apiSaveProduct,
  apiSaveSettings,
  apiSaveUser,
  apiToggleProduct,
  apiToggleUser,
  apiUpdateOrderStatus,
} from "@/lib/clientApi";
import type {
  Order,
  OrderStatus,
  Product,
  PublicStaffUser,
  Role,
  StoreSettings,
} from "@/lib/types";

type Tab = "overview" | "products" | "orders" | "staff";
type ProductSort = "name_asc" | "price_asc" | "price_desc" | "stock_asc";

interface ProductDraft {
  id?: string;
  name: string;
  sku: string;
  category: string;
  price: string;
  cost_price: string;
  stock: string;
  min_stock: string;
  unit: string;
  active: boolean;
}

interface UserDraft {
  id?: string;
  name: string;
  role: Role;
  pin_code: string;
  active: boolean;
}

const EMPTY_PRODUCT: ProductDraft = {
  name: "",
  sku: "",
  category: "",
  price: "",
  cost_price: "",
  stock: "100",
  min_stock: "30",
  unit: "pcs",
  active: true,
};

const EMPTY_USER: UserDraft = {
  name: "",
  role: "SalesPerson",
  pin_code: "",
  active: true,
};

export default function AdminPage() {
  const router = useRouter();
  const [me, setMe] = useState<PublicStaffUser | null>(null);
  const [tab, setTab] = useState<Tab>("overview");
  const [loading, setLoading] = useState(true);

  const [products, setProducts] = useState<Product[]>([]);
  const [totalProducts, setTotalProducts] = useState(0);
  const [allCategories, setAllCategories] = useState<string[]>([]);
  const [users, setUsers] = useState<PublicStaffUser[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [settings, setSettings] = useState<StoreSettings>({
    store_name: "Pentagon POS",
    branch_name: "Main Hardware Branch",
    currency: "Tsh",
    vat_rate: 18,
    include_vat_default: true,
    low_stock_threshold: 50,
  });

  // Search & filters
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [productStatusFilter, setProductStatusFilter] = useState<
    "all" | "active" | "disabled" | "low_stock"
  >("all");
  const [productSort, setProductSort] = useState<ProductSort>("name_asc");
  const [orderFilter, setOrderFilter] = useState<"all" | OrderStatus>("all");

  // Sheets & modals
  const [quickSheetOpen, setQuickSheetOpen] = useState(false);
  const [sortSheetOpen, setSortSheetOpen] = useState(false);
  const [productDraft, setProductDraft] = useState<ProductDraft | null>(null);
  const [userDraft, setUserDraft] = useState<UserDraft | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsDraft, setSettingsDraft] = useState<StoreSettings | null>(null);
  const [confirmDeleteUser, setConfirmDeleteUser] =
    useState<PublicStaffUser | null>(null);

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [toast, setToast] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const showToast = useCallback((type: "ok" | "err", text: string) => {
    setToast({ type, text });
    setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3000);
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const user = await apiMe();
      if (!user || user.role !== "Admin") {
        router.replace("/");
        return;
      }
      setMe(user);

      const data = await apiLoadDashboard();
      setProducts(data.products);
      setTotalProducts(data.totalProducts);
      setAllCategories(data.categories);
      setUsers(data.users);
      setOrders(data.orders);
      setSettings(data.settings);
    } catch {
      showToast("err", "Failed to load data");
    } finally {
      setLoading(false);
    }
  }, [router, showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Live SQLite search/filter for Products tab
  useEffect(() => {
    if (loading || tab !== "products") return;
    const t = setTimeout(async () => {
      const res = await apiQueryProducts({
        q: query,
        category: categoryFilter,
        status: productStatusFilter,
        sort: productSort,
        page: 1,
        limit: 100,
      });
      setProducts(res.items);
      setTotalProducts(res.total);
      if (res.categories.length) setAllCategories(res.categories);
    }, 180);
    return () => clearTimeout(t);
  }, [query, categoryFilter, productStatusFilter, productSort, tab, loading]);

  const logout = async () => {
    await apiLogout();
    router.replace("/");
  };

  // Derived metrics
  const categories = allCategories;

  const lowStockProducts = useMemo(
    () => products.filter((p) => p.active && p.stock <= p.min_stock),
    [products]
  );

  const pendingOrders = useMemo(
    () => orders.filter((o) => o.status === "pending" || o.status === "preparing"),
    [orders]
  );

  const totalRevenue = useMemo(
    () =>
      orders
        .filter((o) => o.status === "paid" || o.status === "completed")
        .reduce((sum, o) => sum + o.total, 0),
    [orders]
  );

  const totalVat = useMemo(
    () =>
      orders
        .filter((o) => o.status === "paid" || o.status === "completed")
        .reduce((sum, o) => sum + o.vat_amount, 0),
    [orders]
  );

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = products.filter((p) => {
      if (categoryFilter !== "All" && p.category !== categoryFilter) return false;
      if (productStatusFilter === "active" && !p.active) return false;
      if (productStatusFilter === "disabled" && p.active) return false;
      if (productStatusFilter === "low_stock" && !(p.active && p.stock <= p.min_stock)) {
        return false;
      }
      if (
        q &&
        !p.name.toLowerCase().includes(q) &&
        !p.sku.toLowerCase().includes(q) &&
        !p.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    list = [...list].sort((a, b) => {
      if (productSort === "price_asc") return a.price - b.price;
      if (productSort === "price_desc") return b.price - a.price;
      if (productSort === "stock_asc") return a.stock - b.stock;
      return a.name.localeCompare(b.name);
    });
    return list;
  }, [products, query, categoryFilter, productStatusFilter, productSort]);

  const filteredOrders = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders.filter((o) => {
      if (orderFilter !== "all" && o.status !== orderFilter) return false;
      if (
        q &&
        !o.order_number.toLowerCase().includes(q) &&
        !o.sales_person_name.toLowerCase().includes(q) &&
        !o.items.some(
          (i) =>
            i.name.toLowerCase().includes(q) || i.sku.toLowerCase().includes(q)
        )
      ) {
        return false;
      }
      return true;
    });
  }, [orders, orderFilter, query]);

  const filteredUsers = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.name.toLowerCase().includes(q) || u.role.toLowerCase().includes(q)
    );
  }, [users, query]);

  // Product actions
  const openEditProduct = (p: Product) => {
    setFormError("");
    setProductDraft({
      id: p.id,
      name: p.name,
      sku: p.sku,
      category: p.category,
      price: String(p.price),
      cost_price: String(p.cost_price ?? 0),
      stock: String(p.stock ?? 0),
      min_stock: String(p.min_stock ?? 20),
      unit: p.unit || "pcs",
      active: p.active,
    });
  };

  const saveProduct = async () => {
    if (!productDraft) return;
    setFormError("");
    const price = parseFloat(productDraft.price);
    const cost = parseFloat(productDraft.cost_price || "0");
    const stock = parseInt(productDraft.stock || "0", 10);
    const minStock = parseInt(productDraft.min_stock || "20", 10);

    if (!productDraft.name.trim()) return setFormError("Product name is required.");
    if (!productDraft.sku.trim()) return setFormError("SKU is required.");
    if (!productDraft.category.trim()) return setFormError("Category is required.");
    if (!Number.isFinite(price) || price <= 0) {
      return setFormError("Price must be greater than 0.");
    }

    setSaving(true);
    try {
      const res = await apiSaveProduct(productDraft.id, {
        name: productDraft.name.trim(),
        sku: productDraft.sku.trim().toUpperCase(),
        category: productDraft.category.trim(),
        price,
        cost_price: Number.isFinite(cost) ? cost : 0,
        stock: Number.isFinite(stock) ? stock : 0,
        min_stock: Number.isFinite(minStock) ? minStock : 20,
        unit: productDraft.unit.trim() || "pcs",
        active: productDraft.active,
      });
      if (!res.ok) {
        setFormError(res.error || "Could not save product");
        return;
      }
      setProductDraft(null);
      showToast("ok", productDraft.id ? "Product updated" : "Product added");
      loadAll();
    } catch {
      setFormError("Network error while saving product");
    } finally {
      setSaving(false);
    }
  };

  const toggleProductActive = async (p: Product) => {
    try {
      const res = await apiToggleProduct(p.id, !p.active);
      if (!res.ok) {
        showToast("err", res.error || "Update failed");
        return;
      }
      setProducts((prev) =>
        prev.map((item) =>
          item.id === p.id ? { ...item, active: !p.active } : item
        )
      );
      showToast("ok", !p.active ? "Product enabled" : "Product disabled");
    } catch {
      showToast("err", "Network error");
    }
  };

  // User actions
  const saveUser = async () => {
    if (!userDraft) return;
    setFormError("");
    if (!userDraft.name.trim()) return setFormError("Staff name is required.");
    if (!userDraft.id && !/^\d{4}$/.test(userDraft.pin_code)) {
      return setFormError("PIN must be exactly 4 digits.");
    }
    if (
      userDraft.id &&
      userDraft.pin_code &&
      !/^\d{4}$/.test(userDraft.pin_code)
    ) {
      return setFormError("Reset PIN must be exactly 4 digits.");
    }

    setSaving(true);
    try {
      const res = await apiSaveUser(userDraft.id, {
        name: userDraft.name.trim(),
        role: userDraft.role,
        pin_code: userDraft.pin_code || undefined,
        active: userDraft.active,
      });
      if (!res.ok) {
        setFormError(res.error || "Could not save user");
        return;
      }
      setUserDraft(null);
      showToast("ok", userDraft.id ? "Staff member updated" : "Staff member added");
      loadAll();
    } catch {
      setFormError("Network error while saving user");
    } finally {
      setSaving(false);
    }
  };

  const toggleUserActive = async (u: PublicStaffUser) => {
    try {
      const res = await apiToggleUser(u.id, !u.active);
      if (!res.ok || !res.data) {
        showToast("err", res.error || "Could not update user");
        return;
      }
      const updated = res.data;
      setUsers((prev) => prev.map((x) => (x.id === u.id ? updated : x)));
      showToast("ok", updated.active ? "User enabled" : "User disabled");
    } catch {
      showToast("err", "Network error");
    }
  };

  const deleteUser = async (u: PublicStaffUser) => {
    setSaving(true);
    try {
      const res = await apiDeleteUser(u.id, me?.id);
      if (!res.ok) {
        showToast("err", res.error || "Could not delete user");
        setConfirmDeleteUser(null);
        return;
      }
      setConfirmDeleteUser(null);
      showToast("ok", `${u.name} removed`);
      loadAll();
    } catch {
      showToast("err", "Network error");
    } finally {
      setSaving(false);
    }
  };

  // Order status update
  const updateOrderStatus = async (order: Order, status: OrderStatus) => {
    setSaving(true);
    try {
      const res = await apiUpdateOrderStatus(order.id, status);
      if (!res.ok || !res.data) {
        showToast("err", res.error || "Could not update order");
        return;
      }
      const updated = res.data;
      setOrders((prev) => prev.map((o) => (o.id === order.id ? updated : o)));
      setSelectedOrder(updated);
      showToast("ok", `Order ${order.order_number} marked ${status}`);
    } catch {
      showToast("err", "Network error");
    } finally {
      setSaving(false);
    }
  };

  // Save settings
  const saveSettings = async () => {
    if (!settingsDraft) return;
    setFormError("");
    setSaving(true);
    try {
      const res = await apiSaveSettings(settingsDraft);
      if (!res.ok || !res.data) {
        setFormError(res.error || "Could not save settings");
        return;
      }
      setSettings(res.data);
      setSettingsOpen(false);
      showToast("ok", "Store settings saved");
    } catch {
      setFormError("Network error");
    } finally {
      setSaving(false);
    }
  };

  const exportCsv = () => {
    const header = ["SKU", "Name", "Category", "Price", "Cost", "Stock", "Unit", "Active"];
    const rows = products.map((p) => [
      p.sku,
      `"${p.name.replace(/"/g, '""')}"`,
      p.category,
      p.price.toFixed(2),
      (p.cost_price ?? 0).toFixed(2),
      p.stock,
      p.unit,
      p.active ? "Yes" : "No",
    ]);
    const csv = [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "pentagon-pos-products.csv";
    a.click();
    URL.revokeObjectURL(url);
    showToast("ok", "Catalog CSV exported");
  };

  const draftMargin = useMemo(() => {
    if (!productDraft) return null;
    const p = parseFloat(productDraft.price);
    const c = parseFloat(productDraft.cost_price);
    if (!Number.isFinite(p) || p <= 0 || !Number.isFinite(c) || c < 0) return null;
    return (((p - c) / p) * 100).toFixed(1);
  }, [productDraft]);

  return (
    <div className="max-w-[430px] mx-auto min-h-screen bg-wm-bg sm:border-x sm:border-gray-200 flex flex-col relative pb-24">
      {/* WALMART iOS ROYAL BLUE STICKY HEADER */}
      <header className="sticky top-0 z-40 bg-wm-blue text-white shadow-sm">
        {/* Top Row: Greeting | Brand Spark | Pending Badge & Logout */}
        <div className="flex items-center justify-between px-4 pt-3 pb-2.5">
          <div className="min-w-0">
            <p className="text-sm font-bold leading-tight truncate">
              Hi, {me?.name || "Admin"}
            </p>
            <p className="text-[11px] text-blue-100 leading-tight">
              Admin Console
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
              onClick={() => setTab("orders")}
              aria-label="View pending orders"
              className="flex flex-col items-center justify-center relative px-1"
            >
              <div className="relative">
                <Receipt size={20} />
                <span className="absolute -top-1.5 -right-2.5 min-w-[18px] h-[18px] px-1 rounded-full bg-wm-yellow text-wm-ink text-[10px] font-extrabold flex items-center justify-center">
                  {pendingOrders.length}
                </span>
              </div>
              <span className="text-[10px] font-semibold text-blue-100 mt-0.5 leading-none">
                {pendingOrders.length} open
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
            <span className="h-8 rounded-full bg-white text-wm-blue text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-sm">
              <Shield size={13} />
              Admin Panel
            </span>
            <Link
              href="/hardware"
              className="h-8 rounded-full text-xs font-semibold text-blue-100 flex items-center justify-center gap-1.5 active:bg-white/10"
            >
              <Warehouse size={13} />
              Internal Ops
            </Link>
          </div>
        </div>

        {/* White Pill Search Bar (Walmart Signature) */}
        <div className="px-4 pb-2.5">
          <div className="flex items-center bg-white rounded-full h-11 px-3.5 shadow-sm">
            <Search size={18} className="text-gray-500 shrink-0 mr-2" />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (tab === "overview" && e.target.value.trim()) {
                  setTab("products");
                }
              }}
              placeholder={
                tab === "orders"
                  ? "Search orders, SKU, or staff..."
                  : tab === "staff"
                  ? "Search staff name or role..."
                  : "Search Pentagon products or SKU..."
              }
              aria-label="Search catalog, orders, or staff"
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

        {/* Sub-header Context Strip (Walmart Pickup/Location Bar) */}
        <button
          type="button"
          onClick={() => {
            setFormError("");
            setSettingsDraft({ ...settings });
            setSettingsOpen(true);
          }}
          className="w-full flex items-center justify-between px-4 py-2 bg-wm-blueDark/45 border-t border-white/10 text-xs active:bg-wm-blueDark/70"
        >
          <span className="flex items-center gap-2 font-semibold truncate">
            <span className="w-6 h-6 rounded-full bg-white/15 flex items-center justify-center shrink-0">
              <Store size={13} className="text-wm-yellow" />
            </span>
            <span className="truncate">{settings.branch_name}</span>
          </span>
          <span className="flex items-center gap-1 text-blue-100 shrink-0 ml-2">
            VAT {settings.vat_rate}% · {settings.currency}
            <ChevronDown size={14} />
          </span>
        </button>
      </header>

      {/* MAIN CONTENT */}
      <main className="flex-1 px-4 pt-4 space-y-4">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 gap-3">
            <div className="w-8 h-8 border-2 border-wm-blue border-t-transparent rounded-full animate-spin" />
            <p className="text-xs text-wm-muted">Loading Pentagon POS...</p>
          </div>
        ) : tab === "overview" ? (
          /* ================= OVERVIEW TAB ================= */
          <>
            {/* Internal Operations Quick-Launch Card */}
            <Link
              href="/hardware"
              className="block rounded-2xl bg-gradient-to-r from-wm-blue to-wm-blueDark text-white p-3.5 shadow-card active:scale-[0.99] transition-transform"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-white/15 flex items-center justify-center shrink-0">
                    <Warehouse size={18} className="text-wm-yellow" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold leading-tight">
                      Internal Hardware Operations
                    </p>
                    <p className="text-[11px] text-blue-100 mt-0.5 flex items-center gap-1">
                      <FileText size={11} className="text-wm-yellow shrink-0" />
                      Order from Warehouse · Generate Proforma Invoice
                    </p>
                  </div>
                </div>
                <ChevronRight size={18} className="text-blue-100 shrink-0" />
              </div>
            </Link>

            {/* Yellow Walmart-style Alert Banner */}
            {(lowStockProducts.length > 0 || pendingOrders.length > 0) && (
              <div className="rounded-2xl bg-wm-yellowSoft border border-amber-200 px-3.5 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <AlertTriangle
                    size={18}
                    className="text-amber-700 shrink-0"
                  />
                  <p className="text-xs font-medium text-amber-950 leading-snug">
                    {pendingOrders.length > 0 && (
                      <span>
                        <strong>{pendingOrders.length}</strong> pending order
                        {pendingOrders.length > 1 ? "s" : ""}
                      </span>
                    )}
                    {pendingOrders.length > 0 && lowStockProducts.length > 0 && " · "}
                    {lowStockProducts.length > 0 && (
                      <span>
                        <strong>{lowStockProducts.length}</strong> low-stock SKU
                        {lowStockProducts.length > 1 ? "s" : ""}
                      </span>
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (lowStockProducts.length > 0) {
                      setProductStatusFilter("low_stock");
                      setTab("products");
                    } else {
                      setTab("orders");
                    }
                  }}
                  className="text-xs font-bold text-wm-blue underline shrink-0"
                >
                  Review
                </button>
              </div>
            )}

            {/* Walmart-style KPI Summary Card with Hairline Dividers */}
            <section className="bg-white rounded-2xl border border-gray-200 shadow-card overflow-hidden">
              <div className="bg-gradient-to-r from-wm-blue to-blue-500 px-4 py-3 text-white flex items-center justify-between">
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-blue-100 font-semibold">
                    Paid Sales Revenue
                  </p>
                  <p className="text-2xl font-extrabold mt-0.5">
                    {formatMoney(totalRevenue, settings.currency)}
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-wm-yellow text-wm-ink text-[11px] font-bold">
                  {orders.length} orders
                </span>
              </div>

              <div className="grid grid-cols-3 divide-x divide-gray-200 py-3.5 text-center">
                <div className="px-2">
                  <p className="text-sm font-extrabold text-wm-blue">
                    {formatMoney(totalVat, settings.currency)}
                  </p>
                  <p className="text-[11px] text-wm-muted mt-0.5">
                    VAT ({settings.vat_rate}%)
                  </p>
                </div>
                <div className="px-2">
                  <p className="text-sm font-extrabold text-wm-ink">
                    {totalProducts.toLocaleString()}
                  </p>
                  <p className="text-[11px] text-wm-muted mt-0.5">Active SKUs</p>
                </div>
                <div className="px-2">
                  <p className="text-sm font-extrabold text-wm-green">
                    {users.filter((u) => u.active).length}
                  </p>
                  <p className="text-[11px] text-wm-muted mt-0.5">Active Staff</p>
                </div>
              </div>
            </section>

            {/* Horizontal Product Carousel (Walmart "Good-as-new gear" style) */}
            <section>
              <div className="flex items-center justify-between mb-2">
                <div>
                  <h2 className="text-base font-bold text-wm-ink">
                    Needs restock &amp; top SKUs
                  </h2>
                  <p className="text-xs text-wm-muted">
                    Quick-edit pricing or stock levels
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTab("products")}
                  className="text-xs font-semibold text-wm-ink underline"
                >
                  View all
                </button>
              </div>

              <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4">
                {[...lowStockProducts, ...products.filter((p) => p.stock > p.min_stock)]
                  .slice(0, 6)
                  .map((p) => {
                    const isLow = p.stock <= p.min_stock;
                    return (
                      <div
                        key={p.id}
                        className="w-40 shrink-0 bg-white rounded-2xl border border-gray-200 shadow-card p-3 flex flex-col justify-between"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-1 mb-2">
                            <span
                              className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${
                                isLow
                                  ? "border-amber-400 text-amber-800 bg-wm-yellowSoft"
                                  : "border-wm-blue/30 text-wm-blue bg-wm-blueSoft"
                              }`}
                            >
                              {isLow ? `Low: ${p.stock}` : `${p.stock} ${p.unit}`}
                            </span>
                          </div>
                          <p className="text-base font-extrabold text-wm-green leading-tight">
                            {formatMoney(p.price, settings.currency)}
                          </p>
                          <p className="text-xs font-semibold text-wm-ink mt-1 line-clamp-2 min-h-[32px]">
                            {p.name}
                          </p>
                          <p className="text-[10px] font-mono text-gray-400 mt-0.5 truncate">
                            {p.sku}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => openEditProduct(p)}
                          className="mt-3 w-full h-8 rounded-full border border-wm-ink text-wm-ink text-xs font-bold active:bg-gray-100"
                        >
                          Edit item
                        </button>
                      </div>
                    );
                  })}
              </div>
            </section>

            {/* Recent Orders Preview */}
            <section>
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-base font-bold text-wm-ink">
                  Recent orders
                </h2>
                <button
                  type="button"
                  onClick={() => setTab("orders")}
                  className="text-xs font-semibold text-wm-ink underline"
                >
                  All orders
                </button>
              </div>
              <div className="space-y-2.5">
                {orders.slice(0, 3).map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => setSelectedOrder(o)}
                    className="w-full text-left bg-white rounded-2xl border border-gray-200 shadow-card p-3.5 active:bg-gray-50"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-wm-ink">
                        Order# {o.order_number}
                      </span>
                      <span className="text-sm font-extrabold text-wm-green">
                        {formatMoney(o.total, settings.currency)}
                      </span>
                    </div>
                    <p className="text-xs text-wm-muted mt-0.5">
                      {o.items.length} item{o.items.length === 1 ? "" : "s"} ·{" "}
                      {o.sales_person_name} · {formatShortDate(o.created_at)}
                    </p>
                    <OrderStepper status={o.status} />
                  </button>
                ))}
              </div>
            </section>
          </>
        ) : tab === "products" ? (
          /* ================= PRODUCTS TAB ================= */
          <>
            {/* Sort & Filter Pills (Walmart Style) */}
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 pb-1">
              <button
                type="button"
                onClick={() => setSortSheetOpen(true)}
                className="shrink-0 h-9 px-3.5 rounded-full bg-gray-200/80 text-wm-ink text-xs font-semibold flex items-center gap-1.5 active:bg-gray-300"
              >
                <SlidersHorizontal size={14} />
                Sort &amp; filter
                <ChevronDown size={14} />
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

            {/* Active filter status + CTA row */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-wm-ink">
                  Products ({totalProducts.toLocaleString()})
                </h2>
                {productStatusFilter !== "all" && (
                  <button
                    type="button"
                    onClick={() => setProductStatusFilter("all")}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-wm-blueSoft text-wm-blue text-[11px] font-semibold"
                  >
                    {productStatusFilter.replace("_", " ")}
                    <X size={11} />
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={exportCsv}
                  aria-label="Export products CSV"
                  className="h-9 px-3 rounded-full border border-gray-300 bg-white text-wm-ink text-xs font-semibold flex items-center gap-1 active:bg-gray-50"
                >
                  <Download size={13} />
                  CSV
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFormError("");
                    setProductDraft({ ...EMPTY_PRODUCT });
                  }}
                  className="h-9 px-3.5 rounded-full bg-wm-blue text-white text-xs font-bold flex items-center gap-1 active:bg-wm-blueDark"
                >
                  <Plus size={14} />
                  Add
                </button>
              </div>
            </div>

            {/* Product List */}
            {filteredProducts.length === 0 ? (
              <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center">
                <Package size={28} className="mx-auto text-gray-300 mb-2" />
                <p className="text-sm font-semibold text-wm-ink">
                  No matching products
                </p>
                <p className="text-xs text-wm-muted mt-1">
                  Try clearing your search or category filters.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredProducts.map((p) => {
                  const isLow = p.active && p.stock <= p.min_stock;
                  return (
                    <div
                      key={p.id}
                      className={`rounded-2xl border p-3.5 shadow-card transition-opacity ${
                        p.active
                          ? "bg-white border-gray-200"
                          : "bg-gray-100 border-gray-200 opacity-70"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center flex-wrap gap-1.5 mb-1">
                            <span className="text-[11px] font-mono text-gray-400">
                              {p.sku}
                            </span>
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 font-semibold">
                              {p.category}
                            </span>
                            {!p.active && (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-wm-redSoft text-wm-red font-semibold">
                                Disabled
                              </span>
                            )}
                            {isLow && (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-wm-yellowSoft text-amber-900 font-semibold">
                                Low stock ({p.stock})
                              </span>
                            )}
                          </div>
                          <p className="text-sm font-bold text-wm-ink truncate">
                            {p.name}
                          </p>
                          <div className="flex items-center gap-3 mt-1">
                            <span className="text-base font-extrabold text-wm-green">
                              {formatMoney(p.price, settings.currency)}
                            </span>
                            <span className="text-xs text-wm-muted">
                              Stock: <strong>{p.stock}</strong> {p.unit}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => toggleProductActive(p)}
                            aria-label={
                              p.active ? `Disable ${p.name}` : `Enable ${p.name}`
                            }
                            title={p.active ? "Disable product" : "Enable product"}
                            className={`w-10 h-10 rounded-full flex items-center justify-center border ${
                              p.active
                                ? "bg-wm-greenSoft border-green-200 text-wm-green"
                                : "bg-gray-200 border-gray-300 text-gray-500"
                            }`}
                          >
                            {p.active ? <Check size={16} /> : <X size={16} />}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditProduct(p)}
                            aria-label={`Edit ${p.name}`}
                            title="Edit product"
                            className="h-10 px-3.5 rounded-full border border-wm-ink text-wm-ink text-xs font-bold flex items-center gap-1 active:bg-gray-100"
                          >
                            <Pencil size={13} />
                            Edit
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        ) : tab === "orders" ? (
          /* ================= ORDERS TAB ================= */
          <>
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 pb-1">
              {(["all", "pending", "preparing", "paid", "completed"] as const).map(
                (st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setOrderFilter(st)}
                    className={`shrink-0 h-9 px-3.5 rounded-full text-xs font-semibold capitalize border ${
                      orderFilter === st
                        ? "bg-wm-blue text-white border-wm-blue"
                        : "bg-white text-wm-ink border-gray-200"
                    }`}
                  >
                    {st}
                  </button>
                )
              )}
            </div>

            <div className="space-y-3">
              {filteredOrders.length === 0 ? (
                <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center">
                  <Receipt size={28} className="mx-auto text-gray-300 mb-2" />
                  <p className="text-sm font-semibold text-wm-ink">
                    No orders found
                  </p>
                </div>
              ) : (
                filteredOrders.map((o) => (
                  <div
                    key={o.id}
                    className="bg-white rounded-2xl border border-gray-200 shadow-card p-4 space-y-2.5"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="text-sm font-extrabold text-wm-ink">
                          Order# {o.order_number}
                        </p>
                        <p className="text-xs text-wm-muted">
                          {o.sales_person_name} · {formatShortDate(o.created_at)}
                        </p>
                      </div>
                      <span className="text-base font-extrabold text-wm-green">
                        {formatMoney(o.total, settings.currency)}
                      </span>
                    </div>

                    <OrderStepper status={o.status} />

                    <div className="pt-2 border-t border-gray-100 flex items-center justify-between text-xs text-wm-muted">
                      <span>
                        {o.items.length} line item{o.items.length === 1 ? "" : "s"} · VAT{" "}
                        {formatMoney(o.vat_amount, settings.currency)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedOrder(o)}
                        className="px-3.5 py-1.5 rounded-full border border-wm-ink text-wm-ink font-bold active:bg-gray-100"
                      >
                        Manage
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        ) : (
          /* ================= STAFF & SETTINGS TAB ================= */
          <>
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-wm-ink">
                  Staff Accounts ({filteredUsers.length})
                </h2>
                <p className="text-xs text-wm-muted">
                  PINs are hashed on the server and never shown
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setFormError("");
                  setUserDraft({ ...EMPTY_USER });
                }}
                className="h-9 px-3.5 rounded-full bg-wm-blue text-white text-xs font-bold flex items-center gap-1 active:bg-wm-blueDark"
              >
                <Plus size={14} />
                Add Staff
              </button>
            </div>

            <div className="space-y-2.5">
              {filteredUsers.map((u) => {
                const isSelf = me?.id === u.id;
                return (
                  <div
                    key={u.id}
                    className={`rounded-2xl border p-3.5 shadow-card ${
                      u.active
                        ? "bg-white border-gray-200"
                        : "bg-gray-100 border-gray-200 opacity-70"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-bold text-wm-ink truncate">
                            {u.name}
                          </p>
                          {isSelf && (
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-wm-blueSoft text-wm-blue font-bold">
                              You
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 mt-1">
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                              u.role === "Admin"
                                ? "bg-purple-100 text-purple-800"
                                : u.role === "Cashier"
                                ? "bg-orange-100 text-orange-800"
                                : "bg-blue-100 text-blue-800"
                            }`}
                          >
                            {u.role}
                          </span>
                          <span className="text-xs font-mono text-gray-400">
                            PIN: ••••
                          </span>
                          {!u.active && (
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-wm-redSoft text-wm-red font-semibold">
                              Disabled
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleUserActive(u)}
                          aria-label={
                            u.active ? `Disable ${u.name}` : `Enable ${u.name}`
                          }
                          title={u.active ? "Disable user" : "Enable user"}
                          className={`w-9 h-9 rounded-full flex items-center justify-center border ${
                            u.active
                              ? "bg-wm-greenSoft border-green-200 text-wm-green"
                              : "bg-gray-200 border-gray-300 text-gray-500"
                          }`}
                        >
                          {u.active ? <Check size={15} /> : <X size={15} />}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setFormError("");
                            setUserDraft({
                              id: u.id,
                              name: u.name,
                              role: u.role,
                              pin_code: "",
                              active: u.active,
                            });
                          }}
                          aria-label={`Edit ${u.name}`}
                          className="w-9 h-9 rounded-full bg-wm-blueSoft text-wm-blue flex items-center justify-center"
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          type="button"
                          disabled={isSelf}
                          onClick={() => setConfirmDeleteUser(u)}
                          aria-label={`Delete ${u.name}`}
                          title={
                            isSelf
                              ? "Cannot delete your own account"
                              : "Delete user"
                          }
                          className="w-9 h-9 rounded-full bg-wm-redSoft text-wm-red flex items-center justify-center disabled:opacity-30"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Walmart-style Account/Settings Chevron List */}
            <section className="bg-white rounded-2xl border border-gray-200 shadow-card divide-y divide-gray-100 overflow-hidden">
              <button
                type="button"
                onClick={() => {
                  setFormError("");
                  setSettingsDraft({ ...settings });
                  setSettingsOpen(true);
                }}
                className="w-full px-4 py-3.5 flex items-center justify-between text-left active:bg-gray-50"
              >
                <span className="flex items-center gap-3 text-sm font-semibold text-wm-ink">
                  <Settings size={18} className="text-wm-blue" />
                  Store &amp; VAT Settings ({settings.vat_rate}%)
                </span>
                <ChevronRight size={18} className="text-gray-400" />
              </button>

              <button
                type="button"
                onClick={exportCsv}
                className="w-full px-4 py-3.5 flex items-center justify-between text-left active:bg-gray-50"
              >
                <span className="flex items-center gap-3 text-sm font-semibold text-wm-ink">
                  <Download size={18} className="text-wm-blue" />
                  Export Product Catalog (CSV)
                </span>
                <ChevronRight size={18} className="text-gray-400" />
              </button>

              <button
                type="button"
                onClick={logout}
                className="w-full px-4 py-3.5 flex items-center justify-between text-left active:bg-gray-50"
              >
                <span className="flex items-center gap-3 text-sm font-semibold text-wm-red">
                  <LogOut size={18} />
                  Sign Out
                </span>
                <ChevronRight size={18} className="text-gray-400" />
              </button>
            </section>
          </>
        )}
      </main>

      {/* FLOATING TOAST */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-full shadow-lg text-xs font-bold flex items-center gap-2 ${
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
        aria-label="Admin navigation"
        className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] z-40 bg-white border-t border-gray-200 shadow-nav px-2 pt-1.5 pb-2.5"
      >
        <div className="grid grid-cols-5 items-center">
          <button
            type="button"
            onClick={() => setTab("overview")}
            className={`flex flex-col items-center gap-0.5 py-1 ${
              tab === "overview" ? "text-wm-blue" : "text-gray-500"
            }`}
          >
            <Home size={21} strokeWidth={tab === "overview" ? 2.4 : 1.8} />
            <span className="text-[10px] font-semibold">Overview</span>
          </button>

          <button
            type="button"
            onClick={() => setTab("products")}
            className={`flex flex-col items-center gap-0.5 py-1 ${
              tab === "products" ? "text-wm-blue" : "text-gray-500"
            }`}
          >
            <Package size={21} strokeWidth={tab === "products" ? 2.4 : 1.8} />
            <span className="text-[10px] font-semibold">Products</span>
          </button>

          {/* Center Yellow Spark Action (Walmart Ask Sparky position) */}
          <button
            type="button"
            onClick={() => setQuickSheetOpen(true)}
            aria-label="Quick actions"
            className="flex flex-col items-center gap-0.5 py-0.5"
          >
            <span className="w-10 h-10 -mt-3 rounded-full bg-wm-yellow border-2 border-white shadow-md flex items-center justify-center text-wm-ink active:scale-95 transition-transform">
              <Plus size={22} strokeWidth={2.6} />
            </span>
            <span className="text-[10px] font-bold text-wm-ink">Quick Add</span>
          </button>

          <button
            type="button"
            onClick={() => setTab("orders")}
            className={`flex flex-col items-center gap-0.5 py-1 relative ${
              tab === "orders" ? "text-wm-blue" : "text-gray-500"
            }`}
          >
            <Receipt size={21} strokeWidth={tab === "orders" ? 2.4 : 1.8} />
            <span className="text-[10px] font-semibold">Orders</span>
          </button>

          <button
            type="button"
            onClick={() => setTab("staff")}
            className={`flex flex-col items-center gap-0.5 py-1 ${
              tab === "staff" ? "text-wm-blue" : "text-gray-500"
            }`}
          >
            <UserCircle size={21} strokeWidth={tab === "staff" ? 2.4 : 1.8} />
            <span className="text-[10px] font-semibold">Staff</span>
          </button>
        </div>
      </nav>

      {/* ================= BOTTOM SHEETS ================= */}

      {/* Quick Action Sheet */}
      <BottomSheet
        open={quickSheetOpen}
        title="Quick Actions"
        subtitle="Create or configure Pentagon POS"
        onClose={() => setQuickSheetOpen(false)}
      >
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => {
              setQuickSheetOpen(false);
              setFormError("");
              setProductDraft({ ...EMPTY_PRODUCT });
            }}
            className="w-full h-12 rounded-full bg-wm-blue text-white font-bold text-sm flex items-center justify-center gap-2 active:bg-wm-blueDark"
          >
            <Package size={16} />
            Add New Product
          </button>
          <button
            type="button"
            onClick={() => {
              setQuickSheetOpen(false);
              setFormError("");
              setUserDraft({ ...EMPTY_USER });
            }}
            className="w-full h-12 rounded-full border border-wm-ink text-wm-ink font-bold text-sm flex items-center justify-center gap-2 active:bg-gray-100"
          >
            <UserCircle size={16} />
            Add Staff Member
          </button>
          <button
            type="button"
            onClick={() => {
              setQuickSheetOpen(false);
              setFormError("");
              setSettingsDraft({ ...settings });
              setSettingsOpen(true);
            }}
            className="w-full h-12 rounded-full bg-gray-100 text-wm-ink font-semibold text-sm flex items-center justify-center gap-2 active:bg-gray-200"
          >
            <Settings size={16} />
            Store &amp; VAT Settings
          </button>
        </div>
      </BottomSheet>

      {/* Sort & Filter Sheet */}
      <BottomSheet
        open={sortSheetOpen}
        title="Sort & Filter Products"
        onClose={() => setSortSheetOpen(false)}
      >
        <div className="space-y-4">
          <div>
            <p className="text-xs font-bold text-wm-ink mb-2">Status</p>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ["all", "All products"],
                  ["active", "Active only"],
                  ["low_stock", "Low stock"],
                  ["disabled", "Disabled"],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setProductStatusFilter(val)}
                  className={`h-10 rounded-full text-xs font-semibold border ${
                    productStatusFilter === val
                      ? "bg-wm-blue text-white border-wm-blue"
                      : "bg-white text-wm-ink border-gray-200"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs font-bold text-wm-ink mb-2 flex items-center gap-1.5">
              <ArrowUpDown size={13} /> Sort by
            </p>
            <div className="space-y-1.5">
              {(
                [
                  ["name_asc", "Name (A → Z)"],
                  ["price_asc", "Price (Low → High)"],
                  ["price_desc", "Price (High → Low)"],
                  ["stock_asc", "Stock (Lowest first)"],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setProductSort(val)}
                  className={`w-full h-11 px-4 rounded-xl text-left text-xs font-semibold flex items-center justify-between border ${
                    productSort === val
                      ? "bg-wm-blueSoft border-wm-blue text-wm-blue"
                      : "bg-white border-gray-200 text-wm-ink"
                  }`}
                >
                  {label}
                  {productSort === val && <Check size={15} />}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setSortSheetOpen(false)}
            className="w-full h-11 rounded-full bg-wm-blue text-white font-bold text-sm"
          >
            Apply
          </button>
        </div>
      </BottomSheet>

      {/* Product Add/Edit Sheet */}
      <BottomSheet
        open={Boolean(productDraft)}
        title={productDraft?.id ? "Edit Product" : "Add Product"}
        subtitle="* Required fields"
        onClose={() => setProductDraft(null)}
      >
        {productDraft && (
          <div className="space-y-3.5">
            {formError && (
              <div className="px-3 py-2 rounded-xl bg-wm-redSoft text-wm-red text-xs font-semibold">
                {formError}
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-wm-ink mb-1">
                Product name*
              </label>
              <input
                value={productDraft.name}
                onChange={(e) =>
                  setProductDraft({ ...productDraft, name: e.target.value })
                }
                placeholder="e.g. Hex Bolt M10 × 50mm"
                className="w-full h-11 px-3.5 rounded-xl border border-gray-300 text-sm focus:border-wm-blue focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-wm-ink mb-1">
                Category*
              </label>
              <input
                list="pentagon-categories"
                value={productDraft.category}
                onChange={(e) =>
                  setProductDraft({ ...productDraft, category: e.target.value })
                }
                placeholder="Select or type category"
                className="w-full h-11 px-3.5 rounded-xl border border-gray-300 text-sm focus:border-wm-blue focus:outline-none"
              />
              <datalist id="pentagon-categories">
                {categories.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs font-bold text-wm-ink mb-1">
                SKU*
              </label>
              <div className="flex gap-2">
                <input
                  value={productDraft.sku}
                  onChange={(e) =>
                    setProductDraft({ ...productDraft, sku: e.target.value })
                  }
                  placeholder="BOLT-M10-50"
                  className="flex-1 h-11 px-3.5 rounded-xl border border-gray-300 text-sm font-mono uppercase focus:border-wm-blue focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() =>
                    setProductDraft({
                      ...productDraft,
                      sku: generateSku(productDraft.category, productDraft.name),
                    })
                  }
                  className="h-11 px-3.5 rounded-xl bg-wm-blueSoft text-wm-blue text-xs font-bold flex items-center gap-1 active:bg-blue-100 shrink-0"
                >
                  <Sparkles size={14} />
                  Generate
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-bold text-wm-ink mb-1">
                  Price ({settings.currency})*
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={productDraft.price}
                  onChange={(e) =>
                    setProductDraft({ ...productDraft, price: e.target.value })
                  }
                  placeholder="0.00"
                  className="w-full h-11 px-3.5 rounded-xl border border-gray-300 text-sm focus:border-wm-blue focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-wm-ink mb-1">
                  Cost ({settings.currency})
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={productDraft.cost_price}
                  onChange={(e) =>
                    setProductDraft({
                      ...productDraft,
                      cost_price: e.target.value,
                    })
                  }
                  placeholder="0.00"
                  className="w-full h-11 px-3.5 rounded-xl border border-gray-300 text-sm focus:border-wm-blue focus:outline-none"
                />
              </div>
            </div>

            {draftMargin !== null && (
              <p className="text-xs text-wm-green font-semibold">
                Estimated gross margin: {draftMargin}%
              </p>
            )}

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs font-bold text-wm-ink mb-1">
                  Stock
                </label>
                <input
                  type="number"
                  min="0"
                  value={productDraft.stock}
                  onChange={(e) =>
                    setProductDraft({ ...productDraft, stock: e.target.value })
                  }
                  className="w-full h-11 px-3 rounded-xl border border-gray-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-wm-ink mb-1">
                  Min Stock
                </label>
                <input
                  type="number"
                  min="0"
                  value={productDraft.min_stock}
                  onChange={(e) =>
                    setProductDraft({
                      ...productDraft,
                      min_stock: e.target.value,
                    })
                  }
                  className="w-full h-11 px-3 rounded-xl border border-gray-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-wm-ink mb-1">
                  Unit
                </label>
                <input
                  value={productDraft.unit}
                  onChange={(e) =>
                    setProductDraft({ ...productDraft, unit: e.target.value })
                  }
                  placeholder="pcs"
                  className="w-full h-11 px-3 rounded-xl border border-gray-300 text-sm"
                />
              </div>
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={saveProduct}
              className="w-full h-12 rounded-full bg-wm-blue text-white font-bold text-sm active:bg-wm-blueDark disabled:opacity-50 mt-2"
            >
              {saving ? "Saving..." : "Save product"}
            </button>
          </div>
        )}
      </BottomSheet>

      {/* Staff Add/Edit Sheet */}
      <BottomSheet
        open={Boolean(userDraft)}
        title={userDraft?.id ? "Edit Staff Member" : "Add Staff Member"}
        subtitle="PINs are hashed securely on the server"
        onClose={() => setUserDraft(null)}
      >
        {userDraft && (
          <div className="space-y-3.5">
            {formError && (
              <div className="px-3 py-2 rounded-xl bg-wm-redSoft text-wm-red text-xs font-semibold">
                {formError}
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-wm-ink mb-1">
                Full name*
              </label>
              <input
                value={userDraft.name}
                onChange={(e) =>
                  setUserDraft({ ...userDraft, name: e.target.value })
                }
                placeholder="e.g. Amina Hassan"
                className="w-full h-11 px-3.5 rounded-xl border border-gray-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-wm-ink mb-1">
                Role*
              </label>
              <select
                value={userDraft.role}
                onChange={(e) =>
                  setUserDraft({ ...userDraft, role: e.target.value as Role })
                }
                className="w-full h-11 px-3.5 rounded-xl border border-gray-300 text-sm bg-white"
              >
                <option value="Admin">Admin</option>
                <option value="Cashier">Cashier</option>
                <option value="SalesPerson">Sales Person</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-wm-ink mb-1">
                {userDraft.id
                  ? "Reset 4-digit PIN (leave blank to keep current)"
                  : "4-digit PIN*"}
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={userDraft.pin_code}
                onChange={(e) =>
                  setUserDraft({
                    ...userDraft,
                    pin_code: e.target.value.replace(/\D/g, "").slice(0, 4),
                  })
                }
                placeholder="••••"
                className="w-full h-11 px-3.5 rounded-xl border border-gray-300 text-sm font-mono tracking-widest"
              />
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={saveUser}
              className="w-full h-12 rounded-full bg-wm-blue text-white font-bold text-sm active:bg-wm-blueDark disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save staff member"}
            </button>
          </div>
        )}
      </BottomSheet>

      {/* Order Detail Sheet */}
      <BottomSheet
        open={Boolean(selectedOrder)}
        title={selectedOrder ? `Order# ${selectedOrder.order_number}` : "Order"}
        subtitle={
          selectedOrder
            ? `${selectedOrder.sales_person_name} · ${formatShortDate(
                selectedOrder.created_at
              )}`
            : undefined
        }
        onClose={() => setSelectedOrder(null)}
      >
        {selectedOrder && (
          <div className="space-y-4">
            <OrderStepper status={selectedOrder.status} />

            {/* Status Switcher Pills */}
            <div className="grid grid-cols-2 gap-2">
              {(["pending", "preparing", "paid", "completed"] as const).map(
                (st) => (
                  <button
                    key={st}
                    type="button"
                    disabled={saving || selectedOrder.status === st}
                    onClick={() => updateOrderStatus(selectedOrder, st)}
                    className={`h-10 rounded-full text-xs font-bold capitalize border ${
                      selectedOrder.status === st
                        ? "bg-wm-blue text-white border-wm-blue"
                        : "bg-white text-wm-ink border-wm-ink active:bg-gray-100"
                    }`}
                  >
                    Mark {st}
                  </button>
                )
              )}
            </div>

            {/* Line items */}
            <div className="rounded-2xl border border-gray-200 divide-y divide-gray-100">
              {selectedOrder.items.map((item, idx) => (
                <div
                  key={`${item.product_id}-${idx}`}
                  className="p-3 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-wm-ink truncate">
                      {item.name}
                    </p>
                    <p className="text-[11px] text-wm-muted">
                      {item.sku} · {item.quantity.toLocaleString()} ×{" "}
                      {formatMoney(item.price, settings.currency)}
                    </p>
                  </div>
                  <span className="text-xs font-extrabold text-wm-ink shrink-0">
                    {formatMoney(item.price * item.quantity, settings.currency)}
                  </span>
                </div>
              ))}
            </div>

            {/* Totals */}
            <div className="rounded-2xl bg-gray-50 p-3.5 space-y-1.5 text-xs">
              <div className="flex justify-between text-wm-muted">
                <span>Subtotal</span>
                <span>{formatMoney(selectedOrder.subtotal, settings.currency)}</span>
              </div>
              <div className="flex justify-between text-wm-muted">
                <span>VAT ({selectedOrder.vat_rate}%)</span>
                <span>
                  {formatMoney(selectedOrder.vat_amount, settings.currency)}
                </span>
              </div>
              <div className="flex justify-between text-sm font-extrabold text-wm-ink pt-1.5 border-t border-gray-200">
                <span>Total</span>
                <span className="text-wm-green">
                  {formatMoney(selectedOrder.total, settings.currency)}
                </span>
              </div>
            </div>
          </div>
        )}
      </BottomSheet>

      {/* Store & VAT Settings Sheet */}
      <BottomSheet
        open={settingsOpen}
        title="Store & VAT Settings"
        subtitle="Applies to POS pricing and receipts"
        onClose={() => setSettingsOpen(false)}
      >
        {settingsDraft && (
          <div className="space-y-3.5">
            {formError && (
              <div className="px-3 py-2 rounded-xl bg-wm-redSoft text-wm-red text-xs font-semibold">
                {formError}
              </div>
            )}
            <div>
              <label className="block text-xs font-bold text-wm-ink mb-1">
                Branch name
              </label>
              <input
                value={settingsDraft.branch_name}
                onChange={(e) =>
                  setSettingsDraft({
                    ...settingsDraft,
                    branch_name: e.target.value,
                  })
                }
                className="w-full h-11 px-3.5 rounded-xl border border-gray-300 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-bold text-wm-ink mb-1">
                  Currency
                </label>
                <input
                  value={settingsDraft.currency}
                  onChange={(e) =>
                    setSettingsDraft({
                      ...settingsDraft,
                      currency: e.target.value,
                    })
                  }
                  className="w-full h-11 px-3.5 rounded-xl border border-gray-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-wm-ink mb-1">
                  VAT Rate (%)
                </label>
                <input
                  type="number"
                  min="0"
                  max="50"
                  value={settingsDraft.vat_rate}
                  onChange={(e) =>
                    setSettingsDraft({
                      ...settingsDraft,
                      vat_rate: parseFloat(e.target.value) || 0,
                    })
                  }
                  className="w-full h-11 px-3.5 rounded-xl border border-gray-300 text-sm"
                />
              </div>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={saveSettings}
              className="w-full h-12 rounded-full bg-wm-blue text-white font-bold text-sm active:bg-wm-blueDark disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save settings"}
            </button>
          </div>
        )}
      </BottomSheet>

      {/* Styled Delete Confirmation Sheet */}
      <BottomSheet
        open={Boolean(confirmDeleteUser)}
        title="Remove Staff Member?"
        onClose={() => setConfirmDeleteUser(null)}
      >
        {confirmDeleteUser && (
          <div className="space-y-4">
            <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-wm-redSoft text-wm-red text-xs">
              <Shield size={18} className="shrink-0 mt-0.5" />
              <p>
                <strong>{confirmDeleteUser.name}</strong> (
                {confirmDeleteUser.role}) will lose POS access immediately. You
                can also disable them instead of deleting.
              </p>
            </div>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDeleteUser(null)}
                className="flex-1 h-11 rounded-full border border-wm-ink text-wm-ink text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => deleteUser(confirmDeleteUser)}
                className="flex-1 h-11 rounded-full bg-wm-red text-white text-xs font-bold disabled:opacity-50"
              >
                {saving ? "Removing..." : "Delete user"}
              </button>
            </div>
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
