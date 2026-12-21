# KardexPyme — Sistema de Inventario, Cotizaciones y Comprobantes Internos

Plataforma web full-stack diseñada para pequeñas y medianas empresas en Colombia. Permite gestionar catálogo de productos con trazabilidad de kardex, directorio de clientes (`CC`, `NIT` con dígito de verificación, `CE`, `PPT`), emisión de cotizaciones en PDF, envío rápido por WhatsApp (`+57`), conversión atómica a comprobante interno de venta y exportación de reportes financieros a Excel.

> **Nota legal (Colombia):** Los comprobantes generados son documentos internos de control comercial y **no reemplazan** la facturación electrónica validada ante la DIAN.

## Arquitectura y Stack Tecnológico

```text
┌─────────────────────────┐      HTTPS / JWT       ┌──────────────────────────────┐
│   Frontend (SPA)        │ ─────────────────────► │   Backend API (FastAPI)      │
│   React 19 + TypeScript │                        │   Clean Architecture + SOLID │
│   Vite + Tailwind v4    │ ◄───────────────────── │   PDF (fpdf2) + XLSX         │
└───────────┬─────────────┘   PDF / Excel / JSON   └──────────────┬───────────────┘
            │                                                     │
            │ Supabase JS (Auth + RLS)                            │ RPC / PostgREST (JWT)
            ▼                                                     ▼
┌─────────────────────────────────────────────────────────────────────────────────┐
│                     Supabase (PostgreSQL + Auth + RLS)                          │
│   8 tablas multi-tenant · Triggers anti-escalada · RPCs transaccionales         │
└─────────────────────────────────────────────────────────────────────────────────┘
```

### Decisiones de Ingeniería y Buenas Prácticas
- **Backend en capas (`core`, `domain`, `application`, `infrastructure`, `api`):** separación estricta entre reglas de negocio, casos de uso, adaptadores de base de datos y exportadores.
- **POO, SOLID y Patrones de Diseño:**
  - *Repository Pattern* + *Dependency Inversion* (`Protocol` + `Depends`) que permite ejecutar pruebas unitarias en memoria sin dependencias externas.
  - *Strategy + Factory* (`ExporterFactory`) para generar documentos PDF y Excel extensibles a nuevos formatos.
  - *DTOs estrictos* (`Pydantic` con `extra="forbid"` y `Zod` en frontend).
- **Frontend modular por *features*:** `auth`, `dashboard`, `products`, `customers` y `quotes` con formularios validados y diseño responsive.

## Seguridad Implementada (Defense in Depth)
1. **Cero confianza en totales del cliente:** precios unitarios, tarifas de IVA (`0%`, `5%`, `19%`) y consecutivos se liquidan exclusivamente en PostgreSQL (`create_quote`).
2. **Inventario atómico sin condiciones de carrera:** `confirm_quote_sale` bloquea filas con `FOR UPDATE` en orden determinístico y registra cada salida en `inventory_movements`.
3. **Aislamiento *multi-tenant* y RBAC:** Row Level Security (RLS) en las 8 tablas, permisos `GRANT` de mínimo privilegio, claves foráneas compuestas `(id, business_id)` y triggers que impiden escalada de rol o edición directa de stock.
4. **Auditoría inmutable:** registro automático en `audit_logs` para cotizaciones, ventas, ajustes de kardex y cambios de precio.
5. **Protección de red y archivos:** *Sliding-window rate limiting* en FastAPI, cabeceras CSP/`X-Frame-Options`, CORS estricto y sanitización contra *Formula Injection* en reportes `.xlsx`.

## Instalación Local

### 1. Base de datos (Supabase)
Ejecuta en orden en el **SQL Editor** de tu proyecto Supabase:
1. `supabase/migrations/001_initial_schema.sql`
2. `supabase/migrations/002_grant_authenticated_privileges.sql`
3. `supabase/migrations/003_audit_product_changes.sql`

### 2. Backend (FastAPI)
```bash
cd backend
python -m venv .venv
source .venv/bin/activate  # En Windows: .\.venv\Scripts\Activate.ps1
pip install -e ".[dev]"
cp .env.example .env       # Completa SUPABASE_URL y SUPABASE_ANON_KEY
pytest -v
uvicorn app.main:app --reload
```

### 3. Frontend (React + Vite)
```bash
cd frontend
npm install
cp .env.example .env       # Completa VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY y VITE_API_URL
npm run dev
```

## Demo en Vivo

* **Aplicación web:** https://kardexpyme.pages.dev
* **Usuario de prueba (rol Vendedor):** `vendedor@ejemplo.com`
* **Contraseña:** `Vendedor1234*`

> *(El backend en Render puede tardar ~50 segundos en responder la primera petición si estuvo inactivo por más de 15 minutos).*