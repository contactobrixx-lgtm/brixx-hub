-- =====================================================================
-- Brixx Hub — 0054: la carta digital de Moritz se sirve desde el hub
--
-- La ficha de la 0010 apuntaba a moritzdigital.netlify.app, que nunca se
-- publicó. La carta (un solo HTML con imágenes y video embebidos) ahora vive
-- en public/material/carta-moritz.html, la sirve Vercel con el hub, y la ficha
-- pasa a activa. Si la ficha no existe (se borró), se crea.
-- Idempotente.
-- =====================================================================
do $$
declare
  v_ficha uuid;
begin
  select id into v_ficha
    from public.fichas
   where url in ('https://moritzdigital.netlify.app/', '/material/carta-moritz.html')
   order by (url = '/material/carta-moritz.html') desc
   limit 1;

  if v_ficha is null then
    insert into public.fichas (seccion, nombre, cliente, categoria, descripcion, url, modo_apertura, estado, etiquetas, orden)
    values ('demo', 'Moritz — Carta digital', 'Moritz', 'Carta digital',
            'Carta digital con QR para Moritz Social Club (lounge bar, restaurant y café, Yerba Buena): favoritos de la casa, '
            || 'carta completa con detalle, opciones y precios, platos en video, mi selección para mostrar al mozo y asistente.',
            '/material/carta-moritz.html', 'iframe', 'activo',
            array['carta digital', 'qr', 'gastronomía'],
            coalesce((select max(orden) from public.fichas where seccion = 'demo'), 0) + 1);
  else
    update public.fichas
       set url = '/material/carta-moritz.html',
           modo_apertura = 'iframe',
           estado = 'activo'
     where id = v_ficha;
  end if;
end $$;
