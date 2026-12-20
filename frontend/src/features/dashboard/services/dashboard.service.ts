import { supabase } from '@/shared/lib/supabase';

export interface LowStockProductItem {
  id: string;
  sku: string;
  name: string;
  stock: number;
  min_stock: number;
}

export interface DashboardSnapshot {
  monthlySalesTotal: number;
  monthlySalesCount: number;
  openQuotesCount: number;
  activeProductsCount: number;
  activeCustomersCount: number;
  lowStockProducts: LowStockProductItem[];
}

export const dashboardService = {
  async getSnapshot(): Promise<DashboardSnapshot> {
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    const [productsRes, customersRes, quotesRes] = await Promise.all([
      supabase
        .from('products')
        .select('id, sku, name, stock, min_stock')
        .eq('is_active', true),
      supabase
        .from('customers')
        .select('id', { count: 'exact', head: true })
        .eq('is_active', true),
      supabase
        .from('quotes')
        .select('status, total, converted_at')
        .in('status', ['draft', 'sent', 'converted']),
    ]);

    if (productsRes.error) throw new Error(productsRes.error.message);
    if (customersRes.error) throw new Error(customersRes.error.message);
    if (quotesRes.error) throw new Error(quotesRes.error.message);

    const activeProducts = (productsRes.data ?? []) as LowStockProductItem[];
    const lowStockProducts = activeProducts
      .filter((p) => p.stock <= p.min_stock)
      .sort((a, b) => a.stock - b.stock);

    const quotes = quotesRes.data ?? [];
    let monthlySalesTotal = 0;
    let monthlySalesCount = 0;
    let openQuotesCount = 0;

    for (const q of quotes) {
      if (q.status === 'draft' || q.status === 'sent') {
        openQuotesCount += 1;
      } else if (
        q.status === 'converted' &&
        q.converted_at &&
        new Date(q.converted_at) >= startOfMonth
      ) {
        monthlySalesTotal += Number(q.total);
        monthlySalesCount += 1;
      }
    }

    return {
      monthlySalesTotal,
      monthlySalesCount,
      openQuotesCount,
      activeProductsCount: activeProducts.length,
      activeCustomersCount: customersRes.count ?? 0,
      lowStockProducts,
    };
  },
};