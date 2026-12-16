-- =====================================================================
-- Brixx Hub — 0089: los dos videos "Plan" de Nueve, en 6 etapas
--
-- Cheky y Pato hicieron cada uno su video del plan de Nueve Accesorios y los quieren ver los dos para compararlos:
--   · "Plan completo de Nueve · Pato": el de estilo Eddie's (/material/video-nueve.mp4, el de la propuesta).
--   · "Plan completo de Nueve · Cheky": el de estilo azul con subtítulos palabra por palabra, que la 0086 había
--     reemplazado en la misma ruta; vuelve en /material/video-nueve-cheky.mp4 (+ vertical) como fila propia.
-- Los dos pasan a las 6 etapas de la propuesta (herramientas, catálogo, Meta Ads, CRM, asistente y gestión), con voz
-- nueva. Los dos son versiones del mismo video original (base_id), así el original deja de listarse.
-- Idempotente.
-- =====================================================================
do $$
declare
  v_prospecto uuid := 'cb3a32a3-7a56-4bd9-ad9c-cd9b768ff526';
  v_pato public.videos%rowtype;
  v_texto text := 'Las 6 etapas de la propuesta: herramientas de contenido, catálogo digital aparte, Meta Ads, CRM y '
                  || 'seguimiento, asistente de WhatsApp y gestión integral, con voz nueva.';
begin
  select * into v_pato from public.videos where archivo_path = '/material/video-nueve.mp4' order by created_at limit 1;
  if v_pato.id is null then
    raise notice '0089: no está el video del plan de Nueve';
    return;
  end if;

  update public.videos
     set titulo = 'Plan completo de Nueve · Pato',
         created_at = '2026-12-16T21:00:00-03:00',
         updated_at = '2026-12-16T21:00:00-03:00',
         correcciones = coalesce(correcciones, '{}'::jsonb) || jsonb_build_object(
           'texto', 'Versión de Pato, con el estilo del video de Eddie''s. ' || v_texto,
           'fecha', '2026-12-16T21:00:00-03:00', 'por', 'Pato', 'etapas', 6)
   where id = v_pato.id
     and coalesce(correcciones ->> 'etapas', '') <> '6';

  if not exists (select 1 from public.videos where archivo_path = '/material/video-nueve-cheky.mp4') then
    insert into public.videos (prospecto_id, titulo, enfoque, estado, guion, audios, con_voz, pedido_por,
                               base_id, correcciones, archivo_path, created_at, updated_at)
    values (
      coalesce(v_pato.prospecto_id, v_prospecto),
      'Plan completo de Nueve · Cheky',
      'cliente', 'listo', null, '[]'::jsonb, true, 'brixx',
      v_pato.base_id,
      jsonb_build_object(
        'texto', 'Versión de Cheky, con el estilo azul de subtítulos palabra por palabra: la estructura de Nueve '
                 || 'animada, la foto que pasa a estudio y sale a Instagram por el calendario, el catálogo real en la '
                 || 'compu y el celular, el asistente y el panel. ' || v_texto,
        'links', '[]'::jsonb, 'imagenes', '[]'::jsonb,
        'fecha', '2026-12-16T21:00:00-03:00', 'por', 'Cheky', 'etapas', 6),
      '/material/video-nueve-cheky.mp4',
      '2026-12-16T21:01:00-03:00', '2026-12-16T21:01:00-03:00'
    );
  end if;
end $$;
