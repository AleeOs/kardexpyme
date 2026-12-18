-- ============================================================================
-- KardexPyme - Migracion inicial (adaptada a Colombia)
-- Incluye: 8 tablas, constraints, claves multi-tenant, triggers de seguridad,
--          politicas RLS y 3 RPCs transaccionales (cotizar, vender, ajustar).
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. FUNCION UTILITARIA: actualizar columna updated_at automaticamente
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. TABLAS NUCLEO
-- ----------------------------------------------------------------------------

-- 2.1 Negocios (multi-tenant: permite escalar a varias PyMEs sin reescribir)
CREATE TABLE public.businesses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 120),
  doc_type text NOT NULL DEFAULT 'NIT'
    CHECK (doc_type IN ('NIT', 'CC', 'CE', 'PPT', 'PASAPORTE')),
  doc_number text NOT NULL CHECK (char_length(trim(doc_number)) BETWEEN 5 AND 20),
  dv smallint CHECK (dv IS NULL OR (dv BETWEEN 0 AND 9)),
  department text NOT NULL DEFAULT 'Cauca',
  city text NOT NULL DEFAULT 'Popayán',
  address text,
  phone text CHECK (phone IS NULL OR phone ~ '^57[0-9]{10}$'),
  email text CHECK (email IS NULL OR position('@' IN email) > 1),
  logo_url text,
  currency text NOT NULL DEFAULT 'COP' CHECK (currency = 'COP'),
  default_tax_rate numeric(5,2) NOT NULL DEFAULT 19.00
    CHECK (default_tax_rate IN (0, 5, 19)),
  next_quote_number integer NOT NULL DEFAULT 1 CHECK (next_quote_number >= 1),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_businesses_dv_only_nit CHECK (doc_type = 'NIT' OR dv IS NULL)
);

-- 2.2 Perfiles vinculados a Supabase Auth (roles: admin / vendedor)
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  full_name text NOT NULL CHECK (char_length(trim(full_name)) BETWEEN 2 AND 100),
  role text NOT NULL DEFAULT 'vendedor' CHECK (role IN ('admin', 'vendedor')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2.3 Productos (UNIQUE(id, business_id) impide cruces entre negocios)
CREATE TABLE public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  sku text NOT NULL CHECK (char_length(trim(sku)) BETWEEN 1 AND 40),
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 120),
  category text NOT NULL DEFAULT 'General'
    CHECK (char_length(trim(category)) BETWEEN 2 AND 60),
  cost_price numeric(14,2) NOT NULL DEFAULT 0 CHECK (cost_price >= 0),
  sale_price numeric(14,2) NOT NULL CHECK (sale_price >= 0),
  tax_rate numeric(5,2) NOT NULL DEFAULT 19.00 CHECK (tax_rate IN (0, 5, 19)),
  stock integer NOT NULL DEFAULT 0 CHECK (stock >= 0),
  min_stock integer NOT NULL DEFAULT 5 CHECK (min_stock >= 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_products_business_sku UNIQUE (business_id, sku),
  CONSTRAINT uq_products_id_business UNIQUE (id, business_id)
);

-- 2.4 Clientes (tipos de documento Colombia + WhatsApp +57)
CREATE TABLE public.customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  doc_type text NOT NULL
    CHECK (doc_type IN ('CC', 'NIT', 'CE', 'PPT', 'PASAPORTE')),
  doc_number text NOT NULL CHECK (char_length(trim(doc_number)) BETWEEN 5 AND 20),
  dv smallint CHECK (dv IS NULL OR (dv BETWEEN 0 AND 9)),
  full_name text NOT NULL CHECK (char_length(trim(full_name)) BETWEEN 2 AND 150),
  phone text CHECK (phone IS NULL OR phone ~ '^57[0-9]{10}$'),
  email text CHECK (email IS NULL OR position('@' IN email) > 1),
  city text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_customers_dv_only_nit CHECK (doc_type = 'NIT' OR dv IS NULL),
  CONSTRAINT uq_customers_business_doc UNIQUE (business_id, doc_type, doc_number),
  CONSTRAINT uq_customers_id_business UNIQUE (id, business_id)
);

