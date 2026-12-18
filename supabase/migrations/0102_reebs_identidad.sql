-- ----------------------------------------------------------------------------------------------------------------
-- Brixx Hub — 0102: identidad de Reebs en su tienda 3D
-- El logo real (pasado a vector: /material/tienda-reebs/logo.svg, nítido a cualquier tamaño) y la paleta de su web:
-- negro, el azul eléctrico del rayo y texto blanco. Con el fondo oscuro, la tienda urbana pasa a la identidad oscura
-- (grano, fotos en blanco y negro con resplandor azul y las categorías en bloques grandes).
-- Solo las tiendas personalizadas que se llamen Reebs (no plantillas). Idempotente.
-- ----------------------------------------------------------------------------------------------------------------
update public.cartas
   set logo = '/material/tienda-reebs/logo.svg',
       paleta = '["#050505", "#111111", "#2430ff", "#f2f2f2"]'::jsonb
 where tipo = 'tienda'
   and not coalesce(es_plantilla, false)
   and (lower(coalesce(titulo, '')) like 'reebs%' or lower(coalesce(nombre, '')) like '%reebs%')
   and (logo is distinct from '/material/tienda-reebs/logo.svg'
        or paleta is distinct from '["#050505", "#111111", "#2430ff", "#f2f2f2"]'::jsonb);
