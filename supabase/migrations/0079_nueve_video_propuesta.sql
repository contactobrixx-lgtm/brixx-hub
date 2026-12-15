-- Video de la propuesta de Nueve Accesorios (public/material/video-nueve.html + .mp4 horizontal y vertical):
-- 1) va en las propuestas abiertas de Hernán ("Cómo funcionaría"), en lugar del video armado automático;
-- 2) queda como ficha en Demos web, junto al catálogo del mismo cliente.
-- Idempotente: no pisa un video propio cargado a mano (otro link) y no duplica la ficha.

do $$
declare
  v_prospecto uuid := 'cb3a32a3-7a56-4bd9-ad9c-cd9b768ff526';
begin
  if not exists (select 1 from public.prospectos where id = v_prospecto) then
    return;
  end if;

  update public.cotizaciones
     set video_url = '/material/video-nueve.html',
         propuesta = coalesce(propuesta, '{}'::jsonb) - 'sin_video'
   where prospecto_id = v_prospecto
     and estado in ('borrador', 'enviada', 'aceptada')
     and (coalesce(video_url, '') = '' or video_url = '/material/video-nueve.html');

  if not exists (select 1 from public.fichas where url = '/material/video-nueve.html') then
    insert into public.fichas (seccion, nombre, cliente, categoria, descripcion, url, modo_apertura, estado, etiquetas, orden)
    select 'demo', 'Nueve Accesorios — Video del plan', coalesce(nullif(p.empresa, ''), p.nombre), 'Video explicativo',
           'Video con voz y subtítulos del plan completo en 4 etapas: contenido, catálogo digital con Meta Ads y CRM, '
           || 'asistente de WhatsApp y gestión integral. Horizontal para la propuesta; vertical en ?formato=vertical.',
           '/material/video-nueve.html', 'iframe', 'en_desarrollo',
           array['video', 'catálogo', 'mayorista'],
           coalesce((select max(orden) from public.fichas where seccion = 'demo'), 0) + 1
      from public.prospectos p
     where p.id = v_prospecto;
  end if;
end $$;
