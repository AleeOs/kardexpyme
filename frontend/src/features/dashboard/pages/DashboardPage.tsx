import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CircleDollarSign,
  FileText,
  Package,
  Users,
} from 'lucide-react';
import { useAuth } from '@/features/auth/context/AuthContext';
import {
  dashboardService,
  type DashboardSnapshot,
} from '@/features/dashboard/services/dashboard.service';
import { formatCOP } from '@/shared/lib/formatters';
import { Badge } from '@/shared/ui/Badge';

export function DashboardPage() {
  const { business, profile } = useAuth();
  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    dashboardService
      .getSnapshot()
      .then(setSnapshot)
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'No se pudo cargar el resumen.'),
      )
      .finally(() => setIsLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">
          Hola, {profile?.full_name}
        </h1>
        <p className="text-sm text-slate-500">
          Resumen operativo de <strong>{business?.name}</strong> ({business?.city},{' '}
          {business?.department}).
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Tarjetas KPI */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium uppercase">Ventas del mes</span>
            <CircleDollarSign className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {isLoading ? '...' : formatCOP(snapshot?.monthlySalesTotal ?? 0)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {snapshot?.monthlySalesCount ?? 0} comprobante(s) confirmado(s)
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium uppercase">Cotizaciones abiertas</span>
            <FileText className="h-4 w-4 text-blue-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {isLoading ? '...' : snapshot?.openQuotesCount ?? 0}
          </p>
          <Link
            to="/quotes"
            className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
          >
            Ir a cotizaciones <ArrowRight className="h-3 w-3" />
          </Link>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium uppercase">Catalogo activo</span>
            <Package className="h-4 w-4 text-indigo-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {isLoading ? '...' : snapshot?.activeProductsCount ?? 0}
          </p>
          <Link
            to="/products"
            className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
          >
            Gestionar inventario <ArrowRight className="h-3 w-3" />
          </Link>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium uppercase">Clientes activos</span>
            <Users className="h-4 w-4 text-slate-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {isLoading ? '...' : snapshot?.activeCustomersCount ?? 0}
          </p>
          <Link
            to="/customers"
            className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
          >
            Ver directorio <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      </div>

      {/* Alertas de stock bajo */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-amber-600" />
            <h2 className="text-base font-bold text-slate-900">Alertas de stock bajo</h2>
          </div>
          <Badge variant={(snapshot?.lowStockProducts.length ?? 0) > 0 ? 'warning' : 'success'}>
            {snapshot?.lowStockProducts.length ?? 0} alerta(s)
          </Badge>
        </div>

        {isLoading ? (
          <p className="text-sm text-slate-500">Analizando inventario...</p>
        ) : (snapshot?.lowStockProducts.length ?? 0) === 0 ? (
          <p className="text-sm text-slate-500">
            Todo el catalogo activo esta por encima del stock minimo configurado.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {snapshot?.lowStockProducts.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
              >
                <div>
                  <span className="font-mono text-xs font-semibold text-blue-700">{item.sku}</span>
                  <span className="ml-2 font-medium text-slate-900">{item.name}</span>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <span className="font-semibold text-amber-700">
                    Disponible: {item.stock} (min. {item.min_stock})
                  </span>
                  <Link to="/products" className="font-medium text-blue-700 hover:underline">
                    Reponer
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}