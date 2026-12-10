-- El pipeline sigue a la propuesta enviada.
--
-- 1. Etapa: con una propuesta enviada, la carpeta pasa a "propuesta" si estaba en contacto o demo; con una aceptada,
--    a "implementación" si estaba abierta (lo mismo que ya hacía el hub al guardar una aceptada, ahora también desde
--    la base, así vale para cualquier camino).
-- 2. Servicio: cuenta también los ítems de implementación con precio "a definir" (0), como los de Nexa; quedan
--    afuera solo los ítems que son únicamente abono (van en mantenimiento).
-- 3. Se vuelve a sincronizar todo (Nexa Gestión Humana, con la COT-0003 enviada, incluida).

create or replace function public.sincronizar_valor_prospecto(p_prospecto uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cot   public.cotizaciones%rowtype;
  v_impl  numeric;
  v_mes   numeric;
  v_serv  text;
  v_mant  text;
begin
  if p_prospecto is null then
    return;
  end if;
  select * into v_cot from public.cotizaciones
   where prospecto_id = p_prospecto and estado in ('aceptada', 'enviada')
   order by (estado = 'aceptada') desc, fecha desc, created_at desc
   limit 1;
  if not found then
    return;
  end if;

  select coalesce(sum(cantidad * precio_implementacion), 0), coalesce(sum(cantidad * precio_mensual), 0)
    into v_impl, v_mes
    from public.cotizacion_items
   where cotizacion_id = v_cot.id and not coalesce(opcional, false);

  -- Qué se le vende, para la tarjeta: los servicios del catálogo de la propuesta (o el principio de cada ítem)
  select string_agg(n, ' + ' order by orden) into v_serv
    from (
      select distinct on (lower(n)) n, orden
        from (
          select coalesce(s.nombre, nullif(trim(split_part(i.descripcion, ' — ', 1)), '')) as n, i.orden
            from public.cotizacion_items i
            left join public.servicios s on s.id = i.servicio_id
           where i.cotizacion_id = v_cot.id and not coalesce(i.opcional, false)
             and (i.precio_implementacion > 0 or coalesce(i.precio_mensual, 0) = 0)
        ) x
       where n is not null
       order by lower(n), orden
    ) y;

  update public.prospectos
     set servicio = v_serv
   where id = p_prospecto and servicio is null and v_serv is not null;

  -- Qué incluye el mantenimiento: los ítems con abono de la propuesta
  select string_agg(n, ' + ' order by orden) into v_mant
    from (
      select distinct on (lower(n)) n, orden
        from (
          select coalesce(s.nombre, nullif(trim(split_part(i.descripcion, ' — ', 1)), '')) as n, i.orden
            from public.cotizacion_items i
            left join public.servicios s on s.id = i.servicio_id
           where i.cotizacion_id = v_cot.id and not coalesce(i.opcional, false) and i.precio_mensual > 0
        ) x
       where n is not null
       order by lower(n), orden
    ) y;

  update public.prospectos
     set mantenimiento = v_mant
   where id = p_prospecto and mantenimiento is null and v_mant is not null;

  -- La etapa sigue a la propuesta: enviada → propuesta (si estaba en contacto o demo); aceptada → implementación
  update public.prospectos
     set etapa = case when v_cot.estado = 'aceptada' then 'implementacion' else 'propuesta' end
   where id = p_prospecto
     and (etapa in ('contacto', 'demo') or (v_cot.estado = 'aceptada' and etapa = 'propuesta'));

  if v_cot.precio_acordado is not null then
    v_impl := v_cot.precio_acordado;
  else
    v_impl := round(v_impl * (1 - coalesce(v_cot.descuento_pct, 0) / 100), 2);
  end if;

  update public.prospectos
     set valor_estimado = v_impl,
         moneda = coalesce(v_cot.moneda_acordado, v_cot.moneda),
         valor_mensual = nullif(v_mes, 0),
         moneda_mensual = case when v_mes > 0 then v_cot.moneda end
   where id = p_prospecto
     and (valor_estimado is distinct from v_impl
          or moneda is distinct from coalesce(v_cot.moneda_acordado, v_cot.moneda)
          or valor_mensual is distinct from nullif(v_mes, 0)
          or moneda_mensual is distinct from (case when v_mes > 0 then v_cot.moneda end));
end;
$$;


do $$
declare
  r record;
begin
  for r in select distinct prospecto_id from public.cotizaciones where prospecto_id is not null and estado in ('aceptada', 'enviada') loop
    perform public.sincronizar_valor_prospecto(r.prospecto_id);
  end loop;
end $$;
