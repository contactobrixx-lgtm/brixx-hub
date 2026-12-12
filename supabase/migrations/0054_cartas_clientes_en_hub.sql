-- =====================================================================
-- Brixx Hub — 0054: las cartas digitales de Moritz y Félix se sirven desde el hub
--
-- Las fichas de la 0009 (Félix: carta y panel del local) y la 0010 (Moritz: carta)
-- apuntaban a felixdigital / moritzdigital.netlify.app, que nunca se publicaron.
-- Ahora viven en public/material/ (las sirve Vercel con el hub):
--   /material/carta-moritz.html              (un solo HTML con imágenes y video)
--   /material/carta-felix/index.html         (carta)
--   /material/carta-felix/panel.html         (panel del local · demo: usuario Félix, contraseña demo)
-- Cada ficha pasa a apuntar ahí y queda activa; si no existe (se borró), se crea.
-- Idempotente.
-- =====================================================================
create or replace function pg_temp.carta_al_hub(
  p_vieja text, p_nueva text, p_nombre text, p_cliente text, p_descripcion text, p_etiquetas text[]
) returns void
language plpgsql
as $$
declare
  v_ficha uuid;
begin
  select id into v_ficha
    from public.fichas
   where url in (p_vieja, p_nueva)
   order by (url = p_nueva) desc
   limit 1;

  if v_ficha is null then
    insert into public.fichas (seccion, nombre, cliente, categoria, descripcion, url, modo_apertura, estado, etiquetas, orden)
    values ('demo', p_nombre, p_cliente, 'Carta digital', p_descripcion, p_nueva, 'iframe', 'activo', p_etiquetas,
            coalesce((select max(orden) from public.fichas where seccion = 'demo'), 0) + 1);
  else
    update public.fichas
       set url = p_nueva, modo_apertura = 'iframe', estado = 'activo'
     where id = v_ficha;
  end if;
end
$$;

select pg_temp.carta_al_hub(
  'https://moritzdigital.netlify.app/', '/material/carta-moritz.html',
  'Moritz — Carta digital', 'Moritz',
  'Carta digital con QR para Moritz Social Club (lounge bar, restaurant y café, Yerba Buena): favoritos de la casa, '
  || 'carta completa con detalle, opciones y precios, platos en video, mi selección para mostrar al mozo y asistente.',
  array['carta digital', 'qr', 'gastronomía']);

select pg_temp.carta_al_hub(
  'https://felixdigital.netlify.app/', '/material/carta-felix/index.html',
  'Félix — Carta digital', 'Félix',
  'Carta digital con QR para Félix Café & Tapeo (San Miguel de Tucumán): favoritos de la casa, carta completa con detalle '
  || 'y opciones, mi selección para mostrar al mozo, asistente y reseñas de Google.',
  array['carta digital', 'qr', 'gastronomía']);

select pg_temp.carta_al_hub(
  'https://felixdigital.netlify.app/panel.html', '/material/carta-felix/panel.html',
  'Félix — Panel del local', 'Félix',
  'Panel para el dueño: edición de precios y productos al instante, agotados, favoritos, historial de cambios y métricas. '
  || 'Demo: usuario Félix, contraseña demo.',
  array['carta digital', 'panel', 'métricas']);
