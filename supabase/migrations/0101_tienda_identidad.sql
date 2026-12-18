-- =====================================================================
-- Brixx Hub — 0101: identidad de la tienda (logo y foto del local) y prendas sin fondo
--
--   · cartas.logo: el logo de la marca (la foto de perfil de su Instagram o uno subido); va en la barra de la tienda.
--   · cartas.fondo: una foto del local (de su Instagram, que elige Claude, o subida): va detrás del perchero.
--   · Las fotos de los productos que vienen de la web se pasan a fondo blanco con IA (Gemini u OpenAI); el estado
--     va dentro de cada plato (platos[].recorte = pendiente | procesando | listo | error, foto_original), sin columnas.
--   · carta_publica suma logo y fondo.
-- Idempotente.
-- =====================================================================
alter table public.cartas add column if not exists logo text;
alter table public.cartas add column if not exists fondo text;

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
    'diseno', c.diseno,
    'titulo', c.titulo,
    'subtitulo', c.subtitulo,
    'moneda', c.moneda,
    'whatsapp', c.whatsapp,
    'paleta', c.paleta,
    'logo', c.logo,
    'fondo', c.fondo,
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
    ), '[]'::jsonb),
    'looks', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', l ->> 'id',
          'nombre', l ->> 'nombre',
          'foto', l ->> 'foto',
          'productos', coalesce(l -> 'productos', '[]'::jsonb)
        ) order by o)
      from jsonb_array_elements(c.looks) with ordinality as e(l, o)
      where l ->> 'foto' is not null
    ), '[]'::jsonb)
  )
  from public.cartas c
  where t is not null and c.token_publico = t and c.titulo is not null
$$;

revoke all on function public.carta_publica(uuid) from public;
grant execute on function public.carta_publica(uuid) to anon, authenticated;
