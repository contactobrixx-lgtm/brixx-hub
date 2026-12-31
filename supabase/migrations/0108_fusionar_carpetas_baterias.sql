-- =====================================================================
-- Brixx Hub — 0108: una sola carpeta del cliente de baterías de litio
--
-- Dos "Contacto sin nombre" del 31/12 (baterías de litio y respaldo energético)
-- son el mismo cliente: el audio se analizó dos veces a la vez y cada corrida
-- creó su carpeta (la función ya no lo permite). Queda 1c0c0933… (la del audio,
-- con la síntesis completa) y sale b0ce4473… (sin intervenciones, con una síntesis
-- tentativa que la otra ya cubre: no se suma para no repetir ni meter la solución
-- "tentativa"). Como la 0060: los datos vacíos se completan, queda la etapa más
-- avanzada, todo lo que apuntaba a la otra (claves foráneas y jsonb) pasa a la
-- que queda y se anota la fusión. Solo actúa si existen las dos. Idempotente.
-- =====================================================================
do $$
declare
  queda uuid := '1c0c0933-a74e-4a71-af88-e26919534109';
  sale uuid := 'b0ce4473-2a49-4023-a08a-b265c22fc168';
  k record;
  d record;
  r record;
  orden_etapas text[] := array['perdido', 'contacto', 'reunion', 'demo', 'propuesta', 'cerrado', 'implementacion', 'mantenimiento'];
begin
  select * into k from public.prospectos where id = queda;
  select * into d from public.prospectos where id = sale;
  if k.id is null or d.id is null then
    return;
  end if;

  update public.prospectos p
     set etapa = case when array_position(orden_etapas, d.etapa) > array_position(orden_etapas, p.etapa) then d.etapa else p.etapa end,
         notas = concat_ws(E'\n\n',
           nullif(k.notas, ''),
           case when nullif(d.notas, '') is not null and d.notas is distinct from k.notas then d.notas end,
           '[' || to_char(now() at time zone 'America/Argentina/Buenos_Aires', 'DD/MM')
             || ' · brixx] Se juntó con otra carpeta "' || d.nombre || '" del mismo cliente (creada dos veces por el mismo audio).')
   where p.id = queda;

  -- Datos vacíos: se completan con los de la otra carpeta
  for r in
    select column_name from information_schema.columns
    where table_schema = 'public' and table_name = 'prospectos'
      and column_name not in ('id', 'created_at', 'updated_at', 'orden', 'etapa', 'notas', 'sintesis', 'sintesis_at', 'fecha_cierre')
      and is_generated = 'NEVER'
  loop
    execute format(
      'update public.prospectos k set %1$I = d.%1$I from public.prospectos d
       where k.id = $1 and d.id = $2 and (k.%1$I is null or k.%1$I::text = '''' or k.%1$I::text = ''[]'') and d.%1$I is not null',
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

  -- Y en los jsonb que la nombran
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
