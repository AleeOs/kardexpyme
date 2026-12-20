export type TaxRate = 0 | 5 | 19;

export interface Product {
  id: string;
  business_id: string;
  sku: string;
  name: string;
  category: string;
  cost_price: number;
  sale_price: number;
  tax_rate: TaxRate;
  stock: number;
  min_stock: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export type StockAdjustmentType = 'in' | 'adjustment_in' | 'adjustment_out';

export interface InventoryMovement {
  id: string;
  product_id: string;
  movement_type: 'in' | 'out_sale' | 'adjustment_in' | 'adjustment_out';
  quantity: number;
  stock_before: number;
  stock_after: number;
  reason: string;
  created_at: string;
  profiles: {
    full_name: string;
  } | null;
}