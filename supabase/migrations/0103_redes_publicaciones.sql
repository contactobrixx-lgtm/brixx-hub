-- Sección "Redes" del hub: el panel de redes de brixx + publicaciones automáticas en su Instagram.
-- Cada publicación (una foto o un carrusel de hasta 10, con su texto) la arma un socio y queda en borrador; al
-- programarla con fecha y hora, la función "agentes" la sube sola a Instagram por la API de Meta cuando llega la hora
-- (lo revisa el programador cada 15 min y el hub al abrirse). Nada se publica sin que un socio la programe.

create table if not exists public.redes_publicaciones (
  id uuid primary key default gen_random_uuid(),
  imagenes jsonb not null default '[]'::jsonb,            -- [{path}] en el bucket público "redes"
  caption text not null default '',
  programada_para timestamptz,
  estado text not null default 'borrador',
  error text,
  ig_media_id text,
  permalink text,
  publicada_at timestamptz,
  origen jsonb,                                            -- {post, hook} si salió de una idea del panel
  creado_por text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.redes_publicaciones drop constraint if exists redes_publicaciones_estado_check;
alter table public.redes_publicaciones add constraint redes_publicaciones_estado_check
  check (estado in ('borrador', 'programada', 'publicando', 'publicada', 'error'));

create index if not exists redes_publicaciones_cola on public.redes_publicaciones (programada_para) where estado = 'programada';

drop trigger if exists redes_publicaciones_updated_at on public.redes_publicaciones;
create trigger redes_publicaciones_updated_at before update on public.redes_publicaciones
  for each row execute function public.set_updated_at();

alter table public.redes_publicaciones enable row level security;
drop policy if exists "redes_publicaciones_miembros" on public.redes_publicaciones;
create policy "redes_publicaciones_miembros" on public.redes_publicaciones
  for all to authenticated using (public.es_miembro()) with check (public.es_miembro());

-- Llave general: con false no se publica nada (lo programado espera)
alter table public.ajustes add column if not exists redes_autopublicar boolean not null default true;

-- Imágenes de las publicaciones: públicas, porque Instagram las baja desde su URL
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('redes', 'redes', true, 8388608, array['image/jpeg', 'image/png'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "redes_subir" on storage.objects;
create policy "redes_subir" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'redes' and public.es_miembro() and name ~ '^pub/[0-9a-z-]+\.(jpg|jpeg|png)$');

drop policy if exists "redes_borrar" on storage.objects;
create policy "redes_borrar" on storage.objects
  for delete to authenticated
  using (bucket_id = 'redes' and public.es_miembro());

drop policy if exists "redes_leer" on storage.objects;
create policy "redes_leer" on storage.objects
  for select to authenticated
  using (bucket_id = 'redes' and public.es_miembro());
