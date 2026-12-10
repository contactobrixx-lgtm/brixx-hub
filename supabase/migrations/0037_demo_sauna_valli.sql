-- =====================================================================
-- Brixx Hub — 0037: ficha de la demo "Sauna Valli" (Alessandro Valli)
--
-- Landing con video animado (zona, exterior e interior de la sauna móvil),
-- mapa con dónde está la sauna y sus próximas paradas, reserva por hora
-- con margen de calentamiento y pago de mentira (tarjeta, PayPal, Revolut).
-- Vive en public/material/ (la sirve Vercel con el hub). Con "cliente" se
-- vincula sola a la carpeta de Alessandro (desde la 0035 no lo mueve de etapa).
-- Idempotente: no la vuelve a crear si ya existe una ficha con esa URL.
-- =====================================================================
insert into public.fichas (seccion, nombre, cliente, categoria, descripcion, url, modo_apertura, estado, etiquetas)
select
  'demo',
  'Sauna Valli · Mapa y reservas por hora',
  'Alessandro Valli',
  'Reservas',
  'Demo en italiano para la sauna móvil de Alessandro: video de la zona, el exterior y el interior, mapa con dónde está hoy y sus próximas paradas, reserva por hora con calentamiento y pago (de mentira). Lugares, precios y disponibilidad de ejemplo.',
  '/material/demo-sauna-valli.html',
  'iframe',
  'en_desarrollo',
  array['reservas', 'mapa', 'pagos']
where not exists (select 1 from public.fichas where url = '/material/demo-sauna-valli.html');
