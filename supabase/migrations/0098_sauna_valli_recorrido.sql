-- Sauna Valli: la sección 02 ("Disegnata da un architetto…", la del render progetto.jpg) pasa a "Del dibujo a la obra":
-- un recorrido con el scroll (el dibujo → la sauna por fuera → por dentro), como el video de referencia de los socios.
-- Idempotente: solo la toca si todavía no tiene recorrido.
update public.demos_armadas d
set contenido = jsonb_set(
  d.contenido,
  array['secciones', s.i::text, 'recorrido'],
  $json${"pasos": [{"titulo": "Il disegno", "texto": "Tutto parte da un foglio: proporzioni pensate per il calore e per stare comodi in sei.", "path": "/material/demo-sauna-valli/progetto.jpg"}, {"titulo": "Il legno, fuori", "texto": "Larice che invecchia bene, pietra locale e una struttura leggera che viaggia su ruote.", "path": "/material/demo-sauna-valli/esterno.jpg"}, {"titulo": "Il calore, dentro", "texto": "Stufa a legna, luce calda e una vetrata sul paesaggio: quando arrivi è già pronta.", "path": "/material/demo-sauna-valli/interno.jpg"}]}$json$::jsonb
)
from (
  select (x.ord - 1) as i
  from public.demos_armadas dd,
       jsonb_array_elements(dd.contenido->'secciones') with ordinality as x(sec, ord)
  where dd.token_publico = '8d123aff-b0fc-4659-aa8a-cea6f3de17be'
    and x.sec->>'path' = '/material/demo-sauna-valli/progetto.jpg'
    and not (x.sec ? 'recorrido')
  limit 1
) s
where d.token_publico = '8d123aff-b0fc-4659-aa8a-cea6f3de17be';
