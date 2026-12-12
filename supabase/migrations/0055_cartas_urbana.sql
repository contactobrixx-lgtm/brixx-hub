-- =====================================================================
-- Brixx Hub — 0054: Tienda 3D con diseño "urbana" (ropa urbana y moda)
--
-- Una tienda puede tener dos diseños públicos:
-- - running (el de siempre): marca premium de deporte.
-- - urbana: ropa urbana y de moda, interactiva: las prendas cuelgan de un
--   perchero y la que se elige pasa adelante; y "Probate el look": una fila
--   de personas de cuerpo entero con distintos outfits, con las prendas de
--   cada look al costado.
-- - cartas.diseno: 'running' | 'urbana'. Lo cambian los socios (grant por
--   columna, como el resto de los datos de la carta).
-- - cartas.looks: [{id, nombre, foto (ruta en el bucket), productos: [id de
--   plato]}]. Los escribe la función agentes (accion looks_carta).
-- - carta_publica(token) devuelve también el diseño y los looks con foto.
-- Idempotente.
-- =====================================================================

alter table public.cartas add column if not exists diseno text not null default 'running';
alter table public.cartas add column if not exists looks jsonb not null default '[]'::jsonb;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'cartas_diseno_valido') then
    alter table public.cartas add constraint cartas_diseno_valido check (diseno in ('running', 'urbana'));
  end if;
end $$;

grant update (diseno) on public.cartas to authenticated;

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
