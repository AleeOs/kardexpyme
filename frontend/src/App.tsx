import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/features/auth/context/AuthContext';
import { ProtectedRoute } from '@/features/auth/components/ProtectedRoute';
import { LoginPage } from '@/features/auth/pages/LoginPage';
import { AppLayout } from '@/shared/components/AppLayout';
import { formatCOP } from '@/shared/lib/formatters';

function PlaceholderHome() {
  const { business, profile } = useAuth();
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
      <h2 className="text-lg font-bold text-slate-900">
        Bienvenido, {profile?.full_name}
      </h2>
      <p className="mt-1 text-sm text-slate-600">
        Negocio conectado: <strong>{business?.name}</strong> ({business?.city}, {business?.department}) · IVA por defecto: {business?.default_tax_rate}% · Ejemplo moneda: {formatCOP(125000)}.
      </p>
    </div>
  );
}

function ComingSoon({ title }: { title: string }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-600">
      Modulo <strong>{title}</strong> listo para implementar en el siguiente paso.
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />

          <Route element={<ProtectedRoute />}>
            <Route element={<AppLayout />}>
              <Route path="/" element={<PlaceholderHome />} />
              <Route path="/products" element={<ComingSoon title="Productos y Kardex" />} />
              <Route path="/customers" element={<ComingSoon title="Clientes" />} />
              <Route path="/quotes" element={<ComingSoon title="Cotizaciones y Ventas" />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}