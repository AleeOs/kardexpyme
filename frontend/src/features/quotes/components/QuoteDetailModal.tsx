import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Download, FileText, MessageCircle } from 'lucide-react';
import { quoteService } from '@/features/quotes/services/quote.service';
import type { QuoteDetail, QuoteStatus } from '@/features/quotes/types';
import { formatCOP } from '@/shared/lib/formatters';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Modal } from '@/shared/ui/Modal';

const statusMeta: Record<
  QuoteStatus,
  { label: string; variant: 'neutral' | 'info' | 'success' | 'danger' }
> = {
  draft: { label: 'Borrador', variant: 'info' },
  sent: { label: 'Enviada', variant: 'neutral' },
  converted: { label: 'Venta confirmada', variant: 'success' },
  cancelled: { label: 'Anulada', variant: 'danger' },
};

interface QuoteDetailModalProps {
  quoteId: string | null;
  onClose: () => void;
  onUpdated: () => void;
}

export function QuoteDetailModal({ quoteId, onClose, onUpdated }: QuoteDetailModalProps) {
  const [detail, setDetail] = useState<QuoteDetail | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [downloadingKind, setDownloadingKind] = useState<'quote' | 'receipt' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadDetail = useCallback(async (id: string) => {
    setIsLoading(true);
    setError(null);
    try {
      setDetail(await quoteService.getDetail(id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar el detalle.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!quoteId) {
      setDetail(null);
      return;
    }
    void loadDetail(quoteId);
  }, [quoteId, loadDetail]);

  const handleConfirmSale = async () => {
    if (!detail) return;
    const confirmed = window.confirm(
      `¿Confirmar la cotizacion #${detail.quote_number} como venta? Esta accion descontara el stock de forma permanente en el Kardex.`,
    );
    if (!confirmed) return;

    setIsConfirming(true);
    setError(null);
    try {
      await quoteService.confirmSale(detail.id);
      await loadDetail(detail.id);
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo confirmar la venta.');
    } finally {
      setIsConfirming(false);
    }
  };

  const handleDownloadPdf = async (kind: 'quote' | 'receipt') => {
    if (!detail) return;
    setDownloadingKind(kind);
    setError(null);
    try {
      await quoteService.downloadDocument(detail.id, detail.quote_number, kind);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo descargar el PDF.');
    } finally {
      setDownloadingKind(null);
    }
  };

  return (
    <Modal
      isOpen={Boolean(quoteId)}
      title={detail ? `Cotizacion #${detail.quote_number}` : 'Detalle de cotizacion'}
      subtitle={detail ? `${detail.customer_name} · ${detail.customer_document}` : undefined}
      onClose={onClose}
    >
      {isLoading ? (
        <p className="py-8 text-center text-sm text-slate-500">Cargando documento...</p>
      ) : !detail ? (
        error && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
            {error}
          </div>
        )
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
            <div className="flex items-center gap-2">
              <span className="text-slate-500">Estado:</span>
              <Badge variant={statusMeta[detail.status].variant}>
                {statusMeta[detail.status].label}
              </Badge>
            </div>
            <span className="text-slate-500">
              Emitida: {new Date(detail.created_at).toLocaleDateString('es-CO')}
              {detail.valid_until ? ` · Vigente hasta: ${detail.valid_until}` : ''}
            </span>
          </div>

          {/* Items congelados */}
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 font-semibold uppercase text-slate-600">
                <tr>
                  <th className="px-3 py-2">Producto</th>
                  <th className="px-3 py-2 text-right">Cant.</th>
                  <th className="px-3 py-2 text-right">Unitario</th>
                  <th className="px-3 py-2 text-right">IVA</th>
                  <th className="px-3 py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {detail.items.map((item) => (
                  <tr key={item.sku}>
                    <td className="px-3 py-2">
                      <span className="font-mono font-semibold text-blue-700">{item.sku}</span>
                      <p className="text-slate-900">{item.name}</p>
                    </td>
                    <td className="px-3 py-2 text-right">{item.quantity}</td>
                    <td className="px-3 py-2 text-right">{formatCOP(item.unit_price)}</td>
                    <td className="px-3 py-2 text-right">{item.tax_rate}%</td>
                    <td className="px-3 py-2 text-right font-semibold text-slate-900">
                      {formatCOP(item.line_total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Totales */}
          <div className="space-y-1 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal:</span>
              <span>{formatCOP(detail.subtotal)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>IVA total:</span>
              <span>{formatCOP(detail.tax_total)}</span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-slate-900">
              <span>Total (COP):</span>
              <span>{formatCOP(detail.total)}</span>
            </div>
          </div>

          {detail.notes && (
            <p className="rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-600">
              <strong>Observaciones:</strong> {detail.notes}
            </p>
          )}

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          {/* Acciones del documento */}
          <div className="flex flex-wrap justify-end gap-2 pt-2">
            {detail.whatsapp_url && (
              <a
                href={detail.whatsapp_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 text-xs font-medium text-emerald-800 hover:bg-emerald-100"
              >
                <MessageCircle className="h-4 w-4" />
                WhatsApp
              </a>
            )}

            <Button
              type="button"
              variant="outline"
              size="sm"
              isLoading={downloadingKind === 'quote'}
              onClick={() => void handleDownloadPdf('quote')}
            >
              <FileText className="h-4 w-4" />
              PDF Cotizacion
            </Button>

            {detail.status === 'converted' && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                isLoading={downloadingKind === 'receipt'}
                onClick={() => void handleDownloadPdf('receipt')}
              >
                <Download className="h-4 w-4" />
                Comprobante PDF
              </Button>
            )}

            {(detail.status === 'draft' || detail.status === 'sent') && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                isLoading={isConfirming}
                onClick={() => void handleConfirmSale()}
              >
                <CheckCircle2 className="h-4 w-4" />
                Confirmar venta
              </Button>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}