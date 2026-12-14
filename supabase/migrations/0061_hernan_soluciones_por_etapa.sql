-- =====================================================================
-- Brixx Hub — 0061: carpeta de Hernán Oyarzabal ordenada por etapas
--
-- Después de juntar las dos carpetas (0060), la síntesis tenía todo repetido.
-- "Soluciones que le proponemos" queda en una sola lista por etapas, sin repetir
-- y sin perder nada de lo que decían las dos versiones:
--   1 · Instagram de marca (redes + Marketplace)
--   2 · Tienda online (catálogo con cotizador) + Meta Ads (tráfico al catálogo)
--   3 · Bot de WhatsApp con IA + CRM y seguimiento
--   4 · Sistema de gestión integral (la etapa 4 de su propuesta, 0058)
-- Objetivos, hacé ahora y falta saber también se juntan (lo repetido en uno).
-- La situación no se toca. Cada solución conserva su servicio del catálogo.
-- Idempotente: solo cambia la síntesis de esa carpeta.
-- =====================================================================
-- Servicio del catálogo de cada solución: el que ya tenía la carpeta con ese nombre; si no, el del catálogo
create or replace function pg_temp.servicio_de(p_s jsonb, p_nombre text, p_patron text)
returns uuid
language sql
stable
as $f$
  select coalesce(
    (select (e ->> 'servicio_id')::uuid
       from jsonb_array_elements(coalesce(p_s -> 'soluciones', '[]'::jsonb)) e
      where public.nombre_comparable(e ->> 'servicio') like public.nombre_comparable(p_nombre) || '%'
        and (e ->> 'servicio_id') ~ '^[0-9a-f-]{36}$'
      limit 1),
    (select sv.id from public.servicios sv
      where public.nombre_comparable(sv.nombre) like p_patron and sv.activo
      order by sv.orden
      limit 1)
  )
$f$;

do $$
declare
  v_id uuid := 'cb3a32a3-7a56-4bd9-ad9c-cd9b768ff526';
  s jsonb;
begin
  select sintesis into s from public.prospectos where id = v_id;
  if s is null then
    return;
  end if;

  s := s || jsonb_build_object(
    'soluciones', jsonb_build_array(
      jsonb_build_object('servicio', 'Instagram de marca',
        'servicio_id', pg_temp.servicio_de(s, 'Instagram de marca', 'instagram%'),
        'solucion', 'Etapa 1: Instagram y Facebook con contenido constante (fotos y publicaciones con prompts de IA) y ofertas en Marketplace probando distintos ángulos de venta para liquidar el stock clavado.'),
      jsonb_build_object('servicio', 'Tienda online',
        'servicio_id', pg_temp.servicio_de(s, 'Tienda online', 'tiendaonline%'),
        'solucion', 'Etapa 2: catálogo online con stock y precios mayorista y minorista, cotizador por cantidad, lista de precios en PDF y cierre por WhatsApp con el vendedor elegido.'),
      jsonb_build_object('servicio', 'Meta Ads',
        'servicio_id', pg_temp.servicio_de(s, 'Meta Ads', '%metaads%'),
        'solucion', 'Etapa 2: campañas de prueba en Meta con lo que mejor funcionó en orgánico, para medir público, zonas y ángulos y llevar tráfico al catálogo.'),
      jsonb_build_object('servicio', 'Bot de WhatsApp con IA',
        'servicio_id', pg_temp.servicio_de(s, 'Bot de WhatsApp con IA', 'botdewhatsapp%'),
        'solucion', 'Etapa 3: bot de WhatsApp con IA que responde las consultas, manda el cotizador y deriva al vendedor elegido, sin perder el trato personal.'),
      jsonb_build_object('servicio', 'CRM y seguimiento',
        'servicio_id', pg_temp.servicio_de(s, 'CRM y seguimiento', 'crm%'),
        'solucion', 'Etapa 3: base de quienes cotizaron y no compraron, con seguimiento para recuperarlos.'),
      jsonb_build_object('servicio', 'Sistema de gestión integral',
        'servicio_id', pg_temp.servicio_de(s, 'Sistema de gestión', 'sistemadegestion%'),
        'solucion', 'Etapa 4: sistema de gestión integral con ventas mayoristas y minoristas, stock, vendedores y caja en un solo panel, conectado al catálogo y al bot.')
    ),
    'objetivos', jsonb_build_array(
      'Hacerse conocer y captar clientes nuevos (técnicos, mayoristas y consumidor final) que hoy no los conocen.',
      'Liquidar el stock clavado para poder recomprar mejor.',
      'Mostrar stock y precios online como la competencia y recuperar las ventas que hoy se lleva.',
      'Agilizar la venta y que no se pierdan consultas de WhatsApp.',
      'Mantener el trato personal vendedor-cliente al crecer.'
    ),
    'hacer_ahora', jsonb_build_array(
      jsonb_build_object('accion', 'Llamarlo para completar nombre, nombre del negocio, Instagram y web, y preguntarle si InfoManager exporta stock y precios a Excel/CSV.', 'fecha', null),
      jsonb_build_object('accion', 'Mandarle la propuesta por etapas, empezando por Instagram de marca y Marketplace, con la hoja de ruta completa.', 'fecha', null),
      jsonb_build_object('accion', 'Revisar su Instagram actual y el de la competencia para armar los ángulos de venta.', 'fecha', null),
      jsonb_build_object('accion', 'Coordinar con Nati y Matías cómo se reparte el trabajo para no superponernos.', 'fecha', null)
    ),
    'falta_saber', jsonb_build_array(
      '¿InfoManager permite exportar stock y precios (Excel/CSV) sin pagar la integración?',
      '¿Cuánto quieren invertir por mes en publicidad cuando pasen a pago?',
      '¿Cuántos vendedores y productos manejan, qué líneas quieren empujar primero y con qué diferencia entre precio mayorista y minorista?',
      '¿Cómo se reparten el trabajo con Nati y con la propuesta de Matías?'
    )
  );

  update public.prospectos set sintesis = s where id = v_id;
end $$;
