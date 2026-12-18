-- =====================================================================
-- Brixx Hub — 0097: video de demo de la tienda de Drip Store
--
-- Video hecho a mano (estructura de Eddie's, colores de brixx, 52 s, voz de Fran): la tienda online de Drip grabada
-- dentro de un iPhone (perchero, Ver en 3D, Ver en tu casa, Probate el look y el pedido por WhatsApp). Va en la
-- carpeta de Drip, como todo video (regla de la 0081): fila de videos con archivo_path del sitio, sin guion,
-- pedido_por = 'brixx'. Horizontal en /material/video-drip.mp4 y vertical en /material/video-drip-vertical.mp4.
-- Si todavía no hay carpeta de Drip, se crea en demo (ya se le mandó la tienda como demo).
-- La tienda ya no tiene la tela que se movía ni el probador: los socios los sacaron. Idempotente.
-- =====================================================================
do $$
declare
  v_drip uuid;
begin
  select id into v_drip
    from public.prospectos
   where public.nombre_comparable(coalesce(empresa, '')) like 'drip%'
      or public.nombre_comparable(coalesce(nombre, '')) like 'drip%'
   order by created_at
   limit 1;

  if v_drip is null then
    insert into public.prospectos (nombre, empresa, rubro, industria, etapa, moneda, notas, orden)
    values ('Drip Store', 'Drip Store', 'Tienda de ropa urbana', 'Moda', 'demo', 'USD',
            'Carpeta creada por brixx para guardar el video de demo de su tienda online 3D (ya se le mandó la tienda).', -1)
    returning id into v_drip;
  end if;

  if not exists (select 1 from public.videos where archivo_path = '/material/video-drip.mp4') then
    insert into public.videos (prospecto_id, titulo, enfoque, estado, guion, audios, con_voz, pedido_por, archivo_path,
                               created_at, updated_at)
    values (v_drip, 'Así funciona la tienda online de Drip', 'cliente', 'listo', null, '[]'::jsonb, true, 'brixx',
            '/material/video-drip.mp4', '2026-12-18T09:00:00-03:00', '2026-12-18T09:00:00-03:00');
  end if;
end $$;
