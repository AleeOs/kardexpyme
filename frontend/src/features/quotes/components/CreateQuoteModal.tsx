import { useEffect, useMemo, useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, Trash2 } from 'lucide-react';
import { customerService } from '@/features/customers/services/customer.service';
import type { Customer } from '@/features/customers/types';
import { productService } from '@/features/products/services/product.service';
import type { Product } from '@/features/products/types';
import {
  createQuoteSchema,
  type CreateQuoteFormValues,
} from '@/features/quotes/schemas/quote.schema';
import { quoteService } from '@/features/quotes/services/quote.service';
import { formatCOP, formatDocument } from '@/shared/lib/formatters';
import { Button } from '@/shared/ui/Button';
import { Input } from '@/shared/ui/Input';
import { Modal } from '@/shared/ui/Modal';
import { Select } from '@/shared/ui/Select';

interface CreateQuoteModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: () => void;
}

export function CreateQuoteModal({ isOpen, onClose, onCreated }: CreateQuoteModalProps) {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [isCatalogLoading, setIsCatalogLoading] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    control,
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CreateQuoteFormValues>({
    resolver: zodResolver(createQuoteSchema),
    defaultValues: {
      customer_id: '',
      valid_until: '',
      notes: '',
      items: [{ product_id: '', quantity: 1 }],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: 'items',
  });

  useEffect(() => {
    if (!isOpen) return;
    setServerError(null);
    reset({
      customer_id: '',
      valid_until: '',
      notes: '',
      items: [{ product_id: '', quantity: 1 }],
    });

    setIsCatalogLoading(true);
    Promise.all([customerService.listAll(), productService.listAll()])
      .then(([custList, prodList]) => {
        setCustomers(custList.filter((c) => c.is_active));
        setProducts(prodList.filter((p) => p.is_active));
      })
      .catch((err) =>
        setServerError(err instanceof Error ? err.message : 'Error cargando clientes o productos.'),
      )
      .finally(() => setIsCatalogLoading(false));
  }, [isOpen, reset]);

  const productMap = useMemo(() => {
    const map = new Map<string, Product>();
    for (const p of products) map.set(p.id, p);
    return map;
  }, [products]);

  const watchedItems = watch('items');

  const estimatedTotals = useMemo(() => {
    let subtotal = 0;
    let taxTotal = 0;
    for (const line of watchedItems ?? []) {
      const prod = productMap.get(line.product_id);
      const qty = Number(line.quantity);
      if (!prod || Number.isNaN(qty) || qty <= 0) continue;
      const lineSub = Math.round(Number(prod.sale_price) * qty);
      const lineTax = Math.round(lineSub * (Number(prod.tax_rate) / 100));
      subtotal += lineSub;
      taxTotal += lineTax;
    }
    return {
      subtotal,
      taxTotal,
      total: subtotal + taxTotal,
    };
  }, [watchedItems, productMap]);

  const onSubmit = async (values: CreateQuoteFormValues) => {
    setServerError(null);
    try {
      await quoteService.create({
        customer_id: values.customer_id,
        items: values.items.map((item) => ({
          product_id: item.product_id,
          quantity: item.quantity,
        })),
        notes: values.notes ? values.notes : null,
        valid_until: values.valid_until ? values.valid_until : null,
      });
      onCreated();
      onClose();
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'No se pudo crear la cotizacion.');
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      title="Nueva cotizacion"
      subtitle="Los precios, IVA y consecutivo oficiales los liquida el servidor."
      onClose={onClose}
    >
      {isCatalogLoading ? (
        <p className="py-8 text-center text-sm text-slate-500">Cargando clientes y productos...</p>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <Select
            label="Cliente *"
            error={errors.customer_id?.message}
            {...register('customer_id')}
          >
            <option value="">Selecciona un cliente activo...</option>
            {customers.map((cust) => (
              <option key={cust.id} value={cust.id}>
                {cust.full_name} ({formatDocument(cust.doc_type, cust.doc_number, cust.dv)})
              </option>
            ))}
          </Select>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-700">Productos *</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => append({ product_id: '', quantity: 1 })}
              >
                <Plus className="h-3.5 w-3.5" />
                Agregar linea
              </Button>
            </div>

            {fields.map((field, index) => {
              const currentLine = watchedItems?.[index];
              const selectedProd = currentLine?.product_id
                ? productMap.get(currentLine.product_id)
                : undefined;
              const exceedsStock =
                selectedProd !== undefined &&
                !Number.isNaN(currentLine?.quantity) &&
                currentLine.quantity > selectedProd.stock;

              return (
                <div
                  key={field.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2"
                >
                  <div className="grid gap-2 sm:grid-cols-[1fr_96px_36px] sm:items-start">
                    <Select
                      aria-label={`Producto linea ${index + 1}`}
                      error={errors.items?.[index]?.product_id?.message}
                      {...register(`items.${index}.product_id`)}
                    >
                      <option value="">Selecciona producto...</option>
                      {products.map((prod) => (
                        <option key={prod.id} value={prod.id}>
                          [{prod.sku}] {prod.name} · {formatCOP(prod.sale_price)} (Stock: {prod.stock})
                        </option>
                      ))}
                    </Select>

                    <Input
                      type="number"
                      min={1}
                      aria-label={`Cantidad linea ${index + 1}`}
                      error={errors.items?.[index]?.quantity?.message}
                      {...register(`items.${index}.quantity`, { valueAsNumber: true })}
                    />

                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={fields.length === 1}
                      onClick={() => remove(index)}
                      title="Quitar linea"
                      className="h-10 px-2 text-slate-500 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>

                  {selectedProd && (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span>
                        Unitario: {formatCOP(selectedProd.sale_price)} · IVA {selectedProd.tax_rate}%
                      </span>
                      {exceedsStock && (
                        <span className="font-medium text-amber-700">
                          Aviso: supera stock actual ({selectedProd.stock} uds)
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {errors.items?.root?.message && (
              <p className="text-xs text-red-600">{errors.items.root.message}</p>
            )}
            {typeof errors.items?.message === 'string' && (
              <p className="text-xs text-red-600">{errors.items.message}</p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Valida hasta (opcional)"
              type="date"
              error={errors.valid_until?.message}
              {...register('valid_until')}
            />
            <Input
              label="Observaciones (opcional)"
              placeholder="Ej: Entrega en obra o pago contra entrega"
              error={errors.notes?.message}
              {...register('notes')}
            />
          </div>

          {/* Resumen estimado */}
          <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-3.5 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal estimado:</span>
              <span>{formatCOP(estimatedTotals.subtotal)}</span>
            </div>
            <div className="mt-1 flex justify-between text-slate-600">
              <span>IVA estimado:</span>
              <span>{formatCOP(estimatedTotals.taxTotal)}</span>
            </div>
            <div className="mt-2 flex justify-between border-t border-blue-200/70 pt-2 text-sm font-bold text-slate-900">
              <span>Total estimado (COP):</span>
              <span>{formatCOP(estimatedTotals.total)}</span>
            </div>
          </div>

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
              Generar cotizacion
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}