-- Video explicativo de Eddie's (public/material/video-eddies.html + .mp4 + .jpg):
-- 1) va en la propuesta "Carta digital 3D para Eddie's" ("Cómo funcionaría"), que antes no tenía video;
-- 2) queda como ficha en Demos web, junto a la carta del mismo cliente.
-- Idempotente: no pisa un video que ya se haya cargado a mano y no duplica la ficha.

do $$
declare
  v_eddies uuid;
begin
  select id into v_eddies
    from public.prospectos
   where public.nombre_comparable(coalesce(empresa, '')) like 'eddie%'
      or public.nombre_comparable(coalesce(nombre, '')) like 'eddie%'
   order by created_at
   limit 1;

  if v_eddies is not null then
    update public.cotizaciones
       set video_url = '/material/video-eddies.html',
           propuesta = coalesce(propuesta, '{}'::jsonb) - 'sin_video'
     where prospecto_id = v_eddies
       and titulo = 'Carta digital 3D para Eddie''s'
       and coalesce(video_url, '') = '';
  end if;

  if not exists (select 1 from public.fichas where url = '/material/video-eddies.html') then
    insert into public.fichas (seccion, nombre, cliente, categoria, descripcion, url, modo_apertura, estado, etiquetas, orden)
    values ('demo', 'Eddie''s — Video de la carta 3D', 'Eddie''s', 'Video explicativo',
            'Video vertical de 1:17 para los dueños: las burgers en 3D, "Ver en tu mesa" con realidad aumentada '
            || 'y el pedido por WhatsApp, con voz y música. Para mandar por WhatsApp o subir a historias.',
            '/material/video-eddies.html', 'iframe', 'en_desarrollo',
            array['video', '3d', 'carta digital', 'gastronomía'],
            coalesce((select max(orden) from public.fichas where seccion = 'demo'), 0) + 1);
  end if;
end $$;
