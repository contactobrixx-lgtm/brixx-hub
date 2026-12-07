-- =====================================================================
-- Brixx Hub — 0038: demos que arma Claude desde la carpeta del cliente
--
-- En "Soluciones que le proponemos", cada solución tiene el botón
-- "Armar demo": la función `agentes` ({accion: 'armar_demo'}) le pide a
-- Claude el CONTENIDO de una landing (idioma, marca, colores, portada,
-- mapa con lugares, reservas, catálogo, pasos, preguntas) y el hub la
-- dibuja con un diseño fijo en /d/<token>. Se crea además una ficha en
-- Demos web ("en desarrollo", con el cliente), así aparece en la carpeta.
--
-- - demos_armadas: una fila por demo. Escribe solo la función (clave de
--   servicio); los socios leen y borran.
-- - demo_publica(token): lo que hace falta para mostrarla sin iniciar
--   sesión (el link se le puede mandar al cliente). Solo demos listas.
-- Idempotente.
-- =====================================================================

create table if not exists public.demos_armadas (
  id             uuid primary key default gen_random_uuid(),
  prospecto_id   uuid not null references public.prospectos (id) on delete cascade,
  solucion       text not null,          -- la solución de la carpeta de la que sale
  servicio       text,                   -- el servicio del catálogo que la resuelve (si hay)
  titulo         text,
  estado         text not null default 'armando' check (estado in ('armando', 'lista', 'error')),
  error          text,
  contenido      jsonb,                  -- lo que escribió Claude (ContenidoDemo en src/types/db.ts)
  token_publico  uuid not null default gen_random_uuid(),
  ficha_id       uuid references public.fichas (id) on delete set null,
  pedido_por     text,
  modelo         text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create unique index if not exists demos_armadas_token_idx on public.demos_armadas (token_publico);
create index if not exists demos_armadas_prospecto_idx on public.demos_armadas (prospecto_id, created_at desc);

drop trigger if exists demos_armadas_updated_at on public.demos_armadas;
create trigger demos_armadas_updated_at
  before update on public.demos_armadas
  for each row execute function public.set_updated_at();

alter table public.demos_armadas enable row level security;

drop policy if exists "demos_armadas_leer" on public.demos_armadas;
create policy "demos_armadas_leer" on public.demos_armadas
  for select to authenticated
  using (public.es_miembro());

drop policy if exists "demos_armadas_borrar" on public.demos_armadas;
create policy "demos_armadas_borrar" on public.demos_armadas
  for delete to authenticated
  using (public.es_miembro());

revoke all on public.demos_armadas from anon, authenticated;
grant select, delete on public.demos_armadas to authenticated;

-- Al borrar una demo, se va también su ficha de Demos web
create or replace function public.demo_armada_borrar_ficha()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.ficha_id is not null then
    delete from public.fichas where id = old.ficha_id;
  end if;
  return old;
end;
$$;

drop trigger if exists demos_armadas_borrar_ficha on public.demos_armadas;
create trigger demos_armadas_borrar_ficha
  after delete on public.demos_armadas
  for each row execute function public.demo_armada_borrar_ficha();

-- Lo que se ve en el link público (sin datos de contacto del cliente)
create or replace function public.demo_publica(t uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object('titulo', d.titulo, 'contenido', d.contenido)
  from public.demos_armadas d
  where t is not null and d.token_publico = t and d.estado = 'lista'
$$;

revoke all on function public.demo_publica(uuid) from public;
grant execute on function public.demo_publica(uuid) to anon, authenticated;
