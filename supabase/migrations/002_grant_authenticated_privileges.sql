-- ============================================================================
-- KardexPyme - Migracion 002: Permisos GRANT de minimo privilegio
-- Habilita acceso controlado al rol 'authenticated' respetando RLS y RPCs.
-- ============================================================================

GRANT USAGE ON SCHEMA public TO authenticated, service_role;

-- Negocios y perfiles: lectura y actualizacion (sin INSERT ni DELETE directo)
GRANT SELECT, UPDATE ON TABLE public.businesses TO authenticated;
GRANT SELECT, UPDATE ON TABLE public.profiles TO authenticated;

-- Productos y clientes: lectura, creacion y edicion (sin DELETE fisico: soft delete)
GRANT SELECT, INSERT, UPDATE ON TABLE public.products TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.customers TO authenticated;

-- Tablas controladas exclusivamente por RPCs transaccionales (solo SELECT directo)
GRANT SELECT ON TABLE public.quotes TO authenticated;
GRANT SELECT ON TABLE public.quote_items TO authenticated;
GRANT SELECT ON TABLE public.inventory_movements TO authenticated;
GRANT SELECT ON TABLE public.audit_logs TO authenticated;

-- Rol de servicio (solo backend privilegiado si se llegara a usar)
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;