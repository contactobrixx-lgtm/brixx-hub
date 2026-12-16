-- =====================================================================
-- Brixx Hub — 0083: media de cada cliente
--
-- En "Datos" de la carpeta se suben archivos del cliente: la carta física actual (gastronomía), el logo, fotos
-- de la marca o del local, una lista de precios en PDF…
--   · prospectos.media jsonb: [{path, nombre, tipo: 'imagen' | 'pdf', fecha}]
--   · bucket privado "clientes" ({prospecto}/…): solo los socios (es_miembro) leen, suben y borran.
-- Idempotente.
-- =====================================================================
alter table public.prospectos add column if not exists media jsonb not null default '[]'::jsonb;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('clientes', 'clientes', false, 20971520, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

drop policy if exists "clientes_lectura" on storage.objects;
create policy "clientes_lectura" on storage.objects
  for select to authenticated
  using (bucket_id = 'clientes' and public.es_miembro());

drop policy if exists "clientes_subida" on storage.objects;
create policy "clientes_subida" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'clientes' and public.es_miembro());

drop policy if exists "clientes_borrado" on storage.objects;
create policy "clientes_borrado" on storage.objects
  for delete to authenticated
  using (bucket_id = 'clientes' and public.es_miembro());
