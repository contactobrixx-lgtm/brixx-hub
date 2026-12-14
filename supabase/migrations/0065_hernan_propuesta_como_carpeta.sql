-- =====================================================================
-- Brixx Hub — 0065: la propuesta de Hernán sigue las etapas de su carpeta
--
-- Carpeta (prospecto cb3a32a3…):
--   · La etapa 1 deja de ser "Instagram de marca" (las redes las maneja una persona de su equipo): brixx le entrega
--     HERRAMIENTAS para crear contenido premium (master prompts para fotos de estudio a partir de las fotos de los
--     productos + estudio de contenido con análisis de mercado). Se cobra por la entrega, sin abono.
-- Propuesta (la más reciente no rechazada):
--   · Etapas como en la carpeta: 1 herramientas de contenido · 2 tienda online + Meta Ads + CRM · 3 bot · 4 gestión.
--   · "Hosting, soporte y mejoras" no es una etapa: queda sin etapa, como abono por cada webapp en línea.
--   · El ítem de Instagram pasa a ser las herramientas de contenido (servicio del catálogo si existe; si no, mismo precio).
--   · Se borran los textos de la propuesta para que Claude los vuelva a escribir con esta estructura al abrirla.
-- No toca los precios de los demás ítems. Idempotente.
-- =====================================================================
do $$
declare
  v_prospecto uuid := 'cb3a32a3-7a56-4bd9-ad9c-cd9b768ff526';
  v_cot uuid;
  v_serv record;
  v_texto text := 'Etapa 1: herramientas para que la persona que maneja sus redes cree contenido premium: master prompts para generar fotos de estudio a partir de las fotos de los productos y un estudio de contenido con análisis de mercado y competencia. Se cobra por la entrega de las herramientas, sin abono mensual.';
  v_nombre text;
  v_id uuid;
begin
  -- Servicio del catálogo para las herramientas de contenido: el de la herramienta "Estudio de contenido" o uno con ese nombre
  select s.id, s.nombre, s.descripcion, coalesce(s.precio_implementacion, 0) as impl into v_serv
    from public.servicios s
   where s.activo
     and (s.id in (select h.servicio_id from public.herramientas h where public.nombre_comparable(h.nombre) like 'estudiodecontenido%')
          or public.nombre_comparable(s.nombre) like 'estudiodecontenido%'
          or public.nombre_comparable(s.nombre) like 'herramientasdecontenido%')
   order by s.orden
   limit 1;
  v_nombre := coalesce(v_serv.nombre, 'Herramientas de contenido para redes');
  v_id := v_serv.id;

  -- 1) Carpeta: la etapa 1 pasa a ser las herramientas de contenido (las demás quedan igual)
  update public.prospectos p
     set sintesis = jsonb_set(p.sintesis, '{soluciones}', (
       select jsonb_agg(
                case when e ->> 'solucion' ~* '^\s*etapa\s+1\s*[:.]'
                       or public.nombre_comparable(e ->> 'servicio') like 'instagram%'
                     then jsonb_build_object('solucion', v_texto, 'servicio', v_nombre, 'servicio_id', v_id)
                     else e end
                order by o)
         from jsonb_array_elements(p.sintesis -> 'soluciones') with ordinality t(e, o)))
   where p.id = v_prospecto and jsonb_typeof(p.sintesis -> 'soluciones') = 'array';

  -- 2) Propuesta
  select id into v_cot from public.cotizaciones
   where prospecto_id = v_prospecto and estado <> 'rechazada'
   order by created_at desc limit 1;
  if v_cot is null then
    raise notice '0065: Hernán no tiene propuesta; solo se actualizó la carpeta';
    return;
  end if;

  -- Instagram → herramientas de contenido (servicio del catálogo si existe; si no, mismo precio de implementación). Sin abono.
  update public.cotizacion_items
     set servicio_id = coalesce(v_id, servicio_id),
         descripcion = v_nombre || ' — Master prompts para crear fotos de estudio con las fotos de los productos y estudio de contenido con análisis de mercado, para quien maneja las redes.',
         precio_implementacion = case when v_serv.impl > 0 then v_serv.impl else precio_implementacion end,
         precio_mensual = 0
   where cotizacion_id = v_cot
     and (public.nombre_comparable(descripcion) like 'instagram%' or public.nombre_comparable(descripcion) like 'herramientasdecontenido%'
          or (v_id is not null and servicio_id = v_id));

  -- Etapa de cada servicio, como en la carpeta; hosting sin etapa
  update public.cotizacion_items
     set etapa = case
           when public.nombre_comparable(descripcion) ~ '^(herramientasdecontenido|estudiodecontenido)' then 1
           when public.nombre_comparable(descripcion) ~ '^(tiendaonline|metaads|crm)' then 2
           when public.nombre_comparable(descripcion) ~ '^botdewhatsapp' then 3
           when public.nombre_comparable(descripcion) ~ '^sistemadegestion' then 4
           when public.nombre_comparable(descripcion) ~ '^hosting' then null
           else etapa end,
         orden = case
           when public.nombre_comparable(descripcion) ~ '^(herramientasdecontenido|estudiodecontenido)' then 1
           when public.nombre_comparable(descripcion) ~ '^tiendaonline' then 2
           when public.nombre_comparable(descripcion) ~ '^metaads' then 3
           when public.nombre_comparable(descripcion) ~ '^crm' then 4
           when public.nombre_comparable(descripcion) ~ '^botdewhatsapp' then 5
           when public.nombre_comparable(descripcion) ~ '^sistemadegestion' then 6
           when public.nombre_comparable(descripcion) ~ '^hosting' then 9
           else orden end,
         resumen = null, incluye = '[]'::jsonb, entregable = null
   where cotizacion_id = v_cot;

  -- Textos en blanco: al abrir la propuesta, Claude los escribe de nuevo con estas etapas
  update public.cotizaciones
     set introduccion = null,
         etapas = '[]'::jsonb,
         propuesta = coalesce(propuesta, '{}'::jsonb)
                     - array['subtitulo','punto_texto','puntos','objetivos','plan_titulo','plan_texto','mantenimiento',
                             'mantenimiento_nota','aviso','pago','cierre','conclusion']
   where id = v_cot;

  raise notice '0065: propuesta % actualizada; herramientas de contenido con servicio %', v_cot, coalesce(v_nombre, '—');
end $$;
