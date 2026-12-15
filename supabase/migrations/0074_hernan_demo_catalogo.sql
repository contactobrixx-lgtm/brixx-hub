-- Brixx Hub — 0074: la landing de Hernán (Distribuidora 9 de Julio) queda vinculada al catálogo digital.
-- La demo 9fe24bf8 muestra el catálogo digital con cotizador, pero se había armado con el texto de otra solución
-- de la carpeta (Meta Ads), así que en "Soluciones que le proponemos" aparecía "Ver demo" en Meta Ads y
-- "Armar demo" en el catálogo. Las demos se vinculan por el texto de la solución sin "Etapa N:": se le pone el
-- texto de la solución del catálogo y su servicio. Idempotente: si ya coincide, no cambia nada.
do $$
declare
  v_texto text;
begin
  select regexp_replace(x->>'solucion', '^\s*etapa\s+\d+\s*:\s*', '', 'i')
    into v_texto
    from prospectos p, jsonb_array_elements(p.sintesis->'soluciones') x
   where p.id = 'cb3a32a3-7a56-4bd9-ad9c-cd9b768ff526'
     and coalesce(x->>'servicio', '') ilike 'catálogo digital%'
   limit 1;

  if v_texto is null then
    raise notice '0074: no está la solución del catálogo digital en la carpeta de Hernán';
    return;
  end if;

  update demos_armadas
     set solucion = v_texto,
         servicio = 'Catálogo digital con cotizador automático'
   where id = '9fe24bf8-135d-41f6-8cd3-015dddfb3168'
     and solucion is distinct from v_texto;
end $$;
