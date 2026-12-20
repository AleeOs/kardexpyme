import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  stockAdjustSchema,
  type StockAdjustFormValues,
} from '@/features/products/schemas/product.schema';
import { productService } from '@/features/products/services/product.service';
import type { Product } from '@/features/products/types';
import { Button } from '@/shared/ui/Button';
import { Input } from '@/shared/ui/Input';
import { Modal } from '@/shared/ui/Modal';
import { Select } from '@/shared/ui/Select';

interface StockAdjustModalProps {
  product: Product | null;
  onClose: () => void;
  onAdjusted: () => void;
}

export function StockAdjustModal({ product, onClose, onAdjusted }: StockAdjustModalProps) {
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<StockAdjustFormValues>({
    resolver: zodResolver(stockAdjustSchema),
  });

  useEffect(() => {
    if (!product) return;
    setServerError(null);
    reset({
      movement_type: 'in',
      quantity: 1,
      reason: '',
    });
  }, [product, reset]);

  if (!product) return null;

  const onSubmit = async (values: StockAdjustFormValues) => {
    setServerError(null);
    try {
      await productService.adjustStock(
        product.id,
        values.movement_type,
        values.quantity,
        values.reason,
      );
      onAdjusted();
      onClose();
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'No se pudo registrar el movimiento.');
    }
  };

  return (
    <Modal
      isOpen={Boolean(product)}
      title={`Movimiento de Kardex · ${product.sku}`}
      subtitle={`${product.name} · Stock actual: ${product.stock} unidades`}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Select
          label="Tipo de movimiento *"
          error={errors.movement_type?.message}
          {...register('movement_type')}
        >
          <option value="in">Entrada de mercancia (Compra / Reposicion)</option>
          <option value="adjustment_in">Ajuste positivo (Sobrante en conteo)</option>
          <option value="adjustment_out">Ajuste negativo (Merma, dano o perdida)</option>
        </Select>

        <Input
          label="Cantidad *"
          type="number"
          min={1}
          error={errors.quantity?.message}
          {...register('quantity', { valueAsNumber: true })}
        />

        <Input
          label="Motivo o soporte *"
          placeholder="Ej: Compra proveedor factura #452"
          error={errors.reason?.message}
          {...register('reason')}
        />

        {serverError && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {serverError}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" isLoading={isSubmitting}>
            Registrar en Kardex
          </Button>
        </div>
      </form>
    </Modal>
  );
}