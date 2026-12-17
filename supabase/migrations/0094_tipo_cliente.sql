-- =====================================================================
-- Brixx Hub — 0094: tipo de cliente
--
-- prospectos.tipo_cliente: qué tipo de cliente es, según de dónde sale su plata (uno solo por carpeta):
--   comercio      = Comercios y organizaciones (negocio con marca, local o equipo)
--   creador       = Creadores de contenido (viven de la audiencia: canjes, publicidad, colaboraciones)
--   infoproductor = Infoproductores (venden lo que saben empaquetado: cursos, ebooks, mentorías grupales)
--   profesional   = Profesionales (la marca es la persona y vende su tiempo: turnos, consultas, honorarios)
-- Lo deduce Claude (síntesis de la carpeta y, para las que no lo tienen, al abrir /clientes) mientras
-- tipo_cliente_manual sea false; si un socio lo elige en Datos, queda manual y el hub no lo vuelve a tocar.
-- Idempotente.
-- =====================================================================
alter table public.prospectos add column if not exists tipo_cliente text;
alter table public.prospectos add column if not exists tipo_cliente_manual boolean not null default false;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'prospectos_tipo_cliente_check') then
    alter table public.prospectos
      add constraint prospectos_tipo_cliente_check
      check (tipo_cliente is null or tipo_cliente in ('comercio', 'creador', 'infoproductor', 'profesional'));
  end if;
end $$;

create index if not exists prospectos_tipo_cliente_idx on public.prospectos (tipo_cliente);
