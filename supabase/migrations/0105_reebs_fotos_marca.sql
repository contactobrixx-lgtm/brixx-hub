-- ----------------------------------------------------------------------------------------------------------------
-- Brixx Hub — 0105: fotos de marca de Reebs en su tienda 3D
-- Fotos de su Instagram que pasaron los socios (sin la interfaz de Instagram y agrandadas al doble), en
-- /material/tienda-reebs/: cinco looks (portada, "Probate el look" y los bloques de categorías los toman de ahí;
-- la del local va como look: de fondo del perchero, su cara quedaba detrás de las prendas). Cada look lleva hasta
-- 3 prendas de la tienda que se le parecen (por categoría o nombre). Los looks que ya hubiera cargado un socio quedan después. Idempotente.
-- ----------------------------------------------------------------------------------------------------------------

create or replace function pg_temp.prendas_reebs(platos jsonb, patron text) returns jsonb
language sql immutable as $$
  select coalesce(jsonb_agg(id), '[]'::jsonb)
    from (select p->>'id' as id
            from jsonb_array_elements(coalesce(platos, '[]'::jsonb)) as p
           where lower(coalesce(p->>'categoria', '') || ' ' || coalesce(p->>'nombre', '')) ~ patron
           limit 3) s
$$;

update public.cartas c
   set looks = (
         jsonb_build_array(
           jsonb_build_object('id', 'reebs-look-grupo', 'nombre', 'Verano en grupo',
             'foto', '/material/tienda-reebs/look-grupo.jpg',
             'productos', pg_temp.prendas_reebs(c.platos, '(musculosa|remera|bermuda|short|jean|gorra)')),
           jsonb_build_object('id', 'reebs-look-capucha', 'nombre', 'Capas',
             'foto', '/material/tienda-reebs/look-capucha.jpg',
             'productos', pg_temp.prendas_reebs(c.platos, '(buzo|hoodie|capucha|camisa|cargo|pantal)')),
           jsonb_build_object('id', 'reebs-look-rompevientos', 'nombre', 'Rompeviento',
             'foto', '/material/tienda-reebs/look-rompevientos.jpg',
             'productos', pg_temp.prendas_reebs(c.platos, '(campera|rompeviento|jogger|pantal)')),
           jsonb_build_object('id', 'reebs-look-local', 'nombre', 'En el local',
             'foto', '/material/tienda-reebs/local.jpg',
             'productos', pg_temp.prendas_reebs(c.platos, '(camisa|bermuda|short)')),
           jsonb_build_object('id', 'reebs-look-drop', 'nombre', 'New drop',
             'foto', '/material/tienda-reebs/new-drop.jpg',
             'productos', pg_temp.prendas_reebs(c.platos, '(remera|pantal)'))
         )
         || coalesce((select jsonb_agg(l)
                        from jsonb_array_elements(coalesce(c.looks, '[]'::jsonb)) as l
                       where coalesce(l->>'id', '') not like 'reebs-look-%'), '[]'::jsonb)
       )
 where c.tipo = 'tienda'
   and not coalesce(c.es_plantilla, false)
   and (lower(coalesce(c.titulo, '')) like 'reebs%' or lower(coalesce(c.nombre, '')) like '%reebs%')
   and not coalesce(c.looks, '[]'::jsonb) @> '[{"id": "reebs-look-grupo"}]'::jsonb;
