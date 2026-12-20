import { z } from 'zod';

const envSchema = z.object({
  VITE_SUPABASE_URL: z.string().url('VITE_SUPABASE_URL debe ser una URL valida'),
  VITE_SUPABASE_ANON_KEY: z.string().min(20, 'VITE_SUPABASE_ANON_KEY es obligatoria'),
  VITE_API_URL: z.string().url('VITE_API_URL debe ser una URL valida'),
});

const parsed = envSchema.safeParse({
  VITE_SUPABASE_URL: import.meta.env.VITE_SUPABASE_URL,
  VITE_SUPABASE_ANON_KEY: import.meta.env.VITE_SUPABASE_ANON_KEY,
  VITE_API_URL: import.meta.env.VITE_API_URL,
});

if (!parsed.success) {
  console.error('Error en variables de entorno (.env):', parsed.error.flatten().fieldErrors);
  throw new Error('Configuracion de entorno invalida en frontend/.env');
}

export const env = parsed.data;