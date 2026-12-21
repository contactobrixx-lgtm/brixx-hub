-- Redes: "Editar" en cada publicación del panel de brixx. Un socio abre un post en grande y escribe una mejora o
-- corrección; queda pendiente hasta que alguien la aplica (a mano o desde Claude Code con el conector, herramienta
-- correcciones_redes) y la marca hecha.

create table if not exists public.redes_correcciones (
  id uuid primary key default gen_random_uuid(),
  post integer not null,                -- número del post del panel (config.json)
  nombre text not null default '',      -- nombre del post, para leerla sin abrir el panel
  texto text not null,
  estado text not null default 'pendiente',
  por text,
  created_at timestamptz not null default now(),
  hecha_at timestamptz
);

alter table public.redes_correcciones drop constraint if exists redes_correcciones_estado_check;
alter table public.redes_correcciones add constraint redes_correcciones_estado_check check (estado in ('pendiente', 'hecha'));
alter table public.redes_correcciones drop constraint if exists redes_correcciones_texto_check;
alter table public.redes_correcciones add constraint redes_correcciones_texto_check check (length(btrim(texto)) between 1 and 2000);

create index if not exists redes_correcciones_pendientes on public.redes_correcciones (post) where estado = 'pendiente';

alter table public.redes_correcciones enable row level security;
drop policy if exists "redes_correcciones_miembros" on public.redes_correcciones;
create policy "redes_correcciones_miembros" on public.redes_correcciones
  for all to authenticated using (public.es_miembro()) with check (public.es_miembro());
