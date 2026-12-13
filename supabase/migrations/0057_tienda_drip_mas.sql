-- Drip Store (demo solo para los socios): suma la campera inflable a cuadros y el bolso de viaje, con un look
-- de cada uno. Fotos de referencia servidas desde el sitio (public/material/tienda-drip/). Solo agrega lo que
-- no está (por id): correrla dos veces deja lo mismo y no toca lo que se haya cambiado desde el hub.

with nuevos(orden, item) as (
  values
    (1, jsonb_build_object(
      'id', 'drip-puffer-cuadros', 'categoria', 'Camperas', 'nombre', 'Campera Inflable Príncipe de Gales',
      'descripcion', 'Inflable de paño a cuadros marrón con línea azul, capucha alta, cierre metálico y puños de punto. Calce corto y amplio.',
      'precio', 249000, 'medida', 64, 'indicacion', 'Foto de referencia cargada a mano.',
      'foto', jsonb_build_object('estado', 'listo', 'path', '/material/tienda-drip/puffer-cuadros.jpg', 'real', true),
      'video', null, 'modelo', null)),
    (2, jsonb_build_object(
      'id', 'drip-bolso-chateau', 'categoria', 'Bolsos', 'nombre', 'Bolso de Viaje Château',
      'descripcion', 'Bolso de cuero grabado con monograma, bordes y manijas bordó, correa regulable y parches bordados de viaje.',
      'precio', 219000, 'medida', 50, 'indicacion', 'Foto de referencia cargada a mano.',
      'foto', jsonb_build_object('estado', 'listo', 'path', '/material/tienda-drip/bolso-chateau.jpg', 'real', true),
      'video', null, 'modelo', null))
)
update public.cartas c
set platos = coalesce(c.platos, '[]'::jsonb) || coalesce((
  select jsonb_agg(n.item order by n.orden) from nuevos n
  where not exists (select 1 from jsonb_array_elements(coalesce(c.platos, '[]'::jsonb)) p where p->>'id' = n.item->>'id')
), '[]'::jsonb)
where c.tipo = 'tienda'
  and (lower(c.titulo) like '%drip store%' or lower(c.nombre) like '%drip%');

with nuevos(orden, item) as (
  values
    (1, jsonb_build_object('id', 'drip-look-4', 'nombre', 'Inflable y pinzas',
      'foto', '/material/tienda-drip/look-puffer.jpg',
      'productos', jsonb_build_array('drip-puffer-cuadros', 'drip-pantalon-sastrero'))),
    (2, jsonb_build_object('id', 'drip-look-5', 'nombre', 'De viaje',
      'foto', '/material/tienda-drip/look-bolso.jpg',
      'productos', jsonb_build_array('drip-bolso-chateau')))
)
update public.cartas c
set looks = coalesce(c.looks, '[]'::jsonb) || coalesce((
  select jsonb_agg(n.item order by n.orden) from nuevos n
  where not exists (select 1 from jsonb_array_elements(coalesce(c.looks, '[]'::jsonb)) l where l->>'id' = n.item->>'id')
), '[]'::jsonb)
where c.tipo = 'tienda'
  and (lower(c.titulo) like '%drip store%' or lower(c.nombre) like '%drip%');
