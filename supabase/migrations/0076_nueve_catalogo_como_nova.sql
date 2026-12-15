-- La demo de catálogo digital de Nueve Accesorios (carpeta de Hernán) pasa a abrir el
-- catálogo hecho con el diseño del de Nova Distribuidora: /material/catalogo-nueve.html.
-- El link de siempre (/d/<token>, "Ver demo" de la carpeta y la ficha de Demos web) lleva ahí.
-- Idempotente: si la demo no existe o ya apunta a la página, no cambia nada.
update demos_armadas
set contenido = coalesce(contenido, '{}'::jsonb) || '{"pagina": "/material/catalogo-nueve.html"}'::jsonb
where id = '9fe24bf8-135d-41f6-8cd3-015dddfb3168'
  and coalesce(contenido->>'pagina', '') <> '/material/catalogo-nueve.html';

update fichas f
set descripcion = 'Catálogo digital con el diseño del de Nova: precios para consumidor final y para técnicos y mayoristas, descuentos por cantidad, pedido en PDF por WhatsApp y panel del dueño. Productos y precios de ejemplo.'
from demos_armadas d
where d.id = '9fe24bf8-135d-41f6-8cd3-015dddfb3168'
  and f.id = d.ficha_id
  and f.descripcion is distinct from 'Catálogo digital con el diseño del de Nova: precios para consumidor final y para técnicos y mayoristas, descuentos por cantidad, pedido en PDF por WhatsApp y panel del dueño. Productos y precios de ejemplo.';
