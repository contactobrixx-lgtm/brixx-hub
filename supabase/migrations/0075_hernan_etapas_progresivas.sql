-- =====================================================================
-- Brixx Hub — 0075: Hernán va por etapas progresivas
--
-- Regla de las propuestas: no se le muestran al cliente todos los precios de una vez. Solo las primeras etapas
-- llevan precio (1 o 2, `sintesis.etapas_con_precio`) y las demás van "A definir"; los precios de las siguientes
-- aparecen recién cuando las primeras se completan y el cliente quiere seguir.
--
-- Hernán (carpeta cb3a32a3…) quiere ir de a poco: solo la etapa 1 lleva precio.
--   · Carpeta: sintesis.etapas_con_precio = 1.
--   · Sus propuestas abiertas (borrador o enviada, sin precio acordado): los servicios de la etapa 2 en adelante
--     pasan a "A definir" (implementación y abono en 0). La etapa 1 y el abono de hosting no se tocan.
-- Idempotente.
-- =====================================================================
do $$
declare
  v_prospecto uuid := 'cb3a32a3-7a56-4bd9-ad9c-cd9b768ff526';
begin
  update public.prospectos
     set sintesis = jsonb_set(sintesis, '{etapas_con_precio}', '1'::jsonb, true)
   where id = v_prospecto
     and sintesis is not null
     and jsonb_typeof(sintesis) = 'object'
     and sintesis -> 'etapas_con_precio' is distinct from '1'::jsonb;

  update public.cotizacion_items i
     set precio_implementacion = 0,
         precio_mensual = 0
    from public.cotizaciones c
   where i.cotizacion_id = c.id
     and c.prospecto_id = v_prospecto
     and c.estado in ('borrador', 'enviada')
     and c.precio_acordado is null
     and i.etapa >= 2
     and not i.opcional
     and (i.precio_implementacion <> 0 or i.precio_mensual <> 0);
end $$;
