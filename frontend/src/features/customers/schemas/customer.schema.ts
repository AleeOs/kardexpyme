import { z } from 'zod';

export const customerSchema = z
  .object({
    doc_type: z.enum(['CC', 'NIT', 'CE', 'PPT', 'PASAPORTE']),
    doc_number: z
      .string()
      .trim()
      .min(5, 'Minimo 5 caracteres')
      .max(20, 'Maximo 20 caracteres'),
    dv: z
      .string()
      .trim()
      .refine((v) => v === '' || /^[0-9]$/.test(v), 'El DV debe ser un digito entre 0 y 9'),
    full_name: z
      .string()
      .trim()
      .min(2, 'Minimo 2 caracteres')
      .max(150, 'Maximo 150 caracteres'),
    phone: z
      .string()
      .trim()
      .refine(
        (v) => v === '' || /^(57)?3\d{9}$/.test(v.replace(/\s+/g, '')),
        'Ingresa un celular colombiano valido (ej. 3001234567)',
      ),
    email: z
      .string()
      .trim()
      .refine((v) => v === '' || z.string().email().safeParse(v).success, 'Correo invalido'),
    city: z.string().trim().max(80, 'Maximo 80 caracteres'),
  })
  .superRefine((data, ctx) => {
    if (data.doc_type !== 'NIT' && data.dv !== '') {
      ctx.addIssue({
        code: 'custom',
        path: ['dv'],
        message: 'Solo el NIT lleva digito de verificacion',
      });
    }
  });

export type CustomerFormValues = z.infer<typeof customerSchema>;

export function normalizeColombianPhone(raw: string): string | null {
  const digits = raw.replace(/\s+/g, '');
  if (!digits) return null;
  return digits.startsWith('57') ? digits : `57${digits}`;
}