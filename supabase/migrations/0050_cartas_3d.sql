-- =====================================================================
-- Brixx Hub — 0050: Carta 3D para bares y restaurantes
--
-- Una carta = un menú de demo (o de un cliente) con sus platos. Claude escribe
-- la carta (categorías, descripciones, precios sugeridos) y la indicación de la
-- foto de cada plato; las fotos las genera un proveedor de imágenes con IA
-- (Hailuo/MiniMax o Runway, con las claves que ya usa el hub), el video que gira
-- alrededor del plato sale de los mismos proveedores de video 3D de las demos y
-- el modelo 3D (para girarlo con el dedo y verlo en la mesa con realidad
-- aumentada) de Meshy o Tripo (secrets MESHY_API_KEY / TRIPO_API_KEY).
--
-- - cartas.platos: [{id, categoria, nombre, descripcion, precio, indicacion,
--     foto:   {estado: generando|listo|error, path, proveedor, tarea, error, real},
--     video:  {estado, path, proveedor, tarea, error},
--     modelo: {estado, path, path_ios, proveedor, tarea, progreso, error}}]
--   Lo escribe la función "agentes" (los socios leen, editan los datos de la
--   carta y borran).
-- - Bucket "cartas" PÚBLICO: la carta se abre sin sesión (/c/:token). Las rutas
--   llevan el id de la carta. Los socios suben fotos reales de los platos.
-- - carta_publica(token): lo que se ve en la carta, sin indicaciones ni tareas.
-- - Al terminar, la función crea la ficha en Demos web (/c/<token>); borrar la
--   carta borra su ficha.
-- - Herramienta "Carta 3D para bares" en Proyectos → Herramientas.
-- Idempotente.
-- =====================================================================

create table if not exists public.cartas (
  id            uuid primary key default gen_random_uuid(),
  prospecto_id  uuid references public.prospectos (id) on delete set null,
  nombre        text not null,               -- el bar o restaurante
  pedido        text,                        -- lo que pidió el socio (platos, estilo, notas)
  titulo        text,
  subtitulo     text,
  moneda        text not null default 'ARS' check (moneda in ('ARS', 'USD', 'EUR')),
  whatsapp      text,
  paleta        jsonb not null default '[]'::jsonb,  -- 4 colores hex: fondo, superficie, acento, texto
  platos        jsonb not null default '[]'::jsonb,
  estado        text not null default 'armando' check (estado in ('armando', 'lista', 'error')),
  error         text,
  token_publico uuid not null default gen_random_uuid() unique,
  ficha_id      uuid references public.fichas (id) on delete set null,
  pedido_por    text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index if not exists cartas_prospecto_idx on public.cartas (prospecto_id);

drop trigger if exists cartas_updated_at on public.cartas;
create trigger cartas_updated_at
  before update on public.cartas
  for each row execute function public.set_updated_at();

alter table public.cartas enable row level security;

drop policy if exists "cartas_leer" on public.cartas;
create policy "cartas_leer" on public.cartas for select to authenticated using (public.es_miembro());
drop policy if exists "cartas_borrar" on public.cartas;
create policy "cartas_borrar" on public.cartas for delete to authenticated using (public.es_miembro());
drop policy if exists "cartas_editar" on public.cartas;
create policy "cartas_editar" on public.cartas for update to authenticated using (public.es_miembro()) with check (public.es_miembro());

revoke all on public.cartas from anon;
revoke insert, update on public.cartas from authenticated;
grant select, delete on public.cartas to authenticated;
-- Los socios solo cambian los datos de la carta; los platos los escribe la función
grant update (nombre, titulo, subtitulo, moneda, whatsapp, prospecto_id) on public.cartas to authenticated;

-- Borrar la carta borra su ficha de Demos web
create or replace function public.cartas_borrar_ficha()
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
end
$$;

drop trigger if exists cartas_borrar_ficha on public.cartas;
create trigger cartas_borrar_ficha
  after delete on public.cartas
  for each row execute function public.cartas_borrar_ficha();

-- Bucket público de las cartas
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cartas', 'cartas', true, 52428800,
        array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'model/gltf-binary', 'model/vnd.usdz+zip', 'application/octet-stream'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "cartas_subir" on storage.objects;
create policy "cartas_subir" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'cartas' and public.es_miembro() and name ~ '^[0-9a-f-]{36}/real-[0-9a-z-]+\.(jpg|jpeg|png|webp)$');

