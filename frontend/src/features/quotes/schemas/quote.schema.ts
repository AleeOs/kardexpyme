import { z } from 'zod';

const quantityField = z
  .number()
  .refine((val) => !Number.isNaN(val), 'Ingresa una cantidad valida')
  .int('Debe ser un entero')
  .min(1, 'Minimo 1 unidad')
  .max(10000, 'Maximo 10.000 unidades');

export const createQuoteSchema = z.object({
  customer_id: z.string().uuid('Selecciona un cliente valido'),
  valid_until: z
    .string()
    .refine((val) => {
      if (!val) return true;
      const today = new Date().toISOString().slice(0, 10);
      return val >= today;
    }, 'La fecha de vigencia no puede estar en el pasado'),
  notes: z.string().trim().max(500, 'Maximo 500 caracteres'),
  items: z
    .array(
      z.object({
        product_id: z.string().uuid('Selecciona un producto'),
        quantity: quantityField,
      }),
    )
    .min(1, 'Agrega al menos un producto')
    .refine((items) => {
      const ids = items.map((i) => i.product_id).filter(Boolean);
      return new Set(ids).size === ids.length;
    }, 'No repitas el mismo producto; suma la cantidad en una sola fila'),
});

export type CreateQuoteFormValues = z.infer<typeof createQuoteSchema>;