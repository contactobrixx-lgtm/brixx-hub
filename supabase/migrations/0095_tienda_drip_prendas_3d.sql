-- Drip Store (y su plantilla "Ecommerce Moda"): modelos 3D de tres prendas, hechos en Meshy por los socios y llevados a
-- su largo real (campera 62 cm, tapado 98 cm, puffer 80 cm) con el recorte mínimo. Son archivos del sitio
-- (public/material/tienda-drip/), no del bucket. Los usa "Ver en 3D" y el probador.
-- El puffer pasa de 64 a 80 cm de largo (con la capucha): con 64 quedaba chico al lado de la foto del look (las mangas
-- llegan a la muñeca y el cuerpo, abajo de la cintura).
update public.cartas c
set platos = (
  select jsonb_agg(
    case p->>'id'
      when 'drip-campera-rayada' then p || jsonb_build_object('modelo', jsonb_build_object(
        'estado', 'listo', 'path', '/material/tienda-drip/campera-rayada.glb',
        'path_ios', '/material/tienda-drip/campera-rayada.usdz', 'real', true, 'creado', '2026-12-17T00:00:00Z'))
      when 'drip-tapado' then p || jsonb_build_object('modelo', jsonb_build_object(
        'estado', 'listo', 'path', '/material/tienda-drip/tapado-pied-de-poule.glb',
        'path_ios', '/material/tienda-drip/tapado-pied-de-poule.usdz', 'real', true, 'creado', '2026-12-17T00:00:00Z'))
      when 'drip-puffer-cuadros' then p || jsonb_build_object('medida', 80, 'modelo', jsonb_build_object(
        'estado', 'listo', 'path', '/material/tienda-drip/puffer-cuadros.glb',
        'path_ios', '/material/tienda-drip/puffer-cuadros.usdz', 'real', true, 'creado', '2026-12-17T00:00:00Z'))
      else p end
    order by o)
  from jsonb_array_elements(c.platos) with ordinality as t(p, o)
)
where c.tipo = 'tienda'
  and jsonb_typeof(c.platos) = 'array'
  and exists (select 1 from jsonb_array_elements(c.platos) p
              where p->>'id' in ('drip-campera-rayada', 'drip-tapado', 'drip-puffer-cuadros'));
