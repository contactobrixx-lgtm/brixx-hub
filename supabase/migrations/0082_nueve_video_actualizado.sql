-- El video del plan de Nueve Accesorios (/material/video-nueve.mp4, 0079/0080) se rehízo con los pedidos de los
-- socios: arranque con la estructura de Nueve animada, la etapa de contenido con la foto que entra al calendario
-- de publicaciones y sale a Instagram según el análisis de redes, el catálogo real andando en la compu y en el
-- celular, el asistente de WhatsApp y el panel. El archivo es el mismo: acá solo se actualiza la fila de la
-- carpeta (fecha y qué cambió), así en "Videos" aparece como la versión del 16 dic. Idempotente.
update public.videos
   set created_at = '2026-12-16T12:00:00-03:00',
       updated_at = '2026-12-16T12:00:00-03:00',
       correcciones = coalesce(correcciones, '{}'::jsonb) || jsonb_build_object(
         'texto', 'Nueva versión: arranca con la estructura de Nueve (productos, técnicos, mayoristas y consumidor '
                  || 'final, el equipo); en contenido, la foto del celular pasa a foto de estudio, entra al '
                  || 'calendario de publicaciones y sale a Instagram según el análisis de redes y de la competencia; '
                  || 'el catálogo real andando en la compu y en el celular; el asistente de WhatsApp atendiendo a un '
                  || 'técnico, el paso de los chats a un solo panel y el panel por vendedor.',
         'fecha', '2026-12-16T12:00:00-03:00', 'por', 'brixx')
 where archivo_path = '/material/video-nueve.mp4'
   and created_at < '2026-12-16T00:00:00-03:00';
