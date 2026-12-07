-- =====================================================================
-- Brixx Hub — 0039: material del cliente y videos 3D en las demos armadas
--
-- - demos_armadas.material: fotos, bocetos, planos o mockups que subieron los
--   socios ([{path, nombre, ancho, alto}]). Claude los mira al rehacer la demo
--   y la página los muestra (portada y galería).
-- - demos_armadas.instrucciones: lo que el socio pidió cambiar al rehacerla.
-- - demos_armadas.videos: videos 3D hechos con IA (Runway) a partir de una
--   foto ([{id, imagen, estado: generando|listo|error, tarea, path, error}]).
-- - Bucket "demos" PÚBLICO: lo que se ve en el link de la demo (que se le
--   manda al cliente) tiene que cargar sin sesión. Las rutas llevan el id de
--   la demo (no se adivinan). Los socios suben imágenes y borran; los videos
--   los sube la función.
-- - demo_publica(token) devuelve además el material y los videos listos, y mientras
--   se rehace una demo sigue mostrando la versión anterior.
-- Idempotente.
-- =====================================================================

alter table public.demos_armadas add column if not exists material jsonb not null default '[]'::jsonb;
alter table public.demos_armadas add column if not exists videos jsonb not null default '[]'::jsonb;
alter table public.demos_armadas add column if not exists instrucciones text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('demos', 'demos', true, 52428800, array['image/jpeg', 'image/png', 'image/webp', 'video/mp4'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "demos_material_subir" on storage.objects;
create policy "demos_material_subir" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'demos' and public.es_miembro() and name ~ '^[0-9a-f-]{36}/m-[0-9a-z-]+\.(jpg|jpeg|png|webp)$');

drop policy if exists "demos_material_borrar" on storage.objects;
create policy "demos_material_borrar" on storage.objects
  for delete to authenticated
  using (bucket_id = 'demos' and public.es_miembro());

-- Para listar lo que hay de cada demo desde el hub (los archivos se ven igual por la URL pública)
drop policy if exists "demos_material_leer" on storage.objects;
create policy "demos_material_leer" on storage.objects
  for select to authenticated
  using (bucket_id = 'demos' and public.es_miembro());

create or replace function public.demo_publica(t uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'titulo', d.titulo,
    'contenido', d.contenido,
    'material', coalesce(d.material, '[]'::jsonb),
    'videos', coalesce((select jsonb_agg(v) from jsonb_array_elements(d.videos) v where v ->> 'estado' = 'listo'), '[]'::jsonb)
  )
  from public.demos_armadas d
  -- Mientras se rehace (estado "armando") sigue mostrando la versión anterior
  where t is not null and d.token_publico = t and d.contenido is not null
$$;

revoke all on function public.demo_publica(uuid) from public;
grant execute on function public.demo_publica(uuid) to anon, authenticated;
