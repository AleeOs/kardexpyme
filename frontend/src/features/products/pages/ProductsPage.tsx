import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  History,
  Pencil,
  Plus,
  Power,
  Search,
} from 'lucide-react';
import { useAuth } from '@/features/auth/context/AuthContext';
import { KardexHistoryModal } from '@/features/products/components/KardexHistoryModal';
import { ProductFormModal } from '@/features/products/components/ProductFormModal';
import { StockAdjustModal } from '@/features/products/components/StockAdjustModal';
import { productService } from '@/features/products/services/product.service';
import type { Product } from '@/features/products/types';
import { formatCOP } from '@/shared/lib/formatters';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';

export function ProductsPage() {
  const { profile, business } = useAuth();
  const isAdmin = profile?.role === 'admin';

  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [onlyLowStock, setOnlyLowStock] = useState(false);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [adjustingProduct, setAdjustingProduct] = useState<Product | null>(null);
  const [historyProduct, setHistoryProduct] = useState<Product | null>(null);

  const loadProducts = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const list = await productService.listAll();
      setProducts(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando el catalogo.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  const filteredProducts = useMemo(() => {
    const term = search.trim().toLowerCase();
    return products.filter((prod) => {
      if (onlyLowStock && (!prod.is_active || prod.stock > prod.min_stock)) {
        return false;
      }
      if (!term) return true;
      return (
        prod.sku.toLowerCase().includes(term) ||
        prod.name.toLowerCase().includes(term) ||
        prod.category.toLowerCase().includes(term)
      );
    });
  }, [products, search, onlyLowStock]);

  const handleToggleActive = async (prod: Product) => {
    try {
      await productService.toggleActive(prod.id, !prod.is_active);
      await loadProducts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cambiar el estado.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Productos y Kardex</h1>
          <p className="text-sm text-slate-500">
            Control de existencias auditado, precios en COP e IVA por referencia.
          </p>
        </div>
        {isAdmin && (
          <Button
            onClick={() => {
              setEditingProduct(null);
              setIsFormOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Nuevo producto
          </Button>
        )}
      </div>

      {/* Filtros */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por SKU, nombre o categoria..."
            className="h-10 w-full rounded-lg border border-slate-300 bg-white pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={onlyLowStock}
            onChange={(e) => setOnlyLowStock(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-blue-700"
          />
          Solo stock bajo
        </label>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Tabla responsive */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        {isLoading ? (
          <p className="p-8 text-center text-sm text-slate-500">Cargando productos...</p>
        ) : filteredProducts.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">
            No se encontraron productos con los filtros actuales.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">SKU / Producto</th>
                  <th className="px-4 py-3">Categoria</th>
                  <th className="px-4 py-3 text-right">Precio Venta</th>
                  <th className="px-4 py-3 text-right">IVA</th>
                  <th className="px-4 py-3 text-right">Stock</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredProducts.map((prod) => {
                  const isLow = prod.is_active && prod.stock <= prod.min_stock;
                  return (
                    <tr key={prod.id} className={prod.is_active ? '' : 'bg-slate-50/70 opacity-65'}>
                      <td className="px-4 py-3">
                        <p className="font-mono text-xs font-semibold text-blue-700">{prod.sku}</p>
                        <p className="font-medium text-slate-900">{prod.name}</p>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{prod.category}</td>
                      <td className="px-4 py-3 text-right font-medium text-slate-900">
                        {formatCOP(prod.sale_price)}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-600">{prod.tax_rate}%</td>
                      <td className="px-4 py-3 text-right">
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            isLow ? 'text-amber-700' : 'text-slate-900'
                          }`}
                        >
                          {isLow && <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />}
                          {prod.stock}
                        </span>
                        <span className="block text-[11px] text-slate-400">
                          min. {prod.min_stock}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={prod.is_active ? 'success' : 'neutral'}>
                          {prod.is_active ? 'Activo' : 'Inactivo'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            title="Ver historial de Kardex"
                            onClick={() => setHistoryProduct(prod)}
                          >
                            <History className="h-4 w-4" />
                          </Button>
                          {isAdmin && (
                            <>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                title="Ajustar o ingresar stock"
                                onClick={() => setAdjustingProduct(prod)}
                              >
                                <ArrowUpDown className="h-4 w-4" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                title="Editar producto"
                                onClick={() => {
                                  setEditingProduct(prod);
                                  setIsFormOpen(true);
                                }}
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                title={prod.is_active ? 'Desactivar' : 'Reactivar'}
                                onClick={() => void handleToggleActive(prod)}
                              >
                                <Power className="h-4 w-4" />
                              </Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {business && (
        <ProductFormModal
          isOpen={isFormOpen}
          businessId={business.id}
          defaultTaxRate={business.default_tax_rate}
          productToEdit={editingProduct}
          onClose={() => setIsFormOpen(false)}
          onSaved={() => void loadProducts()}
        />
      )}

      <StockAdjustModal
        product={adjustingProduct}
        onClose={() => setAdjustingProduct(null)}
        onAdjusted={() => void loadProducts()}
      />

      <KardexHistoryModal
        product={historyProduct}
        onClose={() => setHistoryProduct(null)}
      />
    </div>
  );
}