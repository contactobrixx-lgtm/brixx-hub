-- El video del plan de Nueve Accesorios hecho a mano (0079, public/material/video-nueve.mp4) pasa también a la
-- lista de videos de la carpeta de Hernán, como "nueva versión" del primer video para el cliente:
-- una fila de videos con archivo_path = ruta del sitio (empieza con "/": no está en el bucket), sin guion,
-- pedido_por = 'brixx' (hecho a mano) y base_id = el video original. Idempotente.

do $$
declare
  v_prospecto uuid := 'cb3a32a3-7a56-4bd9-ad9c-cd9b768ff526';
  v_base uuid;
begin
  if not exists (select 1 from public.prospectos where id = v_prospecto) then
    return;
  end if;
  if exists (select 1 from public.videos where archivo_path = '/material/video-nueve.mp4') then
    return;
  end if;

  -- El original: de donde salen las versiones (la raíz del último video para el cliente)
  select coalesce(v.base_id, v.id) into v_base
    from public.videos v
   where v.prospecto_id = v_prospecto
     and coalesce(v.enfoque, 'cliente') = 'cliente'
   order by v.created_at desc
   limit 1;

  insert into public.videos (prospecto_id, titulo, enfoque, estado, guion, audios, con_voz, pedido_por,
                             base_id, correcciones, archivo_path, created_at, updated_at)
  values (
    v_prospecto,
    'Plan completo de Nueve, etapa por etapa',
    'cliente', 'listo', null, '[]'::jsonb, true, 'brixx',
    v_base,
    jsonb_build_object(
      'texto', 'Nueva versión hecha a mano con el estilo dinámico de brixx: explica el servicio entero etapa por '
               || 'etapa (contenido, catálogo con el cambio a mayorista, campañas y CRM, asistente de WhatsApp y '
               || 'gestión), sin precios. Horizontal para la propuesta y vertical para mostrarlo en el celular.',
      'links', '[]'::jsonb, 'imagenes', '[]'::jsonb,
      'fecha', '2026-12-15T12:00:00-03:00', 'por', 'brixx'),
    '/material/video-nueve.mp4',
    '2026-12-15T12:00:00-03:00', '2026-12-15T12:00:00-03:00'
  );
end $$;
