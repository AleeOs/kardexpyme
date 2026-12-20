import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Plus,
  Search,
} from 'lucide-react';
import { useAuth } from '@/features/auth/context/AuthContext';
import { CreateQuoteModal } from '@/features/quotes/components/CreateQuoteModal';
import { QuoteDetailModal } from '@/features/quotes/components/QuoteDetailModal';
import { quoteService } from '@/features/quotes/services/quote.service';
import type { QuoteListItem, QuoteStatus } from '@/features/quotes/types';
import { formatCOP, formatDocument } from '@/shared/lib/formatters';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';

const statusBadge: Record<
  QuoteStatus,
  { label: string; variant: 'neutral' | 'info' | 'success' | 'danger' }
> = {
  draft: { label: 'Borrador', variant: 'info' },
  sent: { label: 'Enviada', variant: 'neutral' },
  converted: { label: 'Venta confirmada', variant: 'success' },
  cancelled: { label: 'Anulada', variant: 'danger' },
};

export function QuotesPage() {
  const { profile } = useAuth();
  const isAdmin = profile?.role === 'admin';

  const [quotes, setQuotes] = useState<QuoteListItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'converted'>('all');

  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [isExportingExcel, setIsExportingExcel] = useState(false);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [selectedQuoteId, setSelectedQuoteId] = useState<string | null>(null);

  const loadQuotes = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      setQuotes(await quoteService.listAll());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando cotizaciones.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadQuotes();
  }, [loadQuotes]);

  const filteredQuotes = useMemo(() => {
    const term = search.trim().toLowerCase();
    return quotes.filter((q) => {
      if (statusFilter === 'open' && q.status !== 'draft' && q.status !== 'sent') return false;
      if (statusFilter === 'converted' && q.status !== 'converted') return false;
      if (!term) return true;
      return (
        String(q.quote_number).includes(term) ||
        (q.customers?.full_name ?? '').toLowerCase().includes(term) ||
        (q.customers?.doc_number ?? '').toLowerCase().includes(term)
      );
    });
  }, [quotes, search, statusFilter]);

  const handleExportExcel = async () => {
    setIsExportingExcel(true);
    setError(null);
    try {
      await quoteService.downloadSalesExcel(dateFrom || undefined, dateTo || undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo exportar el Excel de ventas.');
    } finally {
      setIsExportingExcel(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Cotizaciones y Ventas</h1>
          <p className="text-sm text-slate-500">
            Genera cotizaciones en PDF, compartelas por WhatsApp y confirma ventas descontando stock.
          </p>
        </div>
        <Button onClick={() => setIsCreateOpen(true)}>
          <Plus className="h-4 w-4" />
          Nueva cotizacion
        </Button>
      </div>

      {/* Barra exclusiva Admin: Exportacion de ventas a Excel */}
      {isAdmin && (
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-end">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="excel-from" className="block text-xs font-medium text-slate-600">
                Ventas desde (opcional)
              </label>
              <input
                id="excel-from"
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="excel-to" className="block text-xs font-medium text-slate-600">
                Ventas hasta (opcional)
              </label>
              <input
                id="excel-to"
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900"
              />
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            isLoading={isExportingExcel}
            onClick={() => void handleExportExcel()}
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
            Exportar Ventas (.xlsx)
          </Button>
        </div>
      )}

      {/* Filtros de listado */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por # consecutivo, cliente o cedula/NIT..."
            className="h-10 w-full rounded-lg border border-slate-300 bg-white pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </div>

        <div className="flex gap-1.5">
          {(
            [
              { id: 'all', label: 'Todas' },
              { id: 'open', label: 'Abiertas' },
              { id: 'converted', label: 'Vendidas' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`rounded-lg px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                statusFilter === tab.id
                  ? 'bg-blue-700 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Tabla de cotizaciones */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        {isLoading ? (
          <p className="p-8 text-center text-sm text-slate-500">Cargando cotizaciones...</p>
        ) : filteredQuotes.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">
            No hay cotizaciones registradas con estos filtros.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">#</th>
                  <th className="px-4 py-3">Cliente</th>
                  <th className="px-4 py-3">Fecha</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3 text-right">Total (COP)</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredQuotes.map((q) => {
                  const meta = statusBadge[q.status];
                  return (
                    <tr key={q.id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3 font-mono text-xs font-bold text-blue-700">
                        #{q.quote_number}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">
                          {q.customers?.full_name ?? 'Cliente'}
                        </p>
                        {q.customers && (
                          <p className="font-mono text-xs text-slate-500">
                            {formatDocument(
                              q.customers.doc_type,
                              q.customers.doc_number,
                              q.customers.dv,
                            )}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {new Date(q.created_at).toLocaleDateString('es-CO')}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={meta.variant}>{meta.label}</Badge>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-900">
                        {formatCOP(q.total)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            title="Ver detalle, WhatsApp o confirmar venta"
                            onClick={() => setSelectedQuoteId(q.id)}
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            title="Descargar Cotizacion PDF"
                            onClick={() =>
                              void quoteService
                                .downloadDocument(q.id, q.quote_number, 'quote')
                                .catch((err) =>
                                  setError(
                                    err instanceof Error
                                      ? err.message
                                      : 'Error descargando PDF.',
                                  ),
                                )
                            }
                          >
                            <FileText className="h-4 w-4" />
                          </Button>
                          {q.status === 'converted' ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              title="Descargar Comprobante Interno PDF"
                              onClick={() =>
                                void quoteService
                                  .downloadDocument(q.id, q.quote_number, 'receipt')
                                  .catch((err) =>
                                    setError(
                                      err instanceof Error
                                        ? err.message
                                        : 'Error descargando comprobante.',
                                    ),
                                  )
                              }
                            >
                              <Download className="h-4 w-4 text-emerald-700" />
                            </Button>
                          ) : (
                            (q.status === 'draft' || q.status === 'sent') && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                title="Abrir para confirmar venta"
                                onClick={() => setSelectedQuoteId(q.id)}
                              >
                                <CheckCircle2 className="h-4 w-4 text-blue-700" />
                              </Button>
                            )
                          )}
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

      <CreateQuoteModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onCreated={() => void loadQuotes()}
      />

      <QuoteDetailModal
        quoteId={selectedQuoteId}
        onClose={() => setSelectedQuoteId(null)}
        onUpdated={() => void loadQuotes()}
      />
    </div>
  );
}