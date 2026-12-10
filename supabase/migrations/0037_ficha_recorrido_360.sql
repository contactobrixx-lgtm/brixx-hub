-- =====================================================================
-- Brixx Hub — 0037: ficha de la demo "Recorrido 360 · Casa con pileta"
--
-- El recorrido (6 ambientes 360 generados con IA, visor Pannellum) vive
-- en public/material/recorrido-360/ y lo sirve Vercel con el hub.
-- Va en Demos web como solución demo de "Propiedad interactiva": copia el
-- cliente de esa ficha (así quedan agrupadas) y se ubica justo después,
-- a su derecha en el grupo. Si esa ficha no existe, queda suelta.
-- Idempotente: no la vuelve a crear si ya hay una ficha con esa URL.
-- =====================================================================
with base as (
  select cliente, orden
  from public.fichas
  where nombre_comparable(nombre) like '%propiedadinteractiva%'
     or nombre_comparable(coalesce(cliente, '')) like '%propiedadinteractiva%'
  order by (seccion = 'demo') desc, orden
  limit 1
)
insert into public.fichas (seccion, nombre, cliente, categoria, descripcion, url, modo_apertura, estado, etiquetas, orden)
select
  'demo',
  'Recorrido 360 · Casa con pileta',
  (select cliente from base),
  'Solución demo',
  'Recorrido virtual 360 de una casa completa (frente, living, cocina y comedor, galería con pileta, dormitorio y baño), con flechas para pasar de un ambiente a otro y puntos con lo destacado. Imágenes generadas con IA, a modo de ejemplo.',
  '/material/recorrido-360/index.html',
  'iframe',
  'activo',
  array['360', 'inmobiliaria', 'recorrido virtual', 'demo'],
  coalesce((select orden from base), 0) + 1
where not exists (select 1 from public.fichas where url = '/material/recorrido-360/index.html');
