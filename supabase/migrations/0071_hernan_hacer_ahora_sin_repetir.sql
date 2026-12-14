-- Brixx Hub — 0071: Hernán (Distribuidora 9 de Julio), "Hacé ahora" y "Falta saber" sin repetirse.
-- "Hacé ahora" pasa a ser un checklist de tareas nuestras y "Falta saber" queda solo con preguntas para el cliente:
--  · la tarea de llamarlo ya no repite la pregunta de InfoManager (está en Falta saber) ni pide el nombre (ya lo tenemos);
--  · "¿Cómo se reparten el trabajo con Nati y con la propuesta de Matías?" sale de Falta saber: es la tarea de coordinar con ellos.
-- Cada tarea queda sin tildar y sin nota. Idempotente: solo actúa si todavía está la tarea que nombra InfoManager.
do $$
declare
  v_id uuid := 'cb3a32a3-7a56-4bd9-ad9c-cd9b768ff526';
begin
  if not exists (select 1 from prospectos where id = v_id and (sintesis->'hacer_ahora')::text ilike '%infomanager%') then
    raise notice '0071: nada que cambiar en la carpeta de Hernán';
    return;
  end if;

  update prospectos p
     set sintesis = jsonb_set(
           jsonb_set(
             p.sintesis,
             '{hacer_ahora}',
             (select coalesce(jsonb_agg(
                       (case when x->>'accion' ilike '%infomanager%'
                             then x || jsonb_build_object('accion', 'Llamarlo para completar Instagram y web y resolver lo de Falta saber.')
                             else x end)
                       || jsonb_build_object('hecho', false, 'nota', '')
                       order by ord), '[]'::jsonb)
                from jsonb_array_elements(p.sintesis->'hacer_ahora') with ordinality as t(x, ord))),
           '{falta_saber}',
           (select coalesce(jsonb_agg(q order by ord), '[]'::jsonb)
              from jsonb_array_elements(coalesce(p.sintesis->'falta_saber', '[]'::jsonb)) with ordinality as t(q, ord)
             where not (q #>> '{}' ilike '%reparten el trabajo%')))
   where p.id = v_id;
end $$;
