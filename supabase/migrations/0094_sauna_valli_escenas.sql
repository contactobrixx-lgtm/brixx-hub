-- =====================================================================
-- Brixx Hub — 0094: portada con escenas para la landing de Sauna Valli
--
-- Los socios pidieron que la landing de la sauna de Alessandro se parezca a una referencia de webs de viajes:
-- portada a todo el ancho que cambia de escena (exterior, interior, proyecto) con un título gigante, las escenas
-- en círculos a la derecha, niebla que se funde con la página, barra de reserva flotante (dónde, día, tiempo,
-- personas) y las paradas del mapa como tarjetas con foto. El diseño es código (DemoArmada + Escenas.tsx); acá
-- solo se le suman los textos de las escenas (contenido.escenas), en italiano, como la demo.
-- Solo si la demo todavía no tiene escenas. Idempotente.
-- =====================================================================
update public.demos_armadas
   set contenido = contenido || jsonb_build_object('escenas', $json${"items": [{"grande": "Sauna Valli", "titulo": "Il calore del legno", "texto": "Una sauna su ruote che ogni due settimane si sposta in una valle nuova.", "path": "/material/demo-sauna-valli/esterno.jpg"}, {"grande": "Tutta per voi", "titulo": "Un'ora privata", "texto": "Fino a sei persone, e quando arrivate è già calda.", "path": "/material/demo-sauna-valli/interno.jpg"}, {"grande": "Nata dal disegno", "titulo": "Progetto d'architetto", "texto": "Larice, pietra e vetro: pensata per il calore, costruita per viaggiare.", "path": "/material/demo-sauna-valli/progetto.jpg"}], "lugar": "Dove", "tappe_titulo": "Le prossime tappe.", "tappe_fotos": ["/material/demo-sauna-valli/esterno.jpg", "/material/demo-sauna-valli/interno.jpg", "/material/demo-sauna-valli/progetto.jpg"]}$json$::jsonb)
 where token_publico = '8d123aff-b0fc-4659-aa8a-cea6f3de17be'
   and not (contenido ? 'escenas');
