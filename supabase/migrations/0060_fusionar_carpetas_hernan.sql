-- =====================================================================
-- Brixx Hub — 0060: una sola carpeta de Hernán Oyarzabal
--
-- "Contacto sin nombre" (889bc14c…, creada sola por el audio del 10/12) y
-- "Hernan Oyarzabal" (cb3a32a3…, la de la propuesta) son el mismo cliente.
-- Queda la de Hernán y sale la otra, sin perder nada (como la 0032 con Alcione):
--   - todo lo que apuntaba a la otra (grabaciones e intervenciones, cotizaciones,
--     reuniones, cobros, videos, informes, demos…) pasa a la de Hernán: todas las
--     claves foráneas a prospectos y los jsonb que la nombran;
--   - los datos vacíos se completan con los de la otra (teléfono de Nati, etc.);
--   - queda la etapa más avanzada; las notas se suman (sin repetir) y se anota la fusión;
--   - la síntesis se junta: objetivos, soluciones, hacé ahora y falta saber de las dos
--     (sin repetir los iguales); la situación de la otra queda en las notas.
-- Solo actúa si existen las dos carpetas. Idempotente.
-- =====================================================================
do $$
declare
  queda uuid := 'cb3a32a3-7a56-4bd9-ad9c-cd9b768ff526';
  sale uuid := '889bc14c-92d8-404c-873d-072dbcda0e79';
  k record;
  d record;
  r record;
  orden_etapas text[] := array['perdido', 'contacto', 'reunion', 'demo', 'propuesta', 'cerrado', 'implementacion', 'mantenimiento'];
  s_k jsonb;
  s_d jsonb;
  v_sintesis jsonb;
  v_notas text;
begin
  select * into k from public.prospectos where id = queda;
  select * into d from public.prospectos where id = sale;
  if k.id is null or d.id is null then
    return;
  end if;

  -- Síntesis: las dos juntas, sin repetir lo idéntico
  s_k := coalesce(k.sintesis, '{}'::jsonb);
  s_d := coalesce(d.sintesis, '{}'::jsonb);
  v_sintesis := s_k
    || jsonb_build_object(
      'situacion', coalesce(nullif(s_k ->> 'situacion', ''), s_d ->> 'situacion', ''),
      'objetivos', (select coalesce(jsonb_agg(v order by o), '[]'::jsonb) from (
          select distinct on (v::text) v, o from (
            select v, o from jsonb_array_elements(coalesce(s_k -> 'objetivos', '[]')) with ordinality a(v, o)
            union all
            select v, 1000 + o from jsonb_array_elements(coalesce(s_d -> 'objetivos', '[]')) with ordinality b(v, o)
          ) t order by v::text, o) u),
      'soluciones', (select coalesce(jsonb_agg(v order by o), '[]'::jsonb) from (
          select distinct on (v ->> 'solucion') v, o from (
            select v, o from jsonb_array_elements(coalesce(s_k -> 'soluciones', '[]')) with ordinality a(v, o)
            union all
            select v, 1000 + o from jsonb_array_elements(coalesce(s_d -> 'soluciones', '[]')) with ordinality b(v, o)
          ) t order by v ->> 'solucion', o) u),
      'hacer_ahora', (select coalesce(jsonb_agg(v order by o), '[]'::jsonb) from (
          select distinct on (v ->> 'accion') v, o from (
            select v, o from jsonb_array_elements(coalesce(s_k -> 'hacer_ahora', '[]')) with ordinality a(v, o)
            union all
            select v, 1000 + o from jsonb_array_elements(coalesce(s_d -> 'hacer_ahora', '[]')) with ordinality b(v, o)
          ) t order by v ->> 'accion', o) u),
      'falta_saber', (select coalesce(jsonb_agg(v order by o), '[]'::jsonb) from (
          select distinct on (v::text) v, o from (
            select v, o from jsonb_array_elements(coalesce(s_k -> 'falta_saber', '[]')) with ordinality a(v, o)
            union all
            select v, 1000 + o from jsonb_array_elements(coalesce(s_d -> 'falta_saber', '[]')) with ordinality b(v, o)
          ) t order by v::text, o) u)
    );

  -- Notas: las de las dos (sin repetir) + la situación de la otra + la fusión
  v_notas := concat_ws(E'\n\n',
    nullif(k.notas, ''),
    case when nullif(d.notas, '') is not null and d.notas is distinct from k.notas then d.notas end,
    case when nullif(s_d ->> 'situacion', '') is not null and (s_d ->> 'situacion') is distinct from (s_k ->> 'situacion')
         then 'Situación de la carpeta "' || d.nombre || '": ' || (s_d ->> 'situacion') end,
    '[' || to_char(now() at time zone 'America/Argentina/Buenos_Aires', 'DD/MM') || ' · brixx] Se juntó con la carpeta "'
      || d.nombre || '" (era el mismo cliente).');

  update public.prospectos p
     set etapa = case when array_position(orden_etapas, d.etapa) > array_position(orden_etapas, p.etapa) then d.etapa else p.etapa end,
         notas = v_notas,
         sintesis = case when k.sintesis is null and d.sintesis is null then null else v_sintesis end,
         sintesis_at = greatest(k.sintesis_at, d.sintesis_at)
   where p.id = queda;

  if d.fecha_cierre is not null then
    update public.prospectos set fecha_cierre = least(fecha_cierre, d.fecha_cierre) where id = queda;
  end if;

  -- Datos vacíos: se completan con los de la otra carpeta
  for r in
    select column_name from information_schema.columns
    where table_schema = 'public' and table_name = 'prospectos'
      and column_name not in ('id', 'created_at', 'updated_at', 'orden', 'etapa', 'notas', 'sintesis', 'sintesis_at', 'fecha_cierre')
      and is_generated = 'NEVER'
  loop
    execute format(
      'update public.prospectos k set %1$I = d.%1$I from public.prospectos d
       where k.id = $1 and d.id = $2 and (k.%1$I is null or k.%1$I::text = '''') and d.%1$I is not null',
      r.column_name) using queda, sale;
  end loop;

  -- Todo lo que apuntaba a la carpeta que sale pasa a la que queda
  for r in
    select c.conrelid::regclass as tabla, a.attname as columna
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and c.confrelid = 'public.prospectos'::regclass and array_length(c.conkey, 1) = 1
  loop
    execute format('update %s set %I = $1 where %I = $2', r.tabla, r.columna, r.columna) using queda, sale;
  end loop;

  -- Y en los jsonb que la nombran (mensajes de los agentes, búsquedas del mapa, acciones de Jarvis…)
  for r in
    select table_name, column_name from information_schema.columns
    where table_schema = 'public' and data_type = 'jsonb'
      and table_name in (select tablename from pg_tables where schemaname = 'public')
  loop
    execute format(
      'update public.%1$I set %2$I = replace(%2$I::text, $2::text, $1::text)::jsonb where strpos(%2$I::text, $2::text) > 0',
      r.table_name, r.column_name) using queda, sale;
  end loop;

  delete from public.prospectos where id = sale;
end $$;
