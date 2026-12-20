import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Boxes, LockKeyhole } from 'lucide-react';
import { useAuth } from '@/features/auth/context/AuthContext';
import { loginSchema, type LoginFormValues } from '@/features/auth/schemas/login.schema';
import { Button } from '@/shared/ui/Button';
import { Input } from '@/shared/ui/Input';

export function LoginPage() {
  const { session, profile, authError, signIn } = useAuth();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  });

  if (session && profile) {
    return <Navigate to="/" replace />;
  }

  const onSubmit = async (values: LoginFormValues) => {
    setSubmitError(null);
    try {
      await signIn(values.email, values.password);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'No fue posible iniciar sesion.');
    }
  };

  const displayError = submitError ?? authError;

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-700 text-white">
            <Boxes className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">KardexPyme</h1>
            <p className="text-xs text-slate-500">Inventario, cotizaciones y control interno</p>
          </div>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <Input
            label="Correo corporativo"
            type="email"
            placeholder="usuario@negocio.com"
            autoComplete="email"
            error={errors.email?.message}
            {...register('email')}
          />

          <Input
            label="Contrasena"
            type="password"
            placeholder="••••••••"
            autoComplete="current-password"
            error={errors.password?.message}
            {...register('password')}
          />

          {displayError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {displayError}
            </div>
          )}

          <Button type="submit" className="w-full" isLoading={isSubmitting}>
            <LockKeyhole className="h-4 w-4" />
            Ingresar al sistema
          </Button>
        </form>

        <p className="mt-6 text-center text-xs text-slate-400">
          Acceso restringido a personal autorizado del negocio.
        </p>
      </div>
    </div>
  );
}