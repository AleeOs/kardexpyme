export type QuoteStatus = 'draft' | 'sent' | 'converted' | 'cancelled';

export interface QuoteListItem {
  id: string;
  quote_number: number;
  status: QuoteStatus;
  subtotal: number;
  tax_total: number;
  total: number;
  valid_until: string | null;
  created_at: string;
  converted_at: string | null;
  customers: {
    full_name: string;
    doc_type: string;
    doc_number: string;
    dv: number | null;
    phone: string | null;
  } | null;
}

export interface QuoteItemDetail {
  sku: string;
  name: string;
  quantity: number;
  unit_price: number;
  tax_rate: number;
  line_subtotal: number;
  line_tax: number;
  line_total: number;
}

export interface QuoteDetail {
  id: string;
  quote_number: number;
  status: QuoteStatus;
  subtotal: number;
  tax_total: number;
  total: number;
  notes: string | null;
  valid_until: string | null;
  created_at: string;
  converted_at: string | null;
  customer_name: string;
  customer_document: string;
  whatsapp_url: string | null;
  items: QuoteItemDetail[];
}

export interface QuoteCommandResponse {
  id: string;
  quote_number: number;
  status: QuoteStatus;
  subtotal: number | null;
  tax_total: number | null;
  total: number;
}