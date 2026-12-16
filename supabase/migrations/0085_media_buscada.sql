-- =====================================================================
-- Brixx Hub — 0085: búsqueda automática de la media del cliente
--
-- Si la carpeta no tiene media (carta, logo, fotos), el hub la busca solo en Instagram, su web y Google Maps
-- (función agentes, agentes/media.ts) y la guarda en prospectos.media. prospectos.media_buscada marca cuándo se
-- buscó, así no se repite cada vez que se abre la carpeta. Idempotente.
-- =====================================================================
alter table public.prospectos add column if not exists media_buscada timestamptz;
