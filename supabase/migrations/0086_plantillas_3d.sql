-- =====================================================================
-- Brixx Hub — 0086: "Cartas 3D" pasa a "Plantillas 3D"
--
-- - cartas.es_plantilla: true = plantilla general por rubro (se ve en Plantillas 3D, sin ficha en Demos web);
--   false = personalizada para una marca (va a Demos web con el nombre del cliente).
-- - cartas.rubro: rubro o industria de la plantilla ("Hamburguesería", "Running"…). Lo editan los socios.
-- - cartas.plantilla_id: la plantilla de la que salió una personalizada.
-- Las cartas sin cliente que ya existían pasan a plantillas (con un rubro según su tipo) y salen de Demos web.
-- Idempotente.
-- =====================================================================
alter table public.cartas add column if not exists es_plantilla boolean not null default false;
alter table public.cartas add column if not exists rubro text;
alter table public.cartas add column if not exists plantilla_id uuid references public.cartas (id) on delete set null;
grant update (rubro) on public.cartas to authenticated;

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
