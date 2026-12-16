-- =====================================================================
-- Brixx Hub — 0087: Hernán en 6 etapas, el catálogo aparte y con precio
--
-- Pedido de los socios (16 dic): el catálogo digital pasa a ser una etapa aparte, justo después de las herramientas,
-- con su precio del hub; Meta Ads, CRM, bot y sistema siguen, cada uno en su etapa:
--   1 herramientas de contenido · 2 catálogo digital con cotizador · 3 Meta Ads · 4 CRM y seguimiento
--   5 bot de WhatsApp con IA · 6 sistema de gestión integral. Hosting sigue sin etapa (abono).
-- Carpeta (prospecto cb3a32a3…): cada solución toma el número de su servicio y se ordenan por etapa;
--   etapas_con_precio = 2 (las etapas 1 y 2 llevan precio).
-- Propuestas abiertas (borrador o enviada): etapa y orden de cada ítem, las 6 etapas (se conservan título, detalle,
--   plazo y estado de herramientas, bot y sistema) y el catálogo, si estaba "A definir", toma el costo de la carpeta
--   o, si no tiene, el del catálogo (solo en USD y sin precio acordado). Meta Ads y CRM siguen "A definir".
-- Idempotente.
-- =====================================================================
create or replace function pg_temp.etapa_hernan(t text) returns int language sql immutable as $$
  select case
    when public.nombre_comparable(t) ~ '^(herramientasdecontenido|estudiodecontenido)' then 1
    when public.nombre_comparable(t) ~ '^(catalogodigital|tiendaonline)' then 2
    when public.nombre_comparable(t) ~ '^metaads' then 3
    when public.nombre_comparable(t) ~ '^crm' then 4
    when public.nombre_comparable(t) ~ '^botdewhatsapp' then 5
    when public.nombre_comparable(t) ~ '^sistemadegestion' then 6
  end
$$;

do $$
declare
  v_prospecto uuid := 'cb3a32a3-7a56-4bd9-ad9c-cd9b768ff526';
  v_cot record;
  v_viejas jsonb;
  v_e1 jsonb; v_e2 jsonb; v_e5 jsonb; v_e6 jsonb;
