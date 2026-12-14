-- =====================================================================
-- Brixx Hub — 0058: la propuesta de Hernán Oyarzabal suma la etapa 4
--
-- Etapa 4 · Sistema de gestión integral (6 a 8 semanas), después de redes,
-- catálogo online y bot de WhatsApp. Toma la propuesta más reciente de su
-- carpeta (no las rechazadas) y:
--   - agrega la etapa 4 al final de `etapas` (si todavía no hay una de gestión);
--   - suma el servicio "Sistema de gestión" del catálogo como ítem de la etapa 4,
--     con su precio de lista (sin catálogo, queda "A definir") y su tarjeta;
--   - donde los textos de la propuesta dicen "tres etapas" / "3 etapas", pasa a cuatro.
-- No toca los precios de los otros ítems. Idempotente.
-- =====================================================================
do $$
declare
  v_prospecto uuid := 'cb3a32a3-7a56-4bd9-ad9c-cd9b768ff526';
  v_cot uuid;
  v_etapas jsonb;
  v_n int;
  s record;
  orden_max numeric;
begin
  select id, coalesce(etapas, '[]'::jsonb) into v_cot, v_etapas
    from public.cotizaciones
   where prospecto_id = v_prospecto and estado <> 'rechazada'
   order by created_at desc
   limit 1;

  if v_cot is null then
    raise notice '0058: Hernán todavía no tiene propuesta; no se cambia nada';
    return;
  end if;

  -- 1) La etapa 4 al final, si no hay ya una de gestión
  if not exists (
    select 1 from jsonb_array_elements(v_etapas) e
     where public.nombre_comparable(e ->> 'titulo') like '%gestion%'
  ) then
    v_etapas := v_etapas || jsonb_build_array(jsonb_build_object(
      'titulo', 'Sistema de gestión integral',
      'plazo', '6 a 8 semanas',
      'detalle', 'Ventas mayoristas y minoristas, stock, vendedores y caja en un solo panel, conectado al catálogo y al bot.'
    ));
    update public.cotizaciones set etapas = v_etapas where id = v_cot;
  end if;

  -- Número de la etapa de gestión (la 4 si había 3)
  select min(i)::int into v_n
    from jsonb_array_elements(v_etapas) with ordinality as e(val, i)
   where public.nombre_comparable(val ->> 'titulo') like '%gestion%';

  -- 2) El servicio de gestión como ítem de esa etapa
  if not exists (
    select 1 from public.cotizacion_items
     where cotizacion_id = v_cot
       and (etapa = v_n or public.nombre_comparable(descripcion) like 'sistemadegestion%')
  ) then
    select coalesce(max(orden), 0) into orden_max from public.cotizacion_items where cotizacion_id = v_cot;
    select id, nombre, coalesce(precio_implementacion, 0) as impl, coalesce(precio_mensual, 0) as mensual into s
      from public.servicios
     where public.nombre_comparable(nombre) like 'sistemadegestion%' and activo
     order by orden
     limit 1;

    insert into public.cotizacion_items
      (cotizacion_id, servicio_id, descripcion, cantidad, precio_implementacion, precio_mensual, orden, etapa,
       opcional, resumen, incluye, entregable)
    values
      (v_cot, s.id, coalesce(s.nombre, 'Sistema de gestión integral'), 1, coalesce(s.impl, 0), coalesce(s.mensual, 0),
       orden_max + 1, v_n, false,
       'Todo el negocio en un panel, también en el celular.',
       '["Ventas mayoristas y minoristas en un solo lugar.", "Stock y precios al día, con aviso del stock clavado.", "Cada vendedor con sus clientes, cotizaciones y seguimiento.", "Caja, cobros y reportes sin planillas manuales."]'::jsonb,
       'panel de gestión para Hernán y su equipo.');
  else
    update public.cotizacion_items set etapa = v_n
     where cotizacion_id = v_cot and etapa is null
       and public.nombre_comparable(descripcion) like 'sistemadegestion%';
  end if;

  -- 3) Los textos que cuentan las etapas
  update public.cotizaciones
     set introduccion = replace(replace(introduccion, 'tres etapas', 'cuatro etapas'), '3 etapas', '4 etapas'),
         propuesta = replace(replace(propuesta::text, 'tres etapas', 'cuatro etapas'), '3 etapas', '4 etapas')::jsonb
   where id = v_cot
     and (introduccion ~ '(tres|3) etapas' or propuesta::text ~ '(tres|3) etapas');
end $$;
