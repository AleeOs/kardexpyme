import { z } from 'zod';

const numericField = z
  .number()
  .refine((val) => !Number.isNaN(val), 'Ingresa un valor numerico valido');

export const productSchema = z
  .object({
    sku: z
      .string()
      .trim()
      .min(1, 'El SKU es obligatorio')
      .max(40, 'Maximo 40 caracteres')
      .transform((val) => val.toUpperCase()),
    name: z
      .string()
      .trim()
      .min(2, 'Minimo 2 caracteres')
      .max(120, 'Maximo 120 caracteres'),
    category: z
      .string()
      .trim()
      .min(2, 'Minimo 2 caracteres')
      .max(60, 'Maximo 60 caracteres'),
    cost_price: numericField.min(0, 'El costo no puede ser negativo'),
    sale_price: numericField.min(0, 'El precio de venta no puede ser negativo'),
    tax_rate: z.enum(['0', '5', '19']),
    min_stock: numericField.int('Debe ser un entero').min(0, 'No puede ser negativo'),
    initial_stock: numericField.int('Debe ser un entero').min(0, 'No puede ser negativo'),
  })
  .refine((data) => data.sale_price >= data.cost_price, {
    path: ['sale_price'],
    message: 'El precio de venta deberia ser mayor o igual al costo',
  });

export type ProductFormValues = z.infer<typeof productSchema>;

export const stockAdjustSchema = z.object({
  movement_type: z.enum(['in', 'adjustment_in', 'adjustment_out']),
  quantity: numericField.int('Debe ser un entero').min(1, 'La cantidad minima es 1'),
  reason: z
    .string()
    .trim()
    .min(3, 'Escribe un motivo de al menos 3 caracteres')
    .max(250, 'Maximo 250 caracteres'),
});

export type StockAdjustFormValues = z.infer<typeof stockAdjustSchema>;