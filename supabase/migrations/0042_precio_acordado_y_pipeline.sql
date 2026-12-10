-- Precio acordado y valores del pipeline sacados de la propuesta.
--
-- 1. cotizaciones.precio_acordado + moneda_acordado: lo que finalmente se cobra de implementación cuando se
--    cerró distinto a la lista (por ejemplo, la propuesta dice USD 420 y se cobró ARS 420.000 con un descuento).
--    Si está, reemplaza al total de implementación (ítems − descuento) en todo el hub; puede ir en otra moneda.
--    El abono mensual sigue en la moneda de la cotización.
-- 2. prospectos.valor_mensual + moneda_mensual: el mantenimiento, aparte de la implementación (valor_estimado).
-- 3. El pipeline refleja siempre la propuesta: cada vez que cambia una cotización o sus ítems, la carpeta toma
--    los valores de su propuesta vigente (la aceptada más reciente; si no hay, la enviada más reciente).
--    Sin propuesta aceptada ni enviada, el valor cargado a mano queda como está.
-- 4. Nova Distribuidora: la propuesta de inicio (USD 420 + USD 50/mes) se cerró en ARS 420.000 de implementación
--    con un leve descuento; el mantenimiento sigue en USD 50/mes. El cobro cargado en la 0004 como USD 420 pasa a
--    ARS 420.000.

alter table public.cotizaciones add column if not exists precio_acordado numeric check (precio_acordado is null or precio_acordado >= 0);
alter table public.cotizaciones add column if not exists moneda_acordado text check (moneda_acordado is null or moneda_acordado in ('ARS', 'USD'));

alter table public.prospectos add column if not exists valor_mensual numeric;
alter table public.prospectos add column if not exists moneda_mensual text check (moneda_mensual is null or moneda_mensual in ('ARS', 'USD'));

-- Valores de la propuesta vigente → carpeta (security definer: lo dispara cualquier cambio de un socio)
create or replace function public.sincronizar_valor_prospecto(p_prospecto uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cot   public.cotizaciones%rowtype;
  v_impl  numeric;
  v_mes   numeric;
begin
  if p_prospecto is null then
    return;
  end if;
  select * into v_cot from public.cotizaciones
   where prospecto_id = p_prospecto and estado in ('aceptada', 'enviada')
   order by (estado = 'aceptada') desc, fecha desc, created_at desc
   limit 1;
  if not found then
    return;
  end if;

  select coalesce(sum(cantidad * precio_implementacion), 0), coalesce(sum(cantidad * precio_mensual), 0)
    into v_impl, v_mes
    from public.cotizacion_items
   where cotizacion_id = v_cot.id and not coalesce(opcional, false);

  if v_cot.precio_acordado is not null then
    v_impl := v_cot.precio_acordado;
  else
    v_impl := round(v_impl * (1 - coalesce(v_cot.descuento_pct, 0) / 100), 2);
  end if;

  update public.prospectos
     set valor_estimado = v_impl,
         moneda = coalesce(v_cot.moneda_acordado, v_cot.moneda),
         valor_mensual = nullif(v_mes, 0),
         moneda_mensual = case when v_mes > 0 then v_cot.moneda end
   where id = p_prospecto
     and (valor_estimado is distinct from v_impl
          or moneda is distinct from coalesce(v_cot.moneda_acordado, v_cot.moneda)
          or valor_mensual is distinct from nullif(v_mes, 0)
          or moneda_mensual is distinct from (case when v_mes > 0 then v_cot.moneda end));
end;
$$;

revoke all on function public.sincronizar_valor_prospecto(uuid) from public, anon;

create or replace function public.cotizaciones_sincronizan_pipeline()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    perform public.sincronizar_valor_prospecto(old.prospecto_id);
  end if;
  if tg_op in ('INSERT', 'UPDATE') and (tg_op = 'INSERT' or new.prospecto_id is distinct from old.prospecto_id) then
    perform public.sincronizar_valor_prospecto(new.prospecto_id);
  end if;
  return null;
end;
$$;

drop trigger if exists cotizaciones_sincronizan_pipeline on public.cotizaciones;
create trigger cotizaciones_sincronizan_pipeline
  after insert or update or delete on public.cotizaciones
  for each row execute function public.cotizaciones_sincronizan_pipeline();

create or replace function public.items_sincronizan_pipeline()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    perform public.sincronizar_valor_prospecto((select prospecto_id from public.cotizaciones where id = old.cotizacion_id));
  end if;
  if tg_op in ('INSERT', 'UPDATE') and (tg_op = 'INSERT' or new.cotizacion_id is distinct from old.cotizacion_id) then
    perform public.sincronizar_valor_prospecto((select prospecto_id from public.cotizaciones where id = new.cotizacion_id));
  end if;
  return null;
end;
$$;

drop trigger if exists items_sincronizan_pipeline on public.cotizacion_items;
create trigger items_sincronizan_pipeline
  after insert or update or delete on public.cotizacion_items
  for each row execute function public.items_sincronizan_pipeline();

-- Nova: precio acordado en pesos y el cobro de la implementación
do $$
declare
  v_nova uuid;
begin
  select id into v_nova from public.prospectos where empresa ilike 'Nova%' order by created_at limit 1;
  if v_nova is null then
    return;
  end if;

  update public.cotizaciones
     set precio_acordado = 420000, moneda_acordado = 'ARS'
   where prospecto_id = v_nova and titulo = 'Propuesta de inicio' and precio_acordado is null;

  update public.cobros
     set monto = 420000, moneda = 'ARS',
         notas = 'Implementación (Tienda, Análisis de mercado y Meta Ads): ARS 420.000, precio acordado con un leve descuento sobre la propuesta de USD 420.'
   where prospecto_id = v_nova and monto = 420 and moneda = 'USD' and concepto = 'anticipo';

  update public.prospectos
     set notas = replace(notas, 'Meta Ads (USD 420).', 'Meta Ads: propuesta USD 420, cerrada en ARS 420.000 de implementación con un leve descuento + USD 50/mes de mantenimiento.')
   where id = v_nova and notas like '%Meta Ads (USD 420).%';
end $$;

-- Todas las carpetas con propuesta aceptada o enviada toman sus valores
do $$
declare
  r record;
begin
  for r in select distinct prospecto_id from public.cotizaciones where prospecto_id is not null and estado in ('aceptada', 'enviada') loop
    perform public.sincronizar_valor_prospecto(r.prospecto_id);
  end loop;
end $$;
