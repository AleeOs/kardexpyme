-- ============================================================================
-- KardexPyme - Migracion 003: Auditoria automatica de precios e IVA en productos
-- ============================================================================

CREATE OR REPLACE FUNCTION public.audit_product_changes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor_id uuid := auth.uid();
BEGIN
  IF v_actor_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF OLD.sale_price IS DISTINCT FROM NEW.sale_price
     OR OLD.cost_price IS DISTINCT FROM NEW.cost_price
     OR OLD.tax_rate IS DISTINCT FROM NEW.tax_rate
     OR OLD.is_active IS DISTINCT FROM NEW.is_active THEN
    INSERT INTO public.audit_logs (
      business_id, actor_id, action, entity_type, entity_id, metadata
    ) VALUES (
      NEW.business_id,
      v_actor_id,
      'product.updated',
      'product',
      NEW.id,
      pg_catalog.jsonb_build_object(
        'sku', NEW.sku,
        'old_cost_price', OLD.cost_price,
        'new_cost_price', NEW.cost_price,
        'old_sale_price', OLD.sale_price,
        'new_sale_price', NEW.sale_price,
        'old_tax_rate', OLD.tax_rate,
        'new_tax_rate', NEW.tax_rate,
        'old_is_active', OLD.is_active,
        'new_is_active', NEW.is_active
      )
    );
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_products_audit
  AFTER UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.audit_product_changes();