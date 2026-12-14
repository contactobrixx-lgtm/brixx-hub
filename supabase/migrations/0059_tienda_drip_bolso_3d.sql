-- Drip Store: modelo 3D del Bolso de Viaje Château, hecho en Meshy y achicado (49 MB → 5 MB; el .usdz del iPhone 50 → 14 MB,
-- llevado a 50 cm). Es un archivo del sitio (public/material/tienda-drip/), no del bucket.
update public.cartas c
set platos = (
  select jsonb_agg(
    case when p->>'id' = 'drip-bolso-chateau'
      then p || jsonb_build_object('modelo', jsonb_build_object(
        'estado', 'listo', 'path', '/material/tienda-drip/bolso-chateau.glb',
        'path_ios', '/material/tienda-drip/bolso-chateau.usdz', 'real', true, 'creado', '2026-12-14T00:00:00Z'))
      else p end
    order by o)
  from jsonb_array_elements(c.platos) with ordinality as t(p, o)
)
where c.tipo = 'tienda'
  and jsonb_typeof(c.platos) = 'array'
  and exists (select 1 from jsonb_array_elements(c.platos) p where p->>'id' = 'drip-bolso-chateau');
