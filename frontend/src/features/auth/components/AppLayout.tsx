import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import {
  Boxes,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/features/auth/context/AuthContext';
import { formatDocument } from '@/shared/lib/formatters';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { cn } from '@/shared/ui/cn';

const navItems = [
  { to: '/', label: 'Resumen', icon: LayoutDashboard, end: true },
  { to: '/products', label: 'Productos y Kardex', icon: Package, end: false },
  { to: '/customers', label: 'Clientes', icon: Users, end: false },
  { to: '/quotes', label: 'Cotizaciones y Ventas', icon: FileText, end: false },
];

export function AppLayout() {
  const { profile, business, signOut } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50 lg:flex">
      {/* Barra superior movil */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
        <div className="flex items-center gap-2">
          <Boxes className="h-6 w-6 text-blue-700" />
          <span className="font-bold text-slate-900">{business?.name ?? 'KardexPyme'}</span>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
          aria-label="Abrir menu"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </header>

      {/* Sidebar */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform lg:static lg:translate-x-0',
          mobileOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="border-b border-slate-100 p-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-700 text-white">
              <Boxes className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-900">{business?.name}</p>
              <p className="truncate text-xs text-slate-500">
                {business
                  ? `${formatDocument(business.doc_type, business.doc_number, business.dv)} · ${business.city}`
                  : ''}
              </p>
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-blue-50 text-blue-700'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                  )
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t border-slate-100 p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-slate-900">{profile?.full_name}</p>
              <p className="text-xs text-slate-500">Sesión activa</p>
            </div>
            <Badge variant={profile?.role === 'admin' ? 'info' : 'neutral'}>
              {profile?.role === 'admin' ? 'Admin' : 'Vendedor'}
            </Badge>
          </div>
          <Button variant="outline" size="sm" className="w-full" onClick={() => void signOut()}>
            <LogOut className="h-4 w-4" />
            Cerrar sesion
          </Button>
        </div>
      </aside>

      {/* Contenido principal */}
      <main className="flex-1 p-4 sm:p-6 lg:p-8">
        <div className="mx-auto max-w-6xl">
          <Outlet />
        </div>
      </main>
    </div>
  );
}