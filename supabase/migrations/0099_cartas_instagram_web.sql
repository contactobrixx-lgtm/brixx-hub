-- =====================================================================
-- Brixx Hub — 0099: personalizar una plantilla 3D con el Instagram y la web de la marca
--
-- Al personalizar una plantilla para una marca, el socio pega su Instagram (datos e identidad visual) y su web actual
-- (datos y productos). La función agentes (cartas.ts + productosWeb.ts) lee los dos, toma TODOS los productos que
-- encuentra en la web (nombre, precio, foto, link) y conserva los productos de muestra en 3D que armó brixx en la
-- plantilla. Se guardan los links (para rearmarla) y un resumen de lo que se encontró (`fuentes`).
--   fuentes = {instagram: {usuario, seguidores} | null, web: {plataforma, productos}, avisos: [..], fecha}
-- Idempotente.
-- =====================================================================
alter table public.cartas add column if not exists instagram text;
alter table public.cartas add column if not exists web text;
alter table public.cartas add column if not exists fuentes jsonb;

grant update (instagram, web) on public.cartas to authenticated;
