-- Drip Store: el Bolso de Viaje Château (el que tiene 3D) pasa a ser el primer producto, así es lo primero que se ve
-- en el perchero y en el catálogo e invita a tocarlo. El resto queda en el mismo orden. Si no está o ya es el
-- primero, no cambia nada.
update public.cartas c
set platos = (
  select jsonb_agg(p order by (p->>'id' = 'drip-bolso-chateau') desc, o)
  from jsonb_array_elements(c.platos) with ordinality as t(p, o)
)
where c.tipo = 'tienda'
  and jsonb_typeof(c.platos) = 'array'
  and exists (select 1 from jsonb_array_elements(c.platos) p where p->>'id' = 'drip-bolso-chateau')
  and c.platos->0->>'id' is distinct from 'drip-bolso-chateau';
