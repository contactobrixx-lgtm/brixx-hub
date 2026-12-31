-- Energía con Litio: la solución de la etapa 1 (Tienda online) no repite lo de los 3 nombres alternativos,
-- que ya se entiende con "nombre provisorio" (y está como tarea en Hacé ahora). Idempotente.
do $$
declare
  pid uuid := '1c0c0933-a74e-4a71-af88-e26919534109';
  viejo text := '; en paralelo, 3 nombres alternativos con dominio y usuario disponibles.';
begin
  update prospectos p
     set sintesis = jsonb_set(
           p.sintesis,
           '{soluciones}',
           (select coalesce(jsonb_agg(
                     case when s ? 'solucion'
                          then jsonb_set(s, '{solucion}', to_jsonb(replace(s->>'solucion', viejo, '.')))
                          else s end
                     order by n), '[]'::jsonb)
              from jsonb_array_elements(p.sintesis->'soluciones') with ordinality as e(s, n)))
   where p.id = pid
     and jsonb_typeof(p.sintesis->'soluciones') = 'array'
     and (p.sintesis->'soluciones')::text like '%' || viejo || '%';

  -- Las demos y los checklists se vinculan por el texto de la solución
  update demos_armadas set solucion = replace(solucion, viejo, '.') where prospecto_id = pid and solucion like '%' || viejo || '%';
  update soluciones_trabajo set solucion = replace(solucion, viejo, '.') where prospecto_id = pid and solucion like '%' || viejo || '%';
end $$;
