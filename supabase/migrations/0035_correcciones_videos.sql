-- =====================================================================
-- Brixx Hub — 0035: correcciones de los videos
-- Debajo de cada video, "Correcciones": el socio escribe qué cambiar, pega
-- links y sube fotos o videos de referencia (de los videos el hub saca
-- cuadros). La función "videos" arma una VERSIÓN NUEVA (el original queda):
-- - videos.base_id: el video del que sale la versión corregida.
-- - videos.correcciones: {texto, links, imagenes (rutas), fecha, por}.
-- - Las imágenes de referencia van al bucket "videos" ({id}/ref-N.jpg): el
--   bucket acepta también jpg, png y webp. Las sube la función.
-- Idempotente.
-- =====================================================================

alter table public.videos add column if not exists base_id uuid references public.videos (id) on delete set null;
alter table public.videos add column if not exists correcciones jsonb;
create index if not exists videos_base_idx on public.videos (base_id, created_at desc);

update storage.buckets
set allowed_mime_types = array['audio/mpeg', 'video/mp4', 'video/webm', 'image/jpeg', 'image/png', 'image/webp']
where id = 'videos';
