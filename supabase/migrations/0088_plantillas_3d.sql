-- =====================================================================
-- Brixx Hub — 0088: "Cartas 3D" pasa a "Plantillas 3D"
--
-- - cartas.es_plantilla: true = plantilla general por rubro (se ve en Plantillas 3D, sin ficha en Demos web);
--   false = personalizada para una marca (va a Demos web con el nombre del cliente).
-- - cartas.rubro: rubro o industria de la plantilla ("Hamburguesería", "Running"…). Lo editan los socios.
-- - cartas.plantilla_id: la plantilla de la que salió una personalizada.
-- Las cartas sin cliente que ya existían pasan a plantillas (con un rubro según su tipo) y salen de Demos web,
-- salvo Drip Store: ya se le mandó a Drip como demo, así que queda personalizada y en Demos web (vinculada a su
-- carpeta si existe), y una copia suya queda como la plantilla "Ecommerce Moda" (rubro Moda).
-- Idempotente.
-- =====================================================================
alter table public.cartas add column if not exists es_plantilla boolean not null default false;
alter table public.cartas add column if not exists rubro text;
alter table public.cartas add column if not exists plantilla_id uuid references public.cartas (id) on delete set null;
grant update (rubro) on public.cartas to authenticated;

-- Drip Store: personalizada para Drip (queda en Demos web)
update public.cartas c
set rubro = 'Moda',
    prospecto_id = coalesce(c.prospecto_id, (
      select p.id from public.prospectos p
      where public.nombre_comparable(coalesce(nullif(p.empresa, ''), p.nombre)) like '%drip%'
         or public.nombre_comparable(p.nombre) like '%drip%'
      order by p.created_at
      limit 1))
where c.tipo = 'tienda'
  and (lower(c.titulo) like '%drip store%' or lower(c.nombre) like '%drip%')
  and c.rubro is null;

-- …y su copia como plantilla "Ecommerce Moda" (mismas prendas, looks y fotos del sitio; sin ficha en Demos web)
insert into public.cartas (nombre, tipo, diseno, es_plantilla, rubro, plantilla_id, pedido, titulo, subtitulo, moneda, whatsapp, paleta, platos, campana, looks, estado, pedido_por)
select 'Ecommerce Moda', c.tipo, c.diseno, true, 'Moda', null, c.pedido, c.titulo, c.subtitulo, c.moneda, null, c.paleta, c.platos, c.campana, c.looks, c.estado, 'brixx'
from public.cartas c
where c.tipo = 'tienda'
  and (lower(c.titulo) like '%drip store%' or lower(c.nombre) like '%drip%')
  and not c.es_plantilla
  and not exists (select 1 from public.cartas x where x.es_plantilla and x.nombre = 'Ecommerce Moda')
order by c.created_at
limit 1;

-- Drip en Demos web con el nombre del cliente, si tiene carpeta
update public.fichas f
set cliente = coalesce(nullif(p.empresa, ''), p.nombre)
from public.cartas c
join public.prospectos p on p.id = c.prospecto_id
where c.ficha_id = f.id and f.cliente is null
  and (lower(c.titulo) like '%drip store%' or lower(c.nombre) like '%drip%');

-- Las de antes, una sola vez (las que todavía no tienen rubro)
update public.cartas c
set es_plantilla = true,
    rubro = case when c.tipo = 'bar' then 'Gastronomía' when c.diseno = 'urbana' then 'Moda urbana' else 'Deportes' end
where c.prospecto_id is null and c.rubro is null;

update public.cartas c
set rubro = coalesce(nullif(trim(p.rubro), ''), case when c.tipo = 'bar' then 'Gastronomía' when c.diseno = 'urbana' then 'Moda urbana' else 'Deportes' end)
from public.prospectos p
where c.prospecto_id = p.id and c.rubro is null;

-- Las plantillas no van en Demos web (la ficha se borra; cartas.ficha_id queda en null por la clave foránea)
delete from public.fichas f
using public.cartas c
where c.ficha_id = f.id and c.es_plantilla;
