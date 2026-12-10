-- =====================================================================
-- Brixx Hub — 0048: oportunidades potenciales por región
-- Jarvis (con agentes) analiza una región (primero Tucumán) y propone
-- rubros o nichos donde conviene ofrecer un producto o servicio del
-- catálogo, en qué zona, por qué, y un mensaje para calentar a esos
-- negocios. Cada oportunidad trae sus negocios reales en una búsqueda
-- del mapa (jarvis_busquedas), así se ven en el mapa de Jarvis.
-- - oportunidades_analisis: cada corrida (trabajando → lista | error).
-- - oportunidades: lo que propone cada corrida. Las escribe la función
--   "agentes"; los socios las leen, editan el mensaje, las descartan y
--   anotan a quién ya le escribieron (contactados).
-- Nunca le escribe a nadie: el mensaje lo manda el socio.
-- Idempotente.
-- =====================================================================

create table if not exists public.oportunidades_analisis (
  id             uuid primary key default gen_random_uuid(),
  region         text not null default 'Tucumán',
  enfoque        text,                          -- lo que pidió el socio ("salud", "gastronomía"…), opcional
  estado         text not null default 'trabajando' check (estado in ('trabajando', 'buscando', 'lista', 'error')),
  resumen        text,
  investigacion  text,
  error          text,
  pedido_por     text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index if not exists oportunidades_analisis_fecha_idx on public.oportunidades_analisis (created_at desc);

drop trigger if exists oportunidades_analisis_updated_at on public.oportunidades_analisis;
create trigger oportunidades_analisis_updated_at
  before update on public.oportunidades_analisis
  for each row execute function public.set_updated_at();

create table if not exists public.oportunidades (
  id            uuid primary key default gen_random_uuid(),
  analisis_id   uuid not null references public.oportunidades_analisis (id) on delete cascade,
  orden         int not null default 0,
  titulo        text not null,
  rubro         text not null,                  -- lo que se busca en el mapa ("consultorios odontológicos")
  nicho         text,
  zona          text not null,                  -- "Yerba Buena", "Barrio Norte"…
  servicio_id   uuid references public.servicios (id) on delete set null,
  servicio      text,                           -- qué les ofrecemos (nombre del catálogo o la idea)
  por_que       text,
  dolor         text,
  propuesta     text,
  mensaje       text,                           -- para calentar; {negocio} se reemplaza por el nombre
  puntaje       int not null default 3 check (puntaje between 1 and 5),
  busqueda_id   uuid references public.jarvis_busquedas (id) on delete set null,
  contactados   jsonb not null default '[]',    -- [{nombre, via, fecha, por}]
  descartada    boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index if not exists oportunidades_analisis_idx on public.oportunidades (analisis_id, orden);

drop trigger if exists oportunidades_updated_at on public.oportunidades;
create trigger oportunidades_updated_at
  before update on public.oportunidades
  for each row execute function public.set_updated_at();

alter table public.oportunidades_analisis enable row level security;
alter table public.oportunidades enable row level security;

drop policy if exists "oportunidades_analisis_leer" on public.oportunidades_analisis;
create policy "oportunidades_analisis_leer" on public.oportunidades_analisis
  for select to authenticated using (public.es_miembro());
drop policy if exists "oportunidades_analisis_borrar" on public.oportunidades_analisis;
create policy "oportunidades_analisis_borrar" on public.oportunidades_analisis
  for delete to authenticated using (public.es_miembro());

drop policy if exists "oportunidades_leer" on public.oportunidades;
create policy "oportunidades_leer" on public.oportunidades
  for select to authenticated using (public.es_miembro());
drop policy if exists "oportunidades_marcar" on public.oportunidades;
create policy "oportunidades_marcar" on public.oportunidades
  for update to authenticated using (public.es_miembro()) with check (public.es_miembro());
drop policy if exists "oportunidades_borrar" on public.oportunidades;
create policy "oportunidades_borrar" on public.oportunidades
  for delete to authenticated using (public.es_miembro());

revoke all on public.oportunidades_analisis from anon, authenticated;
revoke all on public.oportunidades from anon, authenticated;
grant select, delete on public.oportunidades_analisis to authenticated;
grant select, delete on public.oportunidades to authenticated;
-- Los socios solo cambian el mensaje, a quién le escribieron y si la descartan
grant update (mensaje, contactados, descartada) on public.oportunidades to authenticated;
