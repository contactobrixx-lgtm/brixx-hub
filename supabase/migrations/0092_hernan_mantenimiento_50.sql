-- =====================================================================
-- Brixx Hub — 0092: el mantenimiento de Hernán es USD 50 / mes, no 100
--
-- La propuesta sumaba el abono propio del catálogo digital (USD 50/mes) y el de "Hosting, soporte y mejoras"
-- (USD 50/mes): el hosting ya es el mantenimiento de la webapp, así que se cobraba dos veces y la banda decía
-- "+ USD 100 / mes de mantenimiento". En las propuestas abiertas (borrador o enviada) de Hernán que tienen el abono
-- de hosting, el ítem del catálogo pasa a USD 0/mes; en la carpeta, la solución del catálogo queda con mensual 0
-- (puesto a mano, así el hub no lo vuelve a estimar). Idempotente.
-- =====================================================================
do $$
declare
  v_prospecto uuid := 'cb3a32a3-7a56-4bd9-ad9c-cd9b768ff526';
begin
  update public.cotizacion_items i
     set precio_mensual = 0
    from public.cotizaciones c, public.servicios s
   where c.id = i.cotizacion_id
     and c.prospecto_id = v_prospecto
     and c.estado in ('borrador', 'enviada')
     and s.id = i.servicio_id
     and public.nombre_comparable(s.nombre) like 'catalogodigital%'
     and i.precio_mensual > 0
     and exists (
       select 1 from public.cotizacion_items h join public.servicios hs on hs.id = h.servicio_id
        where h.cotizacion_id = c.id and public.nombre_comparable(hs.nombre) like 'hosting%' and h.precio_mensual > 0
     );

  update public.prospectos p
     set sintesis = jsonb_set(p.sintesis, '{soluciones}', (
           select coalesce(jsonb_agg(
                    case when jsonb_typeof(e -> 'precio') = 'object'
                              and exists (select 1 from public.servicios s
                                           where s.id::text = e ->> 'servicio_id'
                                             and public.nombre_comparable(s.nombre) like 'catalogodigital%')
                         then jsonb_set(jsonb_set(e, '{precio,mensual}', '0'::jsonb), '{precio,manual}', 'true'::jsonb)
                         else e end order by o), '[]'::jsonb)
             from jsonb_array_elements(p.sintesis -> 'soluciones') with ordinality as x(e, o)))
   where p.id = v_prospecto
     and jsonb_typeof(p.sintesis -> 'soluciones') = 'array';
end $$;
