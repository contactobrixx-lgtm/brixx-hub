-- Hernán Oyarzabal: el CRM (base de quienes cotizaron y no compraron) pasa al final de la etapa 2,
-- después del catálogo y de Meta Ads, que son los que generan esas cotizaciones. La etapa 3 queda con el bot.
-- Idempotente: renumera el CRM a la etapa 2 y reordena por etapa, con el CRM último dentro de la 2.
update public.prospectos p
set sintesis = jsonb_set(p.sintesis, '{soluciones}', (
  select coalesce(jsonb_agg(x.e order by x.n, x.crm, x.o), '[]'::jsonb)
  from (
    select case when e->>'servicio' ilike 'crm%'
                then jsonb_set(e, '{solucion}', to_jsonb('Etapa 2: ' || regexp_replace(e->>'solucion', '^\s*etapa\s+\d+\s*[:.\-–—]\s*', '', 'i')))
                else e end as e,
           case when e->>'servicio' ilike 'crm%' then 2
                else coalesce((substring(e->>'solucion' from '(?i)^\s*etapa\s+(\d+)'))::int, 99) end as n,
           case when e->>'servicio' ilike 'crm%' then 1 else 0 end as crm,
           o
    from jsonb_array_elements(p.sintesis->'soluciones') with ordinality as t(e, o)
  ) x
))
where p.id = 'cb3a32a3-7a56-4bd9-ad9c-cd9b768ff526'
  and jsonb_typeof(p.sintesis->'soluciones') = 'array';