begin
  -- 1) Carpeta
  update public.prospectos p
     set sintesis = jsonb_set(
           jsonb_set(p.sintesis, '{soluciones}', (
             select coalesce(jsonb_agg(x.s order by x.n, x.o), '[]'::jsonb)
               from (
                 select case when z.n is null then e
                             else jsonb_set(e, '{solucion}', to_jsonb('Etapa ' || z.n || ': ' ||
                                  regexp_replace(e ->> 'solucion', '^\s*etapa\s*\d+\s*(\([^)]*\))?\s*[:.\-–—]\s*', '', 'i')))
                        end as s,
                        coalesce(z.n, nullif(substring(e ->> 'solucion' from '(?i)^\s*etapa\s*(\d+)'), '')::int, 99) as n,
                        o
                   from jsonb_array_elements(p.sintesis -> 'soluciones') with ordinality t(e, o)
                   cross join lateral (select pg_temp.etapa_hernan(coalesce(e ->> 'servicio', '')) as n) z
               ) x)),
           '{etapas_con_precio}', '2'::jsonb, true)
   where p.id = v_prospecto
     and jsonb_typeof(p.sintesis -> 'soluciones') = 'array';

  -- 2) Propuestas abiertas
  for v_cot in
    select c.id, c.moneda, c.precio_acordado, coalesce(c.etapas, '[]'::jsonb) as etapas
      from public.cotizaciones c
     where c.prospecto_id = v_prospecto and c.estado in ('borrador', 'enviada')
  loop
    -- Ítems: etapa por servicio (hosting y lo que no se reconoce quedan como estaban) y orden por etapa
    update public.cotizacion_items i
       set etapa = pg_temp.etapa_hernan(i.descripcion)
     where i.cotizacion_id = v_cot.id
       and pg_temp.etapa_hernan(i.descripcion) is not null
       and i.etapa is distinct from pg_temp.etapa_hernan(i.descripcion);

    update public.cotizacion_items i
       set orden = r.n
      from (select id, row_number() over (order by coalesce(etapa, 99), orden, id) - 1 as n
              from public.cotizacion_items where cotizacion_id = v_cot.id) r
     where i.id = r.id and i.orden is distinct from r.n;

    -- Etapas: si ya son 6 (corrida anterior), no se tocan
    v_viejas := v_cot.etapas;
    if jsonb_typeof(v_viejas) = 'array' and jsonb_array_length(v_viejas) <> 6 then
      select e into v_e1 from jsonb_array_elements(v_viejas) with ordinality t(e, o) order by o limit 1;
      select e into v_e2 from jsonb_array_elements(v_viejas) with ordinality t(e, o)
        where public.nombre_comparable(e ->> 'titulo') ~ '(catalogo|tienda)' order by o limit 1;
      select e into v_e5 from jsonb_array_elements(v_viejas) with ordinality t(e, o)
        where o > 1 and public.nombre_comparable(e ->> 'titulo') ~ '(bot|whatsapp|asistente)'
          and public.nombre_comparable(e ->> 'titulo') !~ '(catalogo|tienda)' order by o limit 1;
      select e into v_e6 from jsonb_array_elements(v_viejas) with ordinality t(e, o)
        where o > 1 and public.nombre_comparable(e ->> 'titulo') ~ '(sistema|gestion)'
          and public.nombre_comparable(e ->> 'titulo') !~ '(catalogo|tienda|bot)' order by o limit 1;

      update public.cotizaciones
         set etapas = jsonb_build_array(
               coalesce(v_e1, jsonb_build_object('titulo', 'Herramientas de contenido para redes', 'detalle',
                 'Master prompts para fotos de estudio y estudio de contenido con análisis de mercado.', 'plazo', null)),
               jsonb_build_object('titulo', 'Catálogo digital con cotizador automático',
                 'detalle', 'Catálogo online con stock y precios mayorista y minorista, cotizador por cantidad y cierre por WhatsApp.',
                 'plazo', v_e2 ->> 'plazo'),
               jsonb_build_object('titulo', 'Meta Ads',
                 'detalle', 'Campañas de prueba con lo que mejor funcionó en orgánico, para llevar tráfico al catálogo.', 'plazo', null),
               jsonb_build_object('titulo', 'CRM y seguimiento',
                 'detalle', 'Base de quienes cotizaron y no compraron, con seguimiento para recuperarlos.', 'plazo', null),
               coalesce(v_e5, jsonb_build_object('titulo', 'Bot de WhatsApp con IA', 'detalle',
                 'Responde las consultas, manda el cotizador y deriva al vendedor elegido.', 'plazo', null)),
               coalesce(v_e6, jsonb_build_object('titulo', 'Sistema de gestión integral', 'detalle',
                 'Ventas, stock, vendedores y caja en un solo panel, conectado al catálogo y al bot.', 'plazo', null)))
       where id = v_cot.id;
    end if;

    -- El catálogo con su precio del hub, si estaba "A definir"
    if v_cot.moneda = 'USD' and v_cot.precio_acordado is null then
      update public.cotizacion_items i
         set precio_implementacion = coalesce(
               (select (s ->> 'implementacion')::numeric
                  from public.prospectos p, jsonb_array_elements(coalesce(p.sintesis -> 'soluciones', '[]'::jsonb)) e,
                       lateral (select e -> 'precio' as s) x
                 where p.id = v_prospecto and e ->> 'servicio_id' = i.servicio_id::text and jsonb_typeof(e -> 'precio') = 'object'
                 limit 1),
               (select sv.precio_implementacion from public.servicios sv where sv.id = i.servicio_id), 0),
             precio_mensual = coalesce(
               (select (s ->> 'mensual')::numeric
                  from public.prospectos p, jsonb_array_elements(coalesce(p.sintesis -> 'soluciones', '[]'::jsonb)) e,
                       lateral (select e -> 'precio' as s) x
                 where p.id = v_prospecto and e ->> 'servicio_id' = i.servicio_id::text and jsonb_typeof(e -> 'precio') = 'object'
                 limit 1),
               (select sv.precio_mensual from public.servicios sv where sv.id = i.servicio_id), 0)
       where i.cotizacion_id = v_cot.id
         and i.etapa = 2
         and not i.opcional
         and i.precio_implementacion = 0 and i.precio_mensual = 0;
    end if;
  end loop;
end $$;
