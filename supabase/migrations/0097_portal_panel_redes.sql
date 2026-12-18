-- =====================================================================
-- Brixx Hub — 0097: portal del panel de redes (cuentas de prueba)
--
-- La herramienta "Estudio de contenido con IA" (panel de redes) se le entrega a un creador de contenido para que la
-- pruebe: entra con un link secreto (/estudio/<clave>), sin sesión y sin ver nada del hub, y arma sub-paneles para él y
-- sus clientes (cada uno con su marca) pegando el Instagram, la web y, si quiere, fotos (Drive o subidas).
--
--   · estudio_cuentas: una fila por cuenta de prueba (nombre, clave del link, tope de sub-paneles, activa).
--     La crean y la pausan los socios desde Herramientas; el portal la lee solo a través de la función agentes.
--   · paneles_redes suma cuenta_id (los sub-paneles de una cuenta) y los datos que carga el creador: marca, instagram,
--     web, drive y media (fotos en el bucket "paneles"). Los socios no los ven en el hub (no se listan en ningún lado).
--   · herramientas.cuentas_prueba: la herramienta que muestra "Cuentas de prueba" en su tarjeta.
-- Idempotente.
-- =====================================================================
create table if not exists public.estudio_cuentas (
  id         uuid primary key default gen_random_uuid(),
  nombre     text not null,
  clave      uuid not null unique default gen_random_uuid(),
  tope       integer not null default 10 check (tope between 1 and 200),
  activa     boolean not null default true,
  notas      text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists estudio_cuentas_updated_at on public.estudio_cuentas;
create trigger estudio_cuentas_updated_at
  before update on public.estudio_cuentas
  for each row execute function public.set_updated_at();

alter table public.estudio_cuentas enable row level security;

drop policy if exists "estudio_cuentas_socios" on public.estudio_cuentas;
create policy "estudio_cuentas_socios" on public.estudio_cuentas
  for all to authenticated using (public.es_miembro()) with check (public.es_miembro());

revoke all on public.estudio_cuentas from anon, authenticated;
grant select, insert, delete on public.estudio_cuentas to authenticated;
grant update (nombre, tope, activa, notas) on public.estudio_cuentas to authenticated;

-- Los sub-paneles de una cuenta y lo que carga el creador
alter table public.paneles_redes add column if not exists cuenta_id uuid references public.estudio_cuentas (id) on delete cascade;
alter table public.paneles_redes add column if not exists marca text;
alter table public.paneles_redes add column if not exists instagram text;
alter table public.paneles_redes add column if not exists web text;
alter table public.paneles_redes add column if not exists drive text;
alter table public.paneles_redes add column if not exists media jsonb not null default '[]'::jsonb;
create index if not exists paneles_redes_cuenta on public.paneles_redes (cuenta_id) where cuenta_id is not null;

-- La herramienta que ofrece cuentas de prueba (su tarjeta muestra el botón)
alter table public.herramientas add column if not exists cuentas_prueba boolean not null default false;
update public.herramientas set cuentas_prueba = true
where nombre = 'Estudio de contenido con IA' and not cuentas_prueba;

-- La función nueva en la ficha de la herramienta (una sola vez)
update public.herramientas
set funciones = coalesce(funciones, '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
  'titulo', 'Portal para creadores',
  'detalle', 'Un link por cuenta (/estudio/<clave>) donde el creador arma un panel por marca, la suya y las de sus clientes, pegando el Instagram y la web y, si hace falta, fotos desde Drive, la compu o el celular. Cada panel tiene su link para el cliente y lleva "Tecnología de brixx" al pie. Cuentas de prueba con tope de paneles.',
  'estado', 'en_curso'))
where cuentas_prueba
  and not exists (select 1 from jsonb_array_elements(coalesce(funciones, '[]'::jsonb)) f where f->>'titulo' = 'Portal para creadores');
