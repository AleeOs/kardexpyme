import { supabase } from '@/shared/lib/supabase';
import type { ColombianDocType, Customer } from '@/features/customers/types';

export interface SaveCustomerPayload {
  doc_type: ColombianDocType;
  doc_number: string;
  dv: number | null;
  full_name: string;
  phone: string | null;
  email: string | null;
  city: string | null;
}

export const customerService = {
  async listAll(): Promise<Customer[]> {
    const { data, error } = await supabase
      .from('customers')
      .select('id, business_id, doc_type, doc_number, dv, full_name, phone, email, city, is_active, created_at')
      .order('is_active', { ascending: false })
      .order('full_name', { ascending: true });

    if (error) throw new Error(error.message);
    return (data ?? []) as Customer[];
  },

  async create(businessId: string, payload: SaveCustomerPayload): Promise<void> {
    const { error } = await supabase.from('customers').insert({
      business_id: businessId,
      ...payload,
    });

    if (error) {
      if (error.code === '23505') {
        throw new Error('Ya existe un cliente registrado con ese tipo y numero de documento.');
      }
      throw new Error(error.message);
    }
  },

  async update(customerId: string, payload: SaveCustomerPayload): Promise<void> {
    const { error } = await supabase
      .from('customers')
      .update(payload)
      .eq('id', customerId);

    if (error) {
      if (error.code === '23505') {
        throw new Error('Ya existe otro cliente con ese tipo y numero de documento.');
      }
      throw new Error(error.message);
    }
  },

  async toggleActive(customerId: string, isActive: boolean): Promise<void> {
    const { error } = await supabase
      .from('customers')
      .update({ is_active: isActive })
      .eq('id', customerId);

    if (error) throw new Error(error.message);
  },
};