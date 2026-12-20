export type UserRole = 'admin' | 'vendedor';

export interface UserProfile {
  id: string;
  business_id: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
}

export interface BusinessSummary {
  id: string;
  name: string;
  doc_type: string;
  doc_number: string;
  dv: number | null;
  department: string;
  city: string;
  default_tax_rate: number;
}