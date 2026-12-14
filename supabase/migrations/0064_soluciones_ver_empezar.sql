-- Botones de cada solución de la carpeta:
--   · "Armar demo" solo para los servicios con demo web (servicios.demo: tienda online, sistema de gestión,
--     bot de WhatsApp con chat simulado, landings y webs); se edita en el catálogo.
--   · "Ver": el flujo de la solución paso a paso, que arma Claude con la carpeta y queda guardado.
--   · "Empezar" (con la propuesta aceptada): el checklist de implementación, que los socios van tildando.
-- Idempotente.

do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'servicios' and column_name = 'demo') then
    alter table public.servicios add column demo boolean not null default false;
    -- Solo la primera vez: después lo deciden los socios desde el catálogo
    update public.servicios set demo = true
    where public.nombre_comparable(nombre) ~ '^(tiendaonline|catalogo|sistemadegestion|erp|botdewhatsapp|landing|webinstitucional)';
  end if;
end $$;

create table if not exists public.soluciones_trabajo (
  id uuid primary key default gen_random_uuid(),
  prospecto_id uuid not null references public.prospectos(id) on delete cascade,
  -- El texto de la solución sin "Etapa N:", así no se pierde al reordenar las etapas
  solucion text not null,
  servicio text,
  -- { resumen, pasos: [{ titulo, detalle, quien: cliente | brixx | sistema | equipo }], resultado }
  flujo jsonb,
  -- [{ tarea, detalle, quien, plazo, hecho }]
  checklist jsonb,
  creado_por text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (prospecto_id, solucion)
);

drop trigger if exists soluciones_trabajo_updated_at on public.soluciones_trabajo;
create trigger soluciones_trabajo_updated_at before update on public.soluciones_trabajo
  for each row execute function public.set_updated_at();

alter table public.soluciones_trabajo enable row level security;

drop policy if exists soluciones_trabajo_leer on public.soluciones_trabajo;
create policy soluciones_trabajo_leer on public.soluciones_trabajo for select to authenticated using (public.es_miembro());
drop policy if exists soluciones_trabajo_tildar on public.soluciones_trabajo;
create policy soluciones_trabajo_tildar on public.soluciones_trabajo for update to authenticated
  using (public.es_miembro()) with check (public.es_miembro());
drop policy if exists soluciones_trabajo_borrar on public.soluciones_trabajo;
create policy soluciones_trabajo_borrar on public.soluciones_trabajo for delete to authenticated using (public.es_miembro());

-- Los socios solo tildan el checklist; el flujo y el checklist los escribe la función
revoke insert, update on public.soluciones_trabajo from authenticated, anon;
grant select, delete on public.soluciones_trabajo to authenticated;
grant update (checklist) on public.soluciones_trabajo to authenticated;
