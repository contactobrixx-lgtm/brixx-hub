-- =====================================================================
-- Brixx Hub — 0052: Tienda 3D (e-commerce) en Cartas 3D
--
-- Una carta puede ser de un bar (como hasta ahora) o de una tienda: los
-- mismos productos con foto, video y 3D, pero con "Ver en tu casa",
-- "Comprar por WhatsApp" y la medida real de cada producto (platos[].medida,
-- en cm: el lado más largo) para que la realidad aumentada lo muestre a
-- tamaño real.
-- - cartas.tipo: bar | tienda (los socios lo pueden cambiar).
-- - carta_publica(token) devuelve también tipo y la medida de cada producto.
-- Idempotente.
-- =====================================================================

alter table public.cartas add column if not exists tipo text not null default 'bar';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'cartas_tipo_check') then
    alter table public.cartas add constraint cartas_tipo_check check (tipo in ('bar', 'tienda'));
  end if;
end
$$;

grant update (tipo) on public.cartas to authenticated;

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
  'Tienda 3D para e-commerce',
  'Tiendas online y locales: zapatillas, ropa, deco, muebles, tecnología',
  'Cada producto en 3D: el cliente lo gira con el dedo y lo ve en su casa a tamaño real con realidad aumentada, desde la web o con un QR al lado del producto.',
  'Ver el producto en su casa antes de comprar baja las dudas y las devoluciones. La tienda paga todos los meses por sumar productos nuevos en 3D.',
  $j$[
    {"titulo": "Tienda escrita por Claude", "detalle": "Categorías, descripciones y precios a partir de la lista de productos.", "estado": "hecho"},
    {"titulo": "Modelo 3D por producto", "detalle": "Con Meshy (varias fotos del producto) o escaneado; se sube desde el hub.", "estado": "en_curso"},
    {"titulo": "Ver en tu casa a tamaño real", "detalle": "Cada producto con su medida real en cm.", "estado": "hecho"},
    {"titulo": "Link y QR por producto", "detalle": "Abre directo el producto, para ponerlo al lado del artículo en el local.", "estado": "en_curso"},
    {"titulo": "Botón en la web de la tienda", "detalle": "\"Ver en 3D\" dentro de Tienda Nube, Shopify o WooCommerce.", "estado": "pendiente"}
  ]$j$::jsonb,
  'en_desarrollo',
  'suscripcion',
  '/cartas',
  coalesce((select max(orden) from public.herramientas), 0) + 1
where not exists (select 1 from public.herramientas where nombre = 'Tienda 3D para e-commerce');
