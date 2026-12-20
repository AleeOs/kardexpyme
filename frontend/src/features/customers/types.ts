export type ColombianDocType = 'CC' | 'NIT' | 'CE' | 'PPT' | 'PASAPORTE';

export interface Customer {
  id: string;
  business_id: string;
  doc_type: ColombianDocType;
  doc_number: string;
  dv: number | null;
  full_name: string;
  phone: string | null;
  email: string | null;
  city: string | null;
  is_active: boolean;
  created_at: string;
}