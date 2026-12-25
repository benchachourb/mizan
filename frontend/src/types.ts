export type Role = 'owner' | 'manager' | 'cashier';
export interface Shop { name: string; address: string; phone: string; tax_id: string }
export interface Member { id: number; name: string; email: string; role: Role; active: boolean }
export interface Me extends Member { shop: Shop; trial: boolean; visit?: boolean }
export interface Page<T> { total: number; items: T[] }
export interface Product {
  id: number; sku: string; name: string; category: string; cost?: number; price: number;
  tax_rate: number; stock: number; min_stock: number; active: boolean;
}
export interface Move { id: number; kind: string; qty: number; balance: number; note: string; user: string; created: string }
export interface Purchase {
  id: number; supplier: string; total: number; created: string;
  lines: { name: string; qty: number; unit_cost: number }[];
}
export interface Customer { id: number; name: string; phone: string; balance: number }
export interface Entry { id: number; kind: string; amount: number; note: string; created: string }
export interface SaleRow {
  id: number; number: number; total: number; paid: number; refunded: boolean;
  created: string; user: string; customer: string | null;
}
export interface Sale extends SaleRow {
  subtotal: number; discount: number; tax: number;
  lines: { name: string; qty: number; price: number; tax_rate: number }[];
}
export interface Totals { count: number; revenue: number; tax: number; profit: number }
export interface Day { day: string; revenue: number; profit: number }
export interface Ranked { name: string; qty: number; amount: number }
export interface Report {
  today: Totals; products: number; sales: number;
  current: Totals; previous: Totals; daily: Day[]; top_products: Ranked[]; categories: Ranked[];
  restock: { id: number; name: string; stock: number; days_left: number | null; order: number }[];
  debt: number; stock_value: number;
}
export interface AuditRow { id: number; user: string; action: string; detail: string; created: string }
