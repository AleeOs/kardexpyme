import { apiClient } from '@/shared/lib/api-client';
import { supabase } from '@/shared/lib/supabase';
import type {
  QuoteCommandResponse,
  QuoteDetail,
  QuoteListItem,
} from '@/features/quotes/types';

export interface CreateQuoteApiPayload {
  customer_id: string;
  items: Array<{ product_id: string; quantity: number }>;
  notes?: string | null;
  valid_until?: string | null;
}

export const quoteService = {
  async listAll(): Promise<QuoteListItem[]> {
    const { data, error } = await supabase
      .from('quotes')
      .select(
        'id, quote_number, status, subtotal, tax_total, total, valid_until, created_at, converted_at, ' +
          'customers(full_name, doc_type, doc_number, dv, phone)',
      )
      .order('quote_number', { ascending: false });

    if (error) throw new Error(error.message);
    return (data ?? []) as unknown as QuoteListItem[];
  },

  async create(payload: CreateQuoteApiPayload): Promise<QuoteCommandResponse> {
    return apiClient.post<QuoteCommandResponse, CreateQuoteApiPayload>('/api/v1/quotes', payload);
  },

  async getDetail(quoteId: string): Promise<QuoteDetail> {
    return apiClient.get<QuoteDetail>(`/api/v1/quotes/${quoteId}`);
  },

  async confirmSale(quoteId: string): Promise<QuoteCommandResponse> {
    return apiClient.post<QuoteCommandResponse>(`/api/v1/quotes/${quoteId}/confirm`);
  },

  async downloadDocument(
    quoteId: string,
    quoteNumber: number,
    kind: 'quote' | 'receipt',
  ): Promise<void> {
    const fallback = `${kind === 'receipt' ? 'comprobante' : 'cotizacion'}_${quoteNumber}.pdf`;
    await apiClient.downloadFile(`/api/v1/quotes/${quoteId}/document?kind=${kind}`, fallback);
  },

  async downloadSalesExcel(dateFrom?: string, dateTo?: string): Promise<void> {
    const params = new URLSearchParams();
    if (dateFrom) params.set('date_from', dateFrom);
    if (dateTo) params.set('date_to', dateTo);
    const query = params.toString();
    const path = query ? `/api/v1/reports/sales/excel?${query}` : '/api/v1/reports/sales/excel';
    await apiClient.downloadFile(path, 'reporte_ventas.xlsx');
  },
};