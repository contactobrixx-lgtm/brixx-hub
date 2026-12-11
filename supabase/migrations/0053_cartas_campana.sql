-- =====================================================================
-- Brixx Hub — 0053: fotos de campaña de la Tienda 3D
--
-- Además de la foto de estudio de cada producto, una tienda puede tener
-- fotos de campaña hechas con IA: una persona usando los productos en un
-- paisaje, como las tiendas de marcas premium. Una escena para la portada
-- y una por cada una de las primeras categorías, cada una en dos formatos
-- (ancha para la compu y alta para el celular).
-- - cartas.campana: [{clave ('portada' o la categoría), indicacion,
--   producto, ancha: pieza, alta: pieza}]. La escribe la función agentes.
-- - carta_publica(token) devuelve también la campaña: la ruta de cada foto
--   (solo se guarda cuando está lista; mientras se rehace, queda la anterior).
-- Idempotente.
-- =====================================================================

alter table public.cartas add column if not exists campana jsonb not null default '[]'::jsonb;

create or replace function public.carta_publica(t uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'nombre', c.nombre,
    'tipo', c.tipo,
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
          'medida', p -> 'medida',
          'foto', case when p #>> '{foto,estado}' = 'listo' then p #>> '{foto,path}' end,
          'video', case when p #>> '{video,estado}' = 'listo' then p #>> '{video,path}' end,
          'modelo', case when p #>> '{modelo,estado}' = 'listo' then p #>> '{modelo,path}' end,
          'modelo_ios', case when p #>> '{modelo,estado}' = 'listo' then p #>> '{modelo,path_ios}' end
        ) order by o)
      from jsonb_array_elements(c.platos) with ordinality as e(p, o)
    ), '[]'::jsonb),
    'campana', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'clave', s ->> 'clave',
          'ancha', s #>> '{ancha,path}',
          'alta', s #>> '{alta,path}'
        ) order by o)
      from jsonb_array_elements(c.campana) with ordinality as e(s, o)
      where s #>> '{ancha,path}' is not null or s #>> '{alta,path}' is not null
    ), '[]'::jsonb)
  )
  from public.cartas c
  where t is not null and c.token_publico = t and c.titulo is not null
$$;

revoke all on function public.carta_publica(uuid) from public;
grant execute on function public.carta_publica(uuid) to anon, authenticated;
