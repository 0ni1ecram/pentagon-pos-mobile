export type Role = "Admin" | "Cashier" | "SalesPerson";

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  price: number;
  cost_price: number;
  stock: number;
  min_stock: number;
  unit: string;
  active: boolean;
}

export interface StaffUserRecord {
  id: string;
  name: string;
  role: Role;
  pin_hash: string;
  active: boolean;
  created_at: string;
}

export interface PublicStaffUser {
  id: string;
  name: string;
  role: Role;
  active: boolean;
  created_at: string;
}

export interface OrderItem {
  product_id: string;
  sku: string;
  name: string;
  price: number;
  quantity: number;
}

export type OrderStatus = "pending" | "preparing" | "paid" | "completed";

export interface Order {
  id: string;
  order_number: string;
  sales_person_id: string;
  sales_person_name: string;
  items: OrderItem[];
  subtotal: number;
  include_vat: boolean;
  vat_rate: number;
  vat_amount: number;
  total: number;
  status: OrderStatus;
  created_at: string;
  paid_at?: string;
}

export interface StoreSettings {
  store_name: string;
  branch_name: string;
  currency: string;
  vat_rate: number;
  include_vat_default: boolean;
  low_stock_threshold: number;
}

export interface Database {
  products: Product[];
  users: StaffUserRecord[];
  orders: Order[];
  settings: StoreSettings;
}
