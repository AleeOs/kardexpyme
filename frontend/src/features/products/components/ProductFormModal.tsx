import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { productSchema, type ProductFormValues } from '@/features/products/schemas/product.schema';
import { productService } from '@/features/products/services/product.service';
import type { Product, TaxRate } from '@/features/products/types';
import { Button } from '@/shared/ui/Button';
import { Input } from '@/shared/ui/Input';
import { Modal } from '@/shared/ui/Modal';
import { Select } from '@/shared/ui/Select';

interface ProductFormModalProps {
  isOpen: boolean;
  businessId: string;
  defaultTaxRate: number;
  productToEdit: Product | null;
  onClose: () => void;
  onSaved: () => void;
}

export function ProductFormModal({
  isOpen,
  businessId,
  defaultTaxRate,
  productToEdit,
  onClose,
  onSaved,
}: ProductFormModalProps) {
  const [serverError, setServerError] = useState<string | null>(null);
  const isEditing = productToEdit !== null;

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ProductFormValues>({
    resolver: zodResolver(productSchema),
  });

  useEffect(() => {
    if (!isOpen) return;
    setServerError(null);
    if (productToEdit) {
      reset({
        sku: productToEdit.sku,
        name: productToEdit.name,
        category: productToEdit.category,
        cost_price: Number(productToEdit.cost_price),
        sale_price: Number(productToEdit.sale_price),
        tax_rate: String(productToEdit.tax_rate) as '0' | '5' | '19',
        min_stock: productToEdit.min_stock,
        initial_stock: 0,
      });
    } else {
      const normalizedTax = [0, 5, 19].includes(defaultTaxRate) ? String(defaultTaxRate) : '19';
      reset({
        sku: '',
        name: '',
        category: 'General',
        cost_price: 0,
        sale_price: 0,
        tax_rate: normalizedTax as '0' | '5' | '19',
        min_stock: 5,
        initial_stock: 0,
      });
    }
  }, [isOpen, productToEdit, defaultTaxRate, reset]);

  const onSubmit = async (values: ProductFormValues) => {
    setServerError(null);
    try {
      const payload = {
        sku: values.sku,
        name: values.name,
        category: values.category,
        cost_price: values.cost_price,
        sale_price: values.sale_price,
        tax_rate: Number(values.tax_rate) as TaxRate,
        min_stock: values.min_stock,
      };
      if (productToEdit) {
        await productService.update(productToEdit.id, payload);
      } else {
        await productService.create(businessId, {
          ...payload,
          initial_stock: values.initial_stock,
        });
      }
      onSaved();
      onClose();
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'No se pudo guardar el producto.');
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      title={isEditing ? 'Editar producto' : 'Nuevo producto'}
      subtitle="Precios en COP e IVA parametrizado segun normativa colombiana."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Codigo SKU *"
            placeholder="EJ: MART-01"
            error={errors.sku?.message}
            {...register('sku')}
          />
          <Input
            label="Categoria *"
            placeholder="Herramientas"
            error={errors.category?.message}
            {...register('category')}
          />
        </div>

        <Input
          label="Nombre del producto *"
          placeholder="Martillo carpintero mango madera"
          error={errors.name?.message}
          {...register('name')}
        />

        <div className="grid gap-4 sm:grid-cols-3">
          <Input
            label="Costo (COP) *"
            type="number"
            min={0}
            step="100"
            error={errors.cost_price?.message}
            {...register('cost_price', { valueAsNumber: true })}
          />
          <Input
            label="Precio venta (COP) *"
            type="number"
            min={0}
            step="100"
            error={errors.sale_price?.message}
            {...register('sale_price', { valueAsNumber: true })}
          />
          <Select label="Tarifa IVA *" error={errors.tax_rate?.message} {...register('tax_rate')}>
            <option value="0">0% (Exento / Excluido)</option>
            <option value="5">5% (Tarifa reducida)</option>
            <option value="19">19% (Tarifa general)</option>
          </Select>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Stock minimo de alerta *"
            type="number"
            min={0}
            error={errors.min_stock?.message}
            {...register('min_stock', { valueAsNumber: true })}
          />
          {!isEditing && (
            <Input
              label="Stock inicial (opcional)"
              type="number"
              min={0}
              error={errors.initial_stock?.message}
              {...register('initial_stock', { valueAsNumber: true })}
            />
          )}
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
            {isEditing ? 'Guardar cambios' : 'Crear producto'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}