-- =====================================================================
-- Brixx Hub — 0081: los videos van en la carpeta del cliente, no en Demos web
--
-- Regla: un video explicativo (armado por el hub o hecho a mano) se ve siempre en el bloque "Videos" de la
-- carpeta del cliente (tabla videos). Demos web es solo para demos y sistemas.
--
-- Los videos hechos a mano que estaban como ficha de Demos web pasan a la carpeta, como hizo la 0080 con el de
-- Nueve Accesorios (fila de videos con archivo_path del sitio, sin guion, pedido_por = 'brixx'):
--   · Eddie's (0072): /material/video-eddies.mp4 (vertical).
--   · Alcione (0020): /material/setter-alcione-deco.mp4 (setter con IA).
-- Después se borran las fichas de video de Demos web (Eddie's, Alcione y Nueve, 0079). Las propuestas siguen
-- usando su video (video_url) como antes. Idempotente.
-- =====================================================================
do $$
declare
  v_eddies uuid;
  v_alcione uuid;
begin
  select id into v_eddies
    from public.prospectos
   where public.nombre_comparable(coalesce(empresa, '')) like 'eddie%'
      or public.nombre_comparable(coalesce(nombre, '')) like 'eddie%'
   order by created_at
   limit 1;

  select id into v_alcione
    from public.prospectos
   where public.nombre_comparable(coalesce(empresa, '')) like 'alcione%'
      or public.nombre_comparable(coalesce(nombre, '')) like 'alcione%'
   order by created_at
   limit 1;

  if v_eddies is not null and not exists (select 1 from public.videos where archivo_path = '/material/video-eddies.mp4') then
    insert into public.videos (prospecto_id, titulo, enfoque, estado, guion, audios, con_voz, pedido_por, archivo_path,
                               created_at, updated_at)
    values (v_eddies, 'Video de la carta 3D', 'cliente', 'listo', null, '[]'::jsonb, true, 'brixx',
            '/material/video-eddies.mp4', '2026-12-10T12:00:00-03:00', '2026-12-10T12:00:00-03:00');
  end if;

  if v_alcione is not null and not exists (select 1 from public.videos where archivo_path = '/material/setter-alcione-deco.mp4') then
    insert into public.videos (prospecto_id, titulo, enfoque, estado, guion, audios, con_voz, pedido_por, archivo_path,
                               created_at, updated_at)
    values (v_alcione, 'Setter con IA para Alcione Deco', 'cliente', 'listo', null, '[]'::jsonb, true, 'brixx',
            '/material/setter-alcione-deco.mp4', '2026-08-01T12:00:00-03:00', '2026-08-01T12:00:00-03:00');
  end if;

  -- Las fichas de video salen de Demos web (las claves foráneas que las nombran quedan en null solas)
  delete from public.fichas
   where url in ('/material/video-eddies.html', '/material/video-nueve.html', '/material/setter-alcione-deco.html');
end $$;