drop policy if exists "cartas_borrar_archivos" on storage.objects;
create policy "cartas_borrar_archivos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'cartas' and public.es_miembro());

drop policy if exists "cartas_leer_archivos" on storage.objects;
create policy "cartas_leer_archivos" on storage.objects
  for select to authenticated
  using (bucket_id = 'cartas' and public.es_miembro());

-- Lo que se ve en la carta pública: solo lo listo, sin indicaciones ni tareas de los proveedores
create or replace function public.carta_publica(t uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'nombre', c.nombre,
    'titulo', c.titulo,
    'subtitulo', c.subtitulo,
    'moneda', c.moneda,
    'whatsapp', c.whatsapp,
    'paleta', c.paleta,
    'platos', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', p ->> 'id',
          'categoria', p ->> 'categoria',
          'nombre', p ->> 'nombre',
          'descripcion', p ->> 'descripcion',
          'precio', p -> 'precio',
          'foto', case when p #>> '{foto,estado}' = 'listo' then p #>> '{foto,path}' end,
          'video', case when p #>> '{video,estado}' = 'listo' then p #>> '{video,path}' end,
          'modelo', case when p #>> '{modelo,estado}' = 'listo' then p #>> '{modelo,path}' end,
          'modelo_ios', case when p #>> '{modelo,estado}' = 'listo' then p #>> '{modelo,path_ios}' end
        ) order by o)
      from jsonb_array_elements(c.platos) with ordinality as e(p, o)
    ), '[]'::jsonb)
  )
  from public.cartas c
  where t is not null and c.token_publico = t and c.titulo is not null
$$;

revoke all on function public.carta_publica(uuid) from public;
grant execute on function public.carta_publica(uuid) to anon, authenticated;

-- La herramienta
insert into public.herramientas (nombre, publico, resumen, problema, funciones, estado, cobro, url, orden)
select
  'Carta 3D para bares',
  'Bares, restaurantes, cafeterías y hamburgueserías',
  'Una carta digital con cada plato en foto de estudio, en video girando y en 3D: el cliente lo gira con el dedo y lo ve sobre su mesa con realidad aumentada antes de pedir.',
  'La foto del plato es lo que más vende y la mayoría de los bares tiene fotos malas o ninguna. Con la carta 3D (por QR en la mesa y en Instagram) el cliente ve lo que va a pedir, pide más y pide por WhatsApp; el bar paga todos los meses por mantenerla al día con platos nuevos, promos y precios.',
  $j$[
    {"titulo": "Carta escrita por Claude", "detalle": "A partir de la lista de platos (o solo del rubro para una demo), Claude arma categorías, descripciones apetitosas, precios sugeridos y la indicación de la foto de cada plato.", "estado": "hecho"},
    {"titulo": "Fotos de estudio con IA", "detalle": "Cada plato en foto de producto con Hailuo (MiniMax) o Runway; con una foto real del bar, Runway la pasa a foto de estudio.", "estado": "en_curso"},
    {"titulo": "Video girando alrededor del plato", "detalle": "Con los proveedores de video 3D de las demos (Runway, Higgsfield o Hailuo).", "estado": "en_curso"},
    {"titulo": "Modelo 3D y realidad aumentada", "detalle": "Modelo 3D con Meshy o Tripo: se gira con el dedo y \"Ver en tu mesa\" lo pone sobre la mesa desde el celular, sin instalar nada.", "estado": "en_curso"},
    {"titulo": "Carta pública con pedido por WhatsApp", "detalle": "Link /c/… para el QR de la mesa y la bio de Instagram, con categorías y botón para pedir.", "estado": "en_curso"},
    {"titulo": "Panel del bar", "detalle": "El bar cambia precios, marca lo que no hay y suma platos nuevos; estadísticas de qué platos se miran más.", "estado": "pendiente"}
  ]$j$::jsonb,
  'en_desarrollo',
  'suscripcion',
  '/cartas',
  coalesce((select max(orden) from public.herramientas), 0) + 1
where not exists (select 1 from public.herramientas where nombre = 'Carta 3D para bares');
