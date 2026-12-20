import { supabase } from '@/shared/lib/supabase';
import type {
  InventoryMovement,
  Product,
  StockAdjustmentType,
  TaxRate,
} from '@/features/products/types';

export interface SaveProductPayload {
  sku: string;
  name: string;
  category: string;
  cost_price: number;
  sale_price: number;
  tax_rate: TaxRate;
  min_stock: number;
  initial_stock?: number;
}

export const productService = {
  async listAll(): Promise<Product[]> {
    const { data, error } = await supabase
      .from('products')
      .select(
        'id, business_id, sku, name, category, cost_price, sale_price, tax_rate, stock, min_stock, is_active, created_at, updated_at',
      )
      .order('is_active', { ascending: false })
      .order('name', { ascending: true });

    if (error) throw new Error(error.message);
    return (data ?? []) as Product[];
  },

  async create(businessId: string, payload: SaveProductPayload): Promise<void> {
    const { data, error } = await supabase
      .from('products')
      .insert({
        business_id: businessId,
        sku: payload.sku,
        name: payload.name,
        category: payload.category,
        cost_price: payload.cost_price,
        sale_price: payload.sale_price,
        tax_rate: payload.tax_rate,
        stock: 0,
        min_stock: payload.min_stock,
      })
      .select('id')
      .single();

    if (error) {
      if (error.code === '23505') {
        throw new Error(`Ya existe un producto con el SKU "${payload.sku}".`);
      }
      throw new Error(error.message);
    }

    const initialStock = payload.initial_stock ?? 0;
    if (initialStock > 0 && data?.id) {
      await this.adjustStock(data.id, 'in', initialStock, 'Inventario inicial al crear producto');
    }
  },

  async update(productId: string, payload: Omit<SaveProductPayload, 'initial_stock'>): Promise<void> {
    const { error } = await supabase
      .from('products')
      .update({
        sku: payload.sku,
        name: payload.name,
        category: payload.category,
        cost_price: payload.cost_price,
        sale_price: payload.sale_price,
        tax_rate: payload.tax_rate,
        min_stock: payload.min_stock,
      })
      .eq('id', productId);

    if (error) {
      if (error.code === '23505') {
        throw new Error(`Ya existe otro producto con el SKU "${payload.sku}".`);
      }
      throw new Error(error.message);
    }
  },

  async toggleActive(productId: string, isActive: boolean): Promise<void> {
    const { error } = await supabase
      .from('products')
      .update({ is_active: isActive })
      .eq('id', productId);

    if (error) throw new Error(error.message);
  },

  async adjustStock(
    productId: string,
    movementType: StockAdjustmentType,
    quantity: number,
    reason: string,
  ): Promise<void> {
    const { error } = await supabase.rpc('adjust_stock', {
      p_product_id: productId,
      p_movement_type: movementType,
      p_quantity: quantity,
      p_reason: reason,
    });

    if (error) throw new Error(error.message);
  },

  async listMovements(productId: string): Promise<InventoryMovement[]> {
    const { data, error } = await supabase
      .from('inventory_movements')
      .select(
        'id, product_id, movement_type, quantity, stock_before, stock_after, reason, created_at, profiles(full_name)',
      )
      .eq('product_id', productId)
      .order('created_at', { ascending: false })
      .limit(40);

    if (error) throw new Error(error.message);
    return (data ?? []) as unknown as InventoryMovement[];
  },
};