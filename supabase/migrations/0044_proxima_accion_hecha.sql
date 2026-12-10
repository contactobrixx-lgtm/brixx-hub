-- Próxima acción hecha: el círculo / tilde al lado de la próxima acción de cada carpeta.
-- Si cambia el texto de la próxima acción (desde el hub, Jarvis o el análisis de una grabación) y no se marcó
-- a la vez, la nueva vuelve a quedar sin hacer.

alter table public.prospectos add column if not exists proxima_accion_hecha boolean not null default false;

create or replace function public.proxima_accion_nueva_sin_hacer()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.proxima_accion is distinct from old.proxima_accion
     and new.proxima_accion_hecha is not distinct from old.proxima_accion_hecha then
    new.proxima_accion_hecha := false;
  end if;
  return new;
end;
$$;

drop trigger if exists proxima_accion_nueva_sin_hacer on public.prospectos;
create trigger proxima_accion_nueva_sin_hacer
  before update of proxima_accion on public.prospectos
  for each row execute function public.proxima_accion_nueva_sin_hacer();
