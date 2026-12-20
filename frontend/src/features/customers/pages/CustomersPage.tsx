import { useCallback, useEffect, useMemo, useState } from 'react';
import { MessageCircle, Pencil, Plus, Power, Search } from 'lucide-react';
import { useAuth } from '@/features/auth/context/AuthContext';
import { CustomerFormModal } from '@/features/customers/components/CustomerFormModal';
import { customerService } from '@/features/customers/services/customer.service';
import type { Customer } from '@/features/customers/types';
import { buildWhatsAppUrl, formatDocument } from '@/shared/lib/formatters';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';

export function CustomersPage() {
  const { business } = useAuth();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);

  const loadCustomers = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      setCustomers(await customerService.listAll());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando clientes.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCustomers();
  }, [loadCustomers]);

  const filteredCustomers = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return customers;
    return customers.filter(
      (c) =>
        c.full_name.toLowerCase().includes(term) ||
        c.doc_number.toLowerCase().includes(term) ||
        (c.city ?? '').toLowerCase().includes(term),
    );
  }, [customers, search]);

  const handleToggleActive = async (cust: Customer) => {
    try {
      await customerService.toggleActive(cust.id, !cust.is_active);
      await loadCustomers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo actualizar el estado.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Directorio de Clientes</h1>
          <p className="text-sm text-slate-500">
            Registro con CC/NIT y contacto directo por WhatsApp para enviar cotizaciones.
          </p>
        </div>
        <Button
          onClick={() => {
            setEditingCustomer(null);
            setIsFormOpen(true);
          }}
        >
          <Plus className="h-4 w-4" />
          Nuevo cliente
        </Button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nombre, razon social, cedula, NIT o ciudad..."
            className="h-10 w-full rounded-lg border border-slate-300 bg-white pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        {isLoading ? (
          <p className="p-8 text-center text-sm text-slate-500">Cargando clientes...</p>
        ) : filteredCustomers.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">
            Aun no hay clientes que coincidan con tu busqueda.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Cliente / Razon Social</th>
                  <th className="px-4 py-3">Documento</th>
                  <th className="px-4 py-3">Contacto</th>
                  <th className="px-4 py-3">Ciudad</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCustomers.map((cust) => {
                  const waUrl = buildWhatsAppUrl(
                    cust.phone,
                    `Hola ${cust.full_name}, te escribimos desde ${business?.name ?? 'nuestro negocio'}.`,
                  );
                  return (
                    <tr key={cust.id} className={cust.is_active ? '' : 'bg-slate-50/70 opacity-65'}>
                      <td className="px-4 py-3 font-medium text-slate-900">{cust.full_name}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-700">
                        {formatDocument(cust.doc_type, cust.doc_number, cust.dv)}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <p>{cust.phone ? `+${cust.phone}` : 'Sin celular'}</p>
                        {cust.email && <p className="text-slate-400">{cust.email}</p>}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{cust.city ?? '—'}</td>
                      <td className="px-4 py-3">
                        <Badge variant={cust.is_active ? 'success' : 'neutral'}>
                          {cust.is_active ? 'Activo' : 'Inactivo'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          {waUrl && (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Escribir por WhatsApp"
                              className="inline-flex h-8 items-center justify-center rounded-lg px-2.5 text-emerald-700 hover:bg-emerald-50"
                            >
                              <MessageCircle className="h-4 w-4" />
                            </a>
                          )}
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            title="Editar cliente"
                            onClick={() => {
                              setEditingCustomer(cust);
                              setIsFormOpen(true);
                            }}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            title={cust.is_active ? 'Desactivar' : 'Reactivar'}
                            onClick={() => void handleToggleActive(cust)}
                          >
                            <Power className="h-4 w-4" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {business && (
        <CustomerFormModal
          isOpen={isFormOpen}
          businessId={business.id}
          defaultCity={business.city}
          customerToEdit={editingCustomer}
          onClose={() => setIsFormOpen(false)}
          onSaved={() => void loadCustomers()}
        />
      )}
    </div>
  );
}