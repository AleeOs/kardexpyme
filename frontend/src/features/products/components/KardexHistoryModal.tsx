import { useEffect, useState } from 'react';
import { productService } from '@/features/products/services/product.service';
import type { InventoryMovement, Product } from '@/features/products/types';
import { Badge } from '@/shared/ui/Badge';
import { Modal } from '@/shared/ui/Modal';

const movementLabels: Record<
  InventoryMovement['movement_type'],
  { label: string; variant: 'success' | 'info' | 'warning' | 'danger' }
> = {
  in: { label: 'Entrada', variant: 'success' },
  adjustment_in: { label: 'Ajuste +', variant: 'info' },
  out_sale: { label: 'Venta', variant: 'warning' },
  adjustment_out: { label: 'Ajuste -', variant: 'danger' },
};

export function KardexHistoryModal({
  product,
  onClose,
}: {
  product: Product | null;
  onClose: () => void;
}) {
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!product) return;
    setIsLoading(true);
    setError(null);
    productService
      .listMovements(product.id)
      .then(setMovements)
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Error cargando historial de kardex.'),
      )
      .finally(() => setIsLoading(false));
  }, [product]);

  if (!product) return null;

  return (
    <Modal
      isOpen={Boolean(product)}
      title={`Historial Kardex · ${product.sku}`}
      subtitle={`${product.name} · Existencia actual: ${product.stock}`}
      onClose={onClose}
    >
      {isLoading ? (
        <p className="py-8 text-center text-sm text-slate-500">Cargando movimientos...</p>
      ) : error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
          {error}
        </div>
      ) : movements.length === 0 ? (
        <p className="py-8 text-center text-sm text-slate-500">
          Este producto aun no tiene movimientos registrados.
        </p>
      ) : (
        <div className="space-y-2.5">
          {movements.map((mov) => {
            const meta = movementLabels[mov.movement_type];
            const isPositive = mov.movement_type === 'in' || mov.movement_type === 'adjustment_in';
            return (
              <div
                key={mov.id}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge variant={meta.variant}>{meta.label}</Badge>
                    <span className="font-bold text-slate-900">
                      {isPositive ? `+${mov.quantity}` : `-${mov.quantity}`} uds
                    </span>
                    <span className="text-slate-500">
                      ({mov.stock_before} → <strong>{mov.stock_after}</strong>)
                    </span>
                  </div>
                  <span className="text-slate-400">
                    {new Date(mov.created_at).toLocaleString('es-CO', {
                      dateStyle: 'short',
                      timeStyle: 'short',
                    })}
                  </span>
                </div>
                <p className="mt-1.5 text-slate-700">{mov.reason}</p>
                <p className="mt-1 text-[11px] text-slate-400">
                  Responsable: {mov.profiles?.full_name ?? 'Usuario del negocio'}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </Modal>
  );
}