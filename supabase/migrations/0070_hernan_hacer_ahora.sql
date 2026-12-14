-- Brixx Hub — 0070: Hernán (Distribuidora 9 de Julio), "Hacé ahora" al día con su propuesta.
-- El paso de mandarle la propuesta seguía diciendo "empezando por Instagram de marca y Marketplace", que ya no es la
-- etapa 1 (ahora son las herramientas de contenido para quien maneja sus redes, y el catálogo digital va en la etapa 2).
-- Idempotente: solo cambia el ítem que todavía nombra Marketplace.
do $$
declare
  v_id uuid;
begin
  select id into v_id from prospectos where id = 'cb3a32a3-7a56-4bd9-ad9c-cd9b768ff526';
  if v_id is null then
    raise notice '0070: no está la carpeta de Hernán';
    return;
  end if;

  update prospectos p
     set sintesis = jsonb_set(
           p.sintesis,
           '{hacer_ahora}',
           (select coalesce(jsonb_agg(
                     case when x->>'accion' ilike '%marketplace%'
                          then x || jsonb_build_object('accion',
                            'Mandarle la propuesta por etapas, empezando por las herramientas de contenido para Nati (etapa 1) y con el catálogo digital como etapa 2, con la hoja de ruta completa.')
                          else x end
                     order by ord), '[]'::jsonb)
              from jsonb_array_elements(p.sintesis->'hacer_ahora') with ordinality as t(x, ord)))
   where p.id = v_id
     and jsonb_typeof(p.sintesis->'hacer_ahora') = 'array'
     and (p.sintesis->'hacer_ahora')::text ilike '%marketplace%';
end $$;
