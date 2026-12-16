-- =====================================================================
-- Brixx Hub — 0090: el plan de Nueve de Pato pasa al azul de brixx
--
-- Los videos que arma brixx llevan siempre la identidad de brixx (azul de marca, fondo carbón); el de Eddie's era solo
-- la referencia de estructura y flujo. "Plan completo de Nueve · Pato" (/material/video-nueve.mp4 + vertical) se
-- volvió a armar con el mismo contenido y la misma voz, en azul en lugar del naranja de Nueve.
-- Solo actualiza la fecha y qué cambió, así el panel lo muestra actualizado. Idempotente.
-- =====================================================================
update public.videos
   set updated_at = '2026-12-16T23:30:00-03:00',
       created_at = '2026-12-16T23:30:00-03:00',
       correcciones = coalesce(correcciones, '{}'::jsonb) || jsonb_build_object(
         'texto', 'Versión de Pato, con la estructura del video de Eddie''s y la identidad de brixx (azul de marca). '
                  || 'Las 6 etapas de la propuesta: herramientas de contenido, catálogo digital aparte, Meta Ads, '
                  || 'CRM y seguimiento, asistente de WhatsApp y gestión integral.',
         'fecha', '2026-12-16T23:30:00-03:00', 'por', 'Pato', 'color', 'brixx')
 where archivo_path = '/material/video-nueve.mp4'
   and coalesce(correcciones ->> 'color', '') <> 'brixx';
