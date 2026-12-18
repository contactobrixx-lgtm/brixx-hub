-- =====================================================================
-- Brixx Hub — 0100: Sauna Valli, las secciones 01 y 02 juntas en un solo recorrido de 5 etapas
--
-- Los socios pidieron unir "Un'ora tutta vostra…" (01) y "Disegnata da un architetto…" (02) en una sola sección
-- que avanza con el scroll y cuenta las etapas con transiciones (inspiradas en videos de referencia que mandaron):
--   1. Il disegno: la maqueta se dibuja con líneas que brillan
--   2. Prende forma: el dibujo se raja y se cae a pedazos; la sauna armada gira con el scroll
--   3. Dentro: la cámara entra por la puerta y se camina por el interior con el scroll
--   4. In montagna: la cámara sale por la ventana y se ve la sauna en el paisaje
--   5. Valle dopo valle: el paisaje se recorre de lado y la sauna pasa por las paradas del mapa
-- El diseño es código (Recorrido.tsx); acá van los textos en italiano, el efecto de cada etapa y dos videos de
-- referencia nuevos en el material (public/material/demo-sauna-valli/recorrido/), para reemplazar por los reales
-- de Alessandro. Solo si la demo todavía no tiene este recorrido. Idempotente.
-- =====================================================================
update public.demos_armadas d
   set material = coalesce(d.material, '[]'::jsonb) || coalesce((
         select jsonb_agg(n)
           from jsonb_array_elements($json$[{"path": "/material/demo-sauna-valli/recorrido/armata.jpg", "video": "/material/demo-sauna-valli/recorrido/armata.mp4", "nombre": "Sauna armata (riferimento)", "ancho": 720, "alto": 780, "de": "socio"}, {"path": "/material/demo-sauna-valli/recorrido/dentro.jpg", "video": "/material/demo-sauna-valli/recorrido/dentro.mp4", "nombre": "Dentro (riferimento)", "ancho": 600, "alto": 1000, "de": "socio"}]$json$::jsonb) n
          where not exists (select 1 from jsonb_array_elements(coalesce(d.material, '[]'::jsonb)) m where m ->> 'path' = n ->> 'path')
       ), '[]'::jsonb),
       contenido = jsonb_set(d.contenido, '{secciones}', jsonb_build_array($json${"titulo": "Dal disegno alla montagna.", "texto": "Disegnata da un architetto, costruita per viaggiare: così nasce la sauna e così arriva fino a te.", "puntos": [], "etiquetas": ["Larice", "Pietra locale", "Vetro temperato", "Stufa a legna", "Su ruote"], "indice": -1, "path": "/material/demo-sauna-valli/progetto.jpg", "recorrido": {"pasos": [{"titulo": "Il disegno", "texto": "Tutto parte da un foglio: proporzioni pensate per il calore e per stare comodi in sei.", "path": "/material/demo-sauna-valli/progetto.jpg", "efecto": "dibujo"}, {"titulo": "Prende forma", "texto": "Larice, vetro temperato e una struttura leggera su ruote: il disegno diventa una sauna vera.", "path": "/material/demo-sauna-valli/recorrido/armata.jpg", "efecto": "grietas", "scrub": true, "origen": "50% 45%", "materiales": true}, {"titulo": "Dentro", "texto": "Stufa a legna, luce calda e una vetrata sul paesaggio. Un'ora solo per voi: quando arrivate è già calda.", "path": "/material/demo-sauna-valli/recorrido/dentro.jpg", "efecto": "entrar", "scrub": true}, {"titulo": "In montagna", "texto": "La portiamo dove c'è silenzio: neve, lago e un tuffo tra un giro e l'altro.", "path": "/material/demo-sauna-valli/esterno.jpg", "efecto": "alejar", "origen": "64% 56%"}, {"titulo": "Valle dopo valle", "texto": "Ogni due settimane si sposta in una valle nuova: guarda dove si trova oggi e dove andrà.", "path": "/material/demo-sauna-valli/esterno.jpg", "efecto": "viaje"}]}}$json$::jsonb))
 where d.token_publico = '8d123aff-b0fc-4659-aa8a-cea6f3de17be'
   and not exists (
         select 1
           from jsonb_array_elements(coalesce(d.contenido -> 'secciones', '[]'::jsonb)) s,
                jsonb_array_elements(coalesce(s -> 'recorrido' -> 'pasos', '[]'::jsonb)) p
          where p ->> 'efecto' = 'viaje'
       );
