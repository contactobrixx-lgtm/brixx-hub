-- Hernán Oyarzabal: dentro de la etapa 3, el CRM va antes que el bot de WhatsApp.
-- El CRM ordena a quienes cotizan desde el catálogo de la etapa 2; cuando llega el bot,
-- ya tiene dónde anotar cada consulta y a quién derivar. Idempotente: solo reordena.
update public.prospectos p
set sintesis = jsonb_set(p.sintesis, '{soluciones}', (
  select coalesce(jsonb_agg(e order by
           coalesce((substring(e->>'solucion' from '^Etapa\s+(\d+)'))::int, 99),
           case when e->>'servicio' ilike 'crm%' then 0
                when e->>'servicio' ilike 'bot%' then 1
                else 2 end,
           o), '[]'::jsonb)
  from jsonb_array_elements(p.sintesis->'soluciones') with ordinality as t(e, o)
))
where p.id = 'cb3a32a3-7a56-4bd9-ad9c-cd9b768ff526'
  and jsonb_typeof(p.sintesis->'soluciones') = 'array';
