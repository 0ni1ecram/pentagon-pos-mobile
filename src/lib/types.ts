export type Role = "Admin" | "Cashier" | "SalesPerson";

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  spec?: string;
  godown?: string;
  bin?: string;
  price: number;
  cost_price: number;
  stock: number;
  min_stock: number;
  unit: string;
  active: boolean;
  times_quoted?: number;
}

export interface Customer {
  id: string;
  name: string;
  tin?: string;
  contact?: string;
  proforma_count: number;
  total_value: number;
  last_proforma_at?: string;
}

export interface PaginatedProducts {
  items: Product[];
  total: number;
  page: number;
  limit: number;
  categories: string[];
  godowns: string[];
}

export interface PaginatedProformas {
  items: ProformaInvoice[];
  total: number;
  page: number;
  limit: number;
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
  unit?: string;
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

export type RequisitionStatus =
  | "requested"
  | "picking"
  | "dispatched"
  | "received";

export interface WarehouseRequisition {
  id: string;
  req_number: string;
  source_warehouse: string;
  destination: string;
  priority: "Standard" | "Urgent";
  requested_by: string;
  notes?: string;
  items: OrderItem[];
  total_units: number;
  estimated_value: number;
  status: RequisitionStatus;
  created_at: string;
}

export type ProformaStatus = "draft" | "issued" | "converted";

export interface ProformaInvoice {
  id: string;
  proforma_number: string;
  customer_name: string;
  customer_tin?: string;
  customer_contact?: string;
  payment_terms: string;
  valid_days: number;
  valid_until: string;
  prepared_by: string;
  notes?: string;
  items: OrderItem[];
  subtotal: number;
  include_vat: boolean;
  vat_rate: number;
  vat_amount: number;
  total: number;
  status: ProformaStatus;
  created_at: string;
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
  requisitions: WarehouseRequisition[];
  proformas: ProformaInvoice[];
  settings: StoreSettings;
}
