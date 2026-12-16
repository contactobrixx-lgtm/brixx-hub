-- El video del plan de Nueve Accesorios (/material/video-nueve.mp4 y su versión vertical) se rehízo con el estilo
-- del video de Eddie's, que los socios eligieron como estándar de brixx para los videos hechos a mano: fondo oscuro
-- con rayos del color de la marca, títulos grandes con las palabras clave en color, el catálogo real de Nueve
-- grabado andando dentro de un iPhone, WhatsApp, Instagram y el panel, y cierre "Empecemos por la base." con QR.
-- Misma voz y mismo guion. El archivo es el mismo: acá solo se actualiza la fila de la carpeta. Idempotente.
update public.videos
   set created_at = '2026-12-16T18:00:00-03:00',
       updated_at = '2026-12-16T18:00:00-03:00',
       correcciones = coalesce(correcciones, '{}'::jsonb) || jsonb_build_object(
         'texto', 'Nueva versión con el estilo del video de Eddie''s: títulos grandes con las palabras clave en el '
                  || 'naranja de Nueve, el catálogo real andando en un iPhone (pasa a mayorista, baja el precio por '
                  || 'cantidad y el pedido sale por WhatsApp), la foto que pasa a estudio y sale a Instagram, las '
                  || 'campañas y los que cotizaron, el asistente atendiendo a Diego, los chats que vuelan a un solo '
                  || 'panel, lo que ve Hernán a la mañana y las 4 etapas con el QR al catálogo.',
         'estilo', 'eddies', 'fecha', '2026-12-16T18:00:00-03:00', 'por', 'brixx')
 where archivo_path = '/material/video-nueve.mp4'
   and coalesce(correcciones->>'estilo', '') <> 'eddies';
