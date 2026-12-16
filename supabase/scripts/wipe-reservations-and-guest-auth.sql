-- =============================================================================
-- Borrar reservaciones + datos relacionados + usuarios de Auth (huéspedes)
-- =============================================================================
-- Qué hace:
--   1) Storage: Supabase ya NO permite DELETE directo en storage.objects (error
--      42501 / storage.protect_delete). Vacía el bucket ANTES con una de estas
--      opciones:
--        · Dashboard → Storage → bucket `guest-documents` → borrar objetos, o
--        · Desde la raíz del repo: ver `supabase/scripts/clear-guest-documents-bucket.mjs`
--          (requiere SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY).
--   2) Borra todas las filas de `public.reservations` (CASCADE elimina en una
--      sola operación: contracts, payments, deposits, guest_reservation_documents).
--   3) Borra en `auth.users` a quienes NO estén en `public.admin_allowlist`
--      (comparación por email en minúsculas). Las filas de `public.users`
--      se eliminan en cascada al borrar el usuario en Auth.
--
-- Qué NO toca:
--   - pricing_settings, blocked_date_ranges, admin_allowlist, migraciones, etc.
--
-- ANTES DE EJECUTAR:
--   - Confirma que TODOS los correos de administrador que quieras conservar
--     existen en: SELECT * FROM public.admin_allowlist;
--   - Haz backup si hay algo que no quieras perder (irreversible).
--
-- Dónde: Supabase → SQL Editor → Run (rol con permisos suficientes; suele ser postgres).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1) Storage: NO uses DELETE en storage.objects (bloqueado por Supabase).
--    Vacía `guest-documents` con el Dashboard o con:
--    node supabase/scripts/clear-guest-documents-bucket.mjs
-- -----------------------------------------------------------------------------

-- -----------------------------------------------------------------------------
-- 2) Reservaciones (CASCADE a hijas del booking)
-- -----------------------------------------------------------------------------
DELETE FROM public.reservations;

-- -----------------------------------------------------------------------------
-- 3) Auth: conservar solo usuarios cuyo email está en la lista de admins
-- -----------------------------------------------------------------------------
DELETE FROM auth.users au
WHERE NOT EXISTS (
  SELECT 1
  FROM public.admin_allowlist a
  WHERE lower(trim(a.email)) = lower(trim(au.email))
);

-- =============================================================================
-- OPCIÓN NUCLEAR (solo desarrollo): borrar TODOS los usuarios de Auth
-- =============================================================================
-- Te dejará sin sesión de admin hasta que vuelvas a crear usuario en el
-- Dashboard y reinsertes su email en admin_allowlist. NO uses en producción.
--
-- -- DELETE FROM public.reservations;  -- si no corriste el bloque de arriba
-- DELETE FROM auth.users;