-- 2.5 Cotizaciones / Comprobantes internos de venta
CREATE TABLE public.quotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  quote_number integer NOT NULL CHECK (quote_number >= 1),
  customer_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'sent', 'converted', 'cancelled')),
  subtotal numeric(14,2) NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  tax_total numeric(14,2) NOT NULL DEFAULT 0 CHECK (tax_total >= 0),
  total numeric(14,2) NOT NULL DEFAULT 0 CHECK (total >= 0),
  notes text,
  valid_until date,
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  converted_at timestamptz,
  converted_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_quotes_business_number UNIQUE (business_id, quote_number),
  CONSTRAINT uq_quotes_id_business UNIQUE (id, business_id),
  CONSTRAINT fk_quotes_customer
    FOREIGN KEY (customer_id, business_id)
    REFERENCES public.customers(id, business_id) ON DELETE RESTRICT,
  CONSTRAINT chk_quotes_total_math CHECK (total = subtotal + tax_total)
);

-- 2.6 Items de cotizacion (guardan snapshot de nombre, SKU, precio e IVA)
CREATE TABLE public.quote_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  quote_id uuid NOT NULL,
  product_id uuid NOT NULL,
  product_name_snapshot text NOT NULL,
  product_sku_snapshot text NOT NULL,
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_price numeric(14,2) NOT NULL CHECK (unit_price >= 0),
  tax_rate numeric(5,2) NOT NULL CHECK (tax_rate IN (0, 5, 19)),
  line_subtotal numeric(14,2) NOT NULL CHECK (line_subtotal >= 0),
  line_tax numeric(14,2) NOT NULL CHECK (line_tax >= 0),
  line_total numeric(14,2) NOT NULL CHECK (line_total >= 0),
  CONSTRAINT uq_quote_items_quote_product UNIQUE (quote_id, product_id),
  CONSTRAINT fk_quote_items_quote
    FOREIGN KEY (quote_id, business_id)
    REFERENCES public.quotes(id, business_id) ON DELETE CASCADE,
  CONSTRAINT fk_quote_items_product
    FOREIGN KEY (product_id, business_id)
    REFERENCES public.products(id, business_id) ON DELETE RESTRICT,
  CONSTRAINT chk_quote_items_math CHECK (line_total = line_subtotal + line_tax)
);

-- 2.7 Kardex / Movimientos de inventario (solo insercion: append-only)
CREATE TABLE public.inventory_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  product_id uuid NOT NULL,
  movement_type text NOT NULL
    CHECK (movement_type IN ('in', 'out_sale', 'adjustment_in', 'adjustment_out')),
  quantity integer NOT NULL CHECK (quantity > 0),
  stock_before integer NOT NULL CHECK (stock_before >= 0),
  stock_after integer NOT NULL CHECK (stock_after >= 0),
  reason text NOT NULL CHECK (char_length(trim(reason)) BETWEEN 3 AND 250),
  reference_quote_id uuid,
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_inv_mov_product
    FOREIGN KEY (product_id, business_id)
    REFERENCES public.products(id, business_id) ON DELETE RESTRICT,
  CONSTRAINT fk_inv_mov_quote
    FOREIGN KEY (reference_quote_id, business_id)
    REFERENCES public.quotes(id, business_id) ON DELETE RESTRICT
);

-- 2.8 Auditoria de acciones sensibles (solo visible para admin, append-only)
CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  actor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  action text NOT NULL CHECK (char_length(trim(action)) BETWEEN 3 AND 80),
  entity_type text NOT NULL
    CHECK (entity_type IN ('business', 'profile', 'product', 'customer', 'quote', 'inventory')),
  entity_id uuid,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 3. INDICES (rendimiento en filtros y politicas RLS)
-- ----------------------------------------------------------------------------
CREATE INDEX idx_profiles_business ON public.profiles(business_id);
CREATE INDEX idx_products_business_active ON public.products(business_id, is_active);
CREATE INDEX idx_customers_business_active ON public.customers(business_id, is_active);
CREATE INDEX idx_quotes_business_status ON public.quotes(business_id, status, created_at DESC);
CREATE INDEX idx_quote_items_quote ON public.quote_items(quote_id);
CREATE INDEX idx_inv_movements_product_date
  ON public.inventory_movements(business_id, product_id, created_at DESC);
CREATE INDEX idx_audit_logs_business_date
  ON public.audit_logs(business_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 4. TRIGGERS DE INTEGRIDAD Y SEGURIDAD
-- ----------------------------------------------------------------------------

-- 4.1 updated_at automatico
CREATE TRIGGER trg_businesses_updated_at
  BEFORE UPDATE ON public.businesses
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_products_updated_at
  BEFORE UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_customers_updated_at
  BEFORE UPDATE ON public.customers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_quotes_updated_at
  BEFORE UPDATE ON public.quotes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4.2 Impide que un usuario autenticado se suba a admin o cambie de negocio
CREATE OR REPLACE FUNCTION public.prevent_profile_privilege_escalation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF COALESCE(auth.role(), '') = 'authenticated' THEN
    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.business_id IS DISTINCT FROM OLD.business_id
       OR NEW.is_active IS DISTINCT FROM OLD.is_active THEN
      RAISE EXCEPTION 'No tienes permiso para modificar rol, negocio o estado activo.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_profiles_guard
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_profile_privilege_escalation();

-- 4.3 Impide alterar el stock sin pasar por los RPC auditados (kardex o venta)
CREATE OR REPLACE FUNCTION public.guard_product_mutations()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF COALESCE(auth.role(), '') = 'authenticated' THEN
    IF TG_OP = 'INSERT' AND NEW.stock <> 0 THEN
      RAISE EXCEPTION 'Crea el producto con stock 0 y carga inventario inicial con ajuste de kardex.';
    END IF;
    IF TG_OP = 'UPDATE' THEN
      IF NEW.business_id IS DISTINCT FROM OLD.business_id THEN
        RAISE EXCEPTION 'No se puede cambiar el negocio asignado a un producto.';
      END IF;
      IF NEW.stock IS DISTINCT FROM OLD.stock
         AND COALESCE(pg_catalog.current_setting('app.allow_stock_update', true), '') <> 'true' THEN
        RAISE EXCEPTION 'El stock solo se modifica mediante movimientos auditados (kardex o venta).';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_products_guard
  BEFORE INSERT OR UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.guard_product_mutations();

-- ----------------------------------------------------------------------------
-- 5. HELPERS RLS (SECURITY DEFINER evita recursion infinita en profiles)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_business_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p.business_id
  FROM public.profiles AS p
  WHERE p.id = auth.uid()
    AND p.is_active = true
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p.role
  FROM public.profiles AS p
  WHERE p.id = auth.uid()
    AND p.is_active = true
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.current_business_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_business_id() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.current_user_role() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_user_role() TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 6. ROW LEVEL SECURITY (RLS) EN TODAS LAS TABLAS
-- ----------------------------------------------------------------------------
ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quote_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- businesses
CREATE POLICY "businesses_select_own" ON public.businesses
  FOR SELECT TO authenticated
  USING (id = public.current_business_id());

CREATE POLICY "businesses_update_admin" ON public.businesses
  FOR UPDATE TO authenticated
  USING (id = public.current_business_id() AND public.current_user_role() = 'admin')
  WITH CHECK (id = public.current_business_id() AND public.current_user_role() = 'admin');

-- profiles (solo lectura del mismo negocio y edicion del propio nombre)
CREATE POLICY "profiles_select_same_business" ON public.profiles
  FOR SELECT TO authenticated
  USING (business_id = public.current_business_id());

CREATE POLICY "profiles_update_self" ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid() AND is_active = true)
  WITH CHECK (id = auth.uid() AND business_id = public.current_business_id());

-- products (todos ven; solo admin crea o edita; sin DELETE fisico)
CREATE POLICY "products_select_own_business" ON public.products
  FOR SELECT TO authenticated
  USING (business_id = public.current_business_id());

CREATE POLICY "products_insert_admin" ON public.products
  FOR INSERT TO authenticated
  WITH CHECK (
    business_id = public.current_business_id()
    AND public.current_user_role() = 'admin'
  );

CREATE POLICY "products_update_admin" ON public.products
  FOR UPDATE TO authenticated
  USING (
    business_id = public.current_business_id()
    AND public.current_user_role() = 'admin'
  )
  WITH CHECK (
    business_id = public.current_business_id()
    AND public.current_user_role() = 'admin'
  );

-- customers (admin y vendedor pueden leer, crear y editar; sin DELETE fisico)
CREATE POLICY "customers_select_own_business" ON public.customers
  FOR SELECT TO authenticated
  USING (business_id = public.current_business_id());

CREATE POLICY "customers_insert_own_business" ON public.customers
  FOR INSERT TO authenticated
  WITH CHECK (business_id = public.current_business_id());

CREATE POLICY "customers_update_own_business" ON public.customers
  FOR UPDATE TO authenticated
  USING (business_id = public.current_business_id())
  WITH CHECK (business_id = public.current_business_id());

-- quotes y quote_items (solo lectura directa; escritura solo por RPC)
CREATE POLICY "quotes_select_own_business" ON public.quotes
  FOR SELECT TO authenticated
  USING (business_id = public.current_business_id());

CREATE POLICY "quote_items_select_own_business" ON public.quote_items
  FOR SELECT TO authenticated
  USING (business_id = public.current_business_id());

-- inventory_movements (solo lectura; append-only por RPC)
CREATE POLICY "inv_movements_select_own_business" ON public.inventory_movements
  FOR SELECT TO authenticated
  USING (business_id = public.current_business_id());

-- audit_logs (solo admin puede leer; append-only por RPC)
CREATE POLICY "audit_logs_select_admin" ON public.audit_logs
  FOR SELECT TO authenticated
  USING (
    business_id = public.current_business_id()
    AND public.current_user_role() = 'admin'
  );

-- ----------------------------------------------------------------------------
-- 7. FUNCIONES RPC TRANSACCIONALES (logica critica segura en servidor)
-- ----------------------------------------------------------------------------

-- 7.1 Crear cotizacion calculando precios, IVA y consecutivo en PostgreSQL
CREATE OR REPLACE FUNCTION public.create_quote(
  p_customer_id uuid,
  p_items jsonb,
  p_notes text DEFAULT NULL,
  p_valid_until date DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor_id uuid := auth.uid();
  v_business_id uuid := public.current_business_id();
  v_quote_number integer;
  v_quote_id uuid;
  v_item jsonb;
  v_product_id uuid;
  v_qty integer;
  v_product record;
  v_line_subtotal numeric(14,2);
  v_line_tax numeric(14,2);
  v_line_total numeric(14,2);
  v_subtotal numeric(14,2) := 0;
  v_tax_total numeric(14,2) := 0;
  v_total numeric(14,2) := 0;
BEGIN
  IF v_actor_id IS NULL OR v_business_id IS NULL THEN
    RAISE EXCEPTION 'Sesion no valida o usuario inactivo.';
  END IF;

  IF p_items IS NULL
     OR pg_catalog.jsonb_typeof(p_items) <> 'array'
     OR pg_catalog.jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'La cotizacion debe incluir al menos un producto.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.customers AS c
    WHERE c.id = p_customer_id
      AND c.business_id = v_business_id
      AND c.is_active = true
  ) THEN
    RAISE EXCEPTION 'Cliente no encontrado o inactivo.';
  END IF;

  -- Bloqueo FOR UPDATE sobre el negocio para evitar consecutivos duplicados
  SELECT b.next_quote_number
  INTO v_quote_number
  FROM public.businesses AS b
  WHERE b.id = v_business_id
  FOR UPDATE;

  UPDATE public.businesses
  SET next_quote_number = v_quote_number + 1
  WHERE id = v_business_id;

  INSERT INTO public.quotes (
    business_id, quote_number, customer_id, status, notes, valid_until, created_by
  ) VALUES (
    v_business_id, v_quote_number, p_customer_id, 'draft',
    NULLIF(trim(p_notes), ''), p_valid_until, v_actor_id
  )
  RETURNING id INTO v_quote_id;

  FOR v_item IN SELECT value FROM pg_catalog.jsonb_array_elements(p_items) LOOP
    IF pg_catalog.jsonb_typeof(v_item) <> 'object'
       OR v_item->'product_id' IS NULL
       OR v_item->'quantity' IS NULL
       OR pg_catalog.jsonb_typeof(v_item->'product_id') <> 'string'
       OR pg_catalog.jsonb_typeof(v_item->'quantity') <> 'number'
       OR (v_item->>'quantity') !~ '^[1-9][0-9]*$' THEN
      RAISE EXCEPTION 'Formato invalido en los items (se requiere product_id y quantity entera positiva).';
    END IF;

    v_product_id := (v_item->>'product_id')::uuid;
    v_qty := (v_item->>'quantity')::integer;

    SELECT p.id, p.sku, p.name, p.sale_price, p.tax_rate
    INTO v_product
    FROM public.products AS p
    WHERE p.id = v_product_id
      AND p.business_id = v_business_id
      AND p.is_active = true;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Producto no encontrado o inactivo: %', v_product_id;
    END IF;

    v_line_subtotal := pg_catalog.round(v_product.sale_price * v_qty, 2);
    v_line_tax := pg_catalog.round(v_line_subtotal * (v_product.tax_rate / 100.0), 2);
    v_line_total := v_line_subtotal + v_line_tax;

    INSERT INTO public.quote_items (
      business_id, quote_id, product_id,
      product_name_snapshot, product_sku_snapshot,
      quantity, unit_price, tax_rate,
      line_subtotal, line_tax, line_total
    ) VALUES (
      v_business_id, v_quote_id, v_product.id,
      v_product.name, v_product.sku,
      v_qty, v_product.sale_price, v_product.tax_rate,
      v_line_subtotal, v_line_tax, v_line_total
    );

    v_subtotal := v_subtotal + v_line_subtotal;
    v_tax_total := v_tax_total + v_line_tax;
    v_total := v_total + v_line_total;
  END LOOP;

  UPDATE public.quotes
  SET subtotal = v_subtotal,
      tax_total = v_tax_total,
      total = v_total
  WHERE id = v_quote_id;

  INSERT INTO public.audit_logs (business_id, actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    v_business_id, v_actor_id, 'quote.created', 'quote', v_quote_id,
    pg_catalog.jsonb_build_object('quote_number', v_quote_number, 'total', v_total)
  );

  RETURN pg_catalog.jsonb_build_object(
    'id', v_quote_id,
    'quote_number', v_quote_number,
    'status', 'draft',
    'subtotal', v_subtotal,
    'tax_total', v_tax_total,
    'total', v_total
  );
