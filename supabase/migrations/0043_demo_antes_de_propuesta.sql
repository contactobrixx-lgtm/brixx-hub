-- La etapa "demo" pasa a estar antes de "propuesta": las demos se muestran para entusiasmar al cliente antes de
-- mandarle la propuesta. Flujo nuevo: contacto → demo → propuesta → implementacion → mantenimiento (+ perdido).
-- Cliente ganado = aceptó la propuesta = implementación o mantenimiento (antes también "demo").
--
-- Datos: quien está en "demo" con una propuesta aceptada ya es cliente → pasa a "implementacion" (al final de la
-- columna, conserva su fecha de cierre). El resto de "demo" queda en "demo", ahora como prospecto (sin fecha de cierre).

create or replace function public.set_fecha_cierre()
returns trigger
language plpgsql
as $$
declare
  ganadas text[] := array['implementacion', 'mantenimiento'];
begin
  if new.etapa = any (ganadas) then
    if new.fecha_cierre is null then
      new.fecha_cierre := current_date;
    end if;
  elsif new.etapa <> 'perdido' then
    -- etapa abierta (contacto, demo, propuesta): todavía no es cliente
    new.fecha_cierre := null;
  end if;
  return new;
end;
$$;

do $$
declare
  v_base double precision;
  r      record;
  i      integer := 0;
begin
  select coalesce(max(orden), 0) into v_base from public.prospectos where etapa = 'implementacion';
  for r in
    select p.id from public.prospectos p
     where p.etapa = 'demo'
       and exists (select 1 from public.cotizaciones c where c.prospecto_id = p.id and c.estado = 'aceptada')
     order by p.orden
  loop
    i := i + 1;
    update public.prospectos set etapa = 'implementacion', orden = v_base + i where id = r.id;
  end loop;

  update public.prospectos set fecha_cierre = null where etapa = 'demo' and fecha_cierre is not null;
end $$;
