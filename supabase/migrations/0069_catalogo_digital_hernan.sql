-- =====================================================================
-- Brixx Hub — 0069: "Catálogo digital con cotizador automático" (Hernán)
--
-- · Catálogo: servicio nuevo "Catálogo digital con cotizador automático" (con demo web), con los precios de
--   "Tienda online" (el mismo trabajo, sin pagos online). Más adelante se puede transformar en tienda online.
-- · Hernán (cb3a32a3…): en "Soluciones que le proponemos" y en su propuesta vigente, la tienda online pasa a ser
--   el catálogo digital con cotizador automático (mismo precio del ítem, misma etapa).
-- Idempotente.
-- =====================================================================
do $$
declare
  v_prospecto uuid := 'cb3a32a3-7a56-4bd9-ad9c-cd9b768ff526';
  v_nombre text := 'Catálogo digital con cotizador automático';
  v_desc text := 'Catálogo online con stock y precios (mayorista y minorista), cotizador automático por cantidad, lista de precios en PDF y cierre por WhatsApp con el vendedor. Más adelante se puede transformar en tienda online con pago.';
  v_tienda record;
  v_id uuid;
  v_cot uuid;
begin
  select id, precio_implementacion, precio_mensual, orden into v_tienda
    from public.servicios where public.nombre_comparable(nombre) like 'tiendaonline%' order by orden limit 1;

  select id into v_id from public.servicios where public.nombre_comparable(nombre) like 'catalogodigital%' limit 1;
  if v_id is null then
    insert into public.servicios (nombre, descripcion, precio_implementacion, precio_mensual, orden, demo)
    values (v_nombre, v_desc, coalesce(v_tienda.precio_implementacion, 0), coalesce(v_tienda.precio_mensual, 0),
            coalesce(v_tienda.orden, 0), true)
    returning id into v_id;
  end if;

  -- Carpeta de Hernán: la solución de tienda online pasa a ser el catálogo digital
  update public.prospectos p
     set sintesis = jsonb_set(p.sintesis, '{soluciones}', (
       select jsonb_agg(
                case when public.nombre_comparable(coalesce(e ->> 'servicio', '')) like 'tiendaonline%'
                       or (v_tienda.id is not null and e ->> 'servicio_id' = v_tienda.id::text)
                     then e || jsonb_build_object(
                            'servicio', v_nombre,
                            'servicio_id', v_id,
                            'solucion', regexp_replace(
                              regexp_replace(e ->> 'solucion', 'cat[aá]logo online', 'catálogo digital', 'i'),
                              '\.?\s*$', '. Más adelante se puede transformar en tienda online con pago.'))
                     else e end
                order by o)
         from jsonb_array_elements(p.sintesis -> 'soluciones') with ordinality t(e, o)))
   where p.id = v_prospecto and jsonb_typeof(p.sintesis -> 'soluciones') = 'array'
     and not (p.sintesis::text ilike '%' || v_nombre || '%');

  update public.prospectos
     set servicio = replace(servicio, 'Tienda online', 'Catálogo digital')
   where id = v_prospecto and servicio ilike '%tienda online%';

  -- Propuesta vigente de Hernán
  select id into v_cot from public.cotizaciones
   where prospecto_id = v_prospecto and estado <> 'rechazada'
   order by created_at desc limit 1;
  if v_cot is null then
    raise notice '0069: Hernán no tiene propuesta';
    return;
  end if;

  update public.cotizacion_items
     set servicio_id = v_id,
         descripcion = v_nombre || ' — ' || v_desc,
         resumen = 'Un catálogo online con stock y precios que cotiza solo y cierra por WhatsApp; más adelante se puede transformar en tienda online.'
   where cotizacion_id = v_cot
     and public.nombre_comparable(descripcion) like 'tiendaonline%';

  update public.cotizaciones c
     set etapas = (
       select jsonb_agg(
                case when e ? 'titulo'
                     then e || jsonb_build_object('titulo', regexp_replace(e ->> 'titulo', 'Tienda online', 'Catálogo digital', 'gi'))
                     else e end
                order by o)
         from jsonb_array_elements(c.etapas) with ordinality t(e, o))
   where c.id = v_cot and jsonb_typeof(c.etapas) = 'array' and jsonb_array_length(c.etapas) > 0;

  raise notice '0069: catálogo digital % en la propuesta %', v_id, v_cot;
end $$;