END;
$$;

-- 7.2 Convertir cotizacion en venta descontando stock de forma atomica
CREATE OR REPLACE FUNCTION public.confirm_quote_sale(p_quote_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor_id uuid := auth.uid();
  v_business_id uuid := public.current_business_id();
  v_quote record;
  v_item record;
  v_product record;
  v_stock_after integer;
  v_items_count integer := 0;
BEGIN
  IF v_actor_id IS NULL OR v_business_id IS NULL THEN
    RAISE EXCEPTION 'Sesion no valida o usuario inactivo.';
  END IF;

  SELECT q.id, q.quote_number, q.status, q.total
  INTO v_quote
  FROM public.quotes AS q
  WHERE q.id = p_quote_id
    AND q.business_id = v_business_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Cotizacion no encontrada.';
  END IF;

  IF v_quote.status NOT IN ('draft', 'sent') THEN
    RAISE EXCEPTION 'Solo se pueden convertir cotizaciones en estado draft o sent (actual: %).', v_quote.status;
  END IF;

  PERFORM pg_catalog.set_config('app.allow_stock_update', 'true', true);

  -- ORDER BY product_id evita interbloqueos (deadlocks) en ventas concurrentes
  FOR v_item IN
    SELECT qi.product_id, qi.quantity, qi.product_name_snapshot
    FROM public.quote_items AS qi
    WHERE qi.quote_id = p_quote_id
      AND qi.business_id = v_business_id
    ORDER BY qi.product_id ASC
  LOOP
    v_items_count := v_items_count + 1;

    SELECT p.id, p.name, p.stock
    INTO v_product
    FROM public.products AS p
    WHERE p.id = v_item.product_id
      AND p.business_id = v_business_id
    FOR UPDATE;

    IF v_product.stock < v_item.quantity THEN
      RAISE EXCEPTION 'Stock insuficiente para "%". Disponible: %, solicitado: %.',
        v_product.name, v_product.stock, v_item.quantity;
    END IF;

    v_stock_after := v_product.stock - v_item.quantity;

    UPDATE public.products
    SET stock = v_stock_after
    WHERE id = v_product.id;

    INSERT INTO public.inventory_movements (
      business_id, product_id, movement_type, quantity,
      stock_before, stock_after, reason, reference_quote_id, created_by
    ) VALUES (
      v_business_id, v_product.id, 'out_sale', v_item.quantity,
      v_product.stock, v_stock_after,
      'Venta confirmada - Comprobante #' || v_quote.quote_number,
      v_quote.id, v_actor_id
    );
  END LOOP;

  PERFORM pg_catalog.set_config('app.allow_stock_update', 'false', true);

  IF v_items_count = 0 THEN
    RAISE EXCEPTION 'La cotizacion no contiene productos.';
  END IF;

  UPDATE public.quotes
  SET status = 'converted',
      converted_at = pg_catalog.now(),
      converted_by = v_actor_id
  WHERE id = v_quote.id;

  INSERT INTO public.audit_logs (business_id, actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    v_business_id, v_actor_id, 'quote.converted_to_sale', 'quote', v_quote.id,
    pg_catalog.jsonb_build_object('quote_number', v_quote.quote_number, 'total', v_quote.total)
  );

  RETURN pg_catalog.jsonb_build_object(
    'id', v_quote.id,
    'quote_number', v_quote.quote_number,
    'status', 'converted',
    'total', v_quote.total
  );
END;
$$;

-- 7.3 Ajuste o entrada de inventario (solo admin)
CREATE OR REPLACE FUNCTION public.adjust_stock(
  p_product_id uuid,
  p_movement_type text,
  p_quantity integer,
  p_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor_id uuid := auth.uid();
  v_business_id uuid := public.current_business_id();
  v_role text := public.current_user_role();
  v_product record;
  v_stock_after integer;
BEGIN
  IF v_actor_id IS NULL OR v_business_id IS NULL THEN
    RAISE EXCEPTION 'Sesion no valida o usuario inactivo.';
  END IF;

  IF v_role <> 'admin' THEN
    RAISE EXCEPTION 'Solo un administrador puede realizar entradas o ajustes de stock.';
  END IF;

  IF p_movement_type NOT IN ('in', 'adjustment_in', 'adjustment_out') THEN
    RAISE EXCEPTION 'Tipo de movimiento no permitido: %', p_movement_type;
  END IF;

  IF p_quantity IS NULL OR p_quantity <= 0 THEN
    RAISE EXCEPTION 'La cantidad debe ser un entero positivo.';
  END IF;

  IF p_reason IS NULL OR char_length(trim(p_reason)) < 3 THEN
    RAISE EXCEPTION 'Debes indicar un motivo valido (minimo 3 caracteres).';
  END IF;

  SELECT p.id, p.name, p.stock
  INTO v_product
  FROM public.products AS p
  WHERE p.id = p_product_id
    AND p.business_id = v_business_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Producto no encontrado.';
  END IF;

  IF p_movement_type IN ('in', 'adjustment_in') THEN
    v_stock_after := v_product.stock + p_quantity;
  ELSE
    IF v_product.stock < p_quantity THEN
      RAISE EXCEPTION 'El ajuste dejaria stock negativo para "%". Disponible: %.',
        v_product.name, v_product.stock;
    END IF;
    v_stock_after := v_product.stock - p_quantity;
  END IF;

  PERFORM pg_catalog.set_config('app.allow_stock_update', 'true', true);

  UPDATE public.products
  SET stock = v_stock_after
  WHERE id = v_product.id;

  PERFORM pg_catalog.set_config('app.allow_stock_update', 'false', true);

  INSERT INTO public.inventory_movements (
    business_id, product_id, movement_type, quantity,
    stock_before, stock_after, reason, created_by
  ) VALUES (
    v_business_id, v_product.id, p_movement_type, p_quantity,
    v_product.stock, v_stock_after, trim(p_reason), v_actor_id
  );

  INSERT INTO public.audit_logs (business_id, actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    v_business_id, v_actor_id, 'inventory.adjusted', 'product', v_product.id,
    pg_catalog.jsonb_build_object(
      'movement_type', p_movement_type,
      'quantity', p_quantity,
      'stock_before', v_product.stock,
      'stock_after', v_stock_after
    )
  );

  RETURN pg_catalog.jsonb_build_object(
    'product_id', v_product.id,
    'stock_before', v_product.stock,
    'stock_after', v_stock_after
  );
END;
$$;

-- Permisos de ejecucion: bloqueados para anon y publico
REVOKE ALL ON FUNCTION public.create_quote(uuid, jsonb, text, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_quote(uuid, jsonb, text, date) TO authenticated;

REVOKE ALL ON FUNCTION public.confirm_quote_sale(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_quote_sale(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.adjust_stock(uuid, text, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.adjust_stock(uuid, text, integer, text) TO authenticated;