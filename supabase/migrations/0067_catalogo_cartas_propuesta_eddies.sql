-- =====================================================================
-- Brixx Hub — 0067: cartas digitales en el catálogo + propuesta de Eddie's
--
-- 1. Catálogo (si no están): tres planes de carta digital y el plato extra en 3D.
--      Carta digital            USD 250 + 25/mes
--      Carta digital 3D         USD 500 + 50/mes  (el que se recomienda)
--      Carta 3D completa        USD 800 + 70/mes
--      Plato extra en 3D        USD 70 (cada uno, desde una foto del plato real)
-- 2. Carpeta de Eddie's: si no tiene síntesis, objetivos y la solución (Etapa 1:
--    Carta digital 3D), así la propuesta sigue a la carpeta; y el valor del pipeline
--    si estaba vacío.
-- 3. Propuesta de Eddie's en borrador (no la mueve de etapa): Carta digital 3D
--    (USD 500 + 50/mes) + la opción de pasar a todas las burgers en 3D desde sus
--    hamburguesas reales (+USD 300 + 20/mes, opcional), con sus textos y link público.
-- Idempotente.
-- =====================================================================
do $$
declare
  v_eddies  uuid;
  v_cot     uuid;
  s_basica  uuid;
  s_3d      uuid;
  s_full    uuid;
  v_orden   int := coalesce((select max(orden) from public.servicios), 0);
begin
  -- -------------------------------------------------------------------
  -- 1. Catálogo
  -- -------------------------------------------------------------------
  insert into public.servicios (nombre, descripcion, precio_implementacion, precio_mensual, orden)
  select v.nombre, v.descripcion, v.impl, v.mes, v_orden + v.o
  from (values
    ('Carta digital',
     'Carta para el celular con fotos, precios y filtros, pedido por WhatsApp (cantidades, aclaraciones, retiro o envío y pago) y QR para las mesas. El abono cubre hosting, cambios de precios y platos nuevos',
     250, 25, 1),
    ('Carta digital 3D',
     'La carta digital + hasta 4 platos en 3D que se giran, se miran de cerca y se ponen en la mesa a tamaño real con realidad aumentada ("Ver en tu mesa"). El abono cubre hosting de los modelos, cambios de precios y platos nuevos',
     500, 50, 2),
    ('Carta 3D completa',
     'La carta digital con todos los platos en 3D, hechos desde fotos de los platos reales del local, dominio propio y diseño de los QR para las mesas',
     800, 70, 3),
    ('Plato extra en 3D',
     'Un plato más en 3D, hecho desde fotos del plato real, a tamaño real y con "Ver en tu mesa"',
     70, 0, 4)
  ) as v(nombre, descripcion, impl, mes, o)
  where not exists (select 1 from public.servicios s where lower(s.nombre) = lower(v.nombre));

  select id into s_basica from public.servicios where lower(nombre) = 'carta digital' limit 1;
  select id into s_3d     from public.servicios where lower(nombre) = 'carta digital 3d' limit 1;
  select id into s_full   from public.servicios where lower(nombre) = 'carta 3d completa' limit 1;

  -- -------------------------------------------------------------------
  -- 2. Carpeta de Eddie's
  -- -------------------------------------------------------------------
  select id into v_eddies
    from public.prospectos
   where public.nombre_comparable(coalesce(empresa, '')) like 'eddie%'
      or public.nombre_comparable(coalesce(nombre, '')) like 'eddie%'
   order by created_at
   limit 1;

  if v_eddies is null then
    raise notice 'No está la carpeta de Eddie''s: no se arma la propuesta';
    return;
  end if;

  update public.prospectos
     set sintesis = jsonb_build_object(
           'situacion', 'Hamburguesería de smash burgers. Hoy la carta está en las publicaciones de Instagram '
                        || '(7 burgers, simple desde $15.500) y los pedidos se toman a mano. Le armamos una carta digital '
                        || 'de muestra con 4 burgers en 3D y pedido por WhatsApp (/material/carta-eddies.html).',
           'objetivos', jsonb_build_array(
             'Que el cliente vea cada burger de cerca, en 3D y a tamaño real en su mesa',
             'Recibir los pedidos por WhatsApp completos y sin errores',
             'Tener la carta siempre al día con precios y burgers nuevas',
             'Diferenciarse de las otras hamburgueserías con algo que nadie tiene'),
           'soluciones', jsonb_build_array(jsonb_build_object(
             'solucion', 'Etapa 1: Carta digital 3D con 4 burgers en 3D ("Ver en tu mesa"), pedido por WhatsApp y QR para las mesas; '
                         || 'como opción, todas las burgers en 3D desde sus hamburguesas reales.',
             'servicio_id', s_3d,
             'servicio', 'Carta digital 3D')),
           'hacer_ahora', jsonb_build_array(jsonb_build_object(
             'accion', 'Mostrarle la carta 3D en el celular y mandarle la propuesta (USD 500 + USD 50/mes)',
             'fecha', null)),
           'falta_saber', jsonb_build_array(
             'Número de WhatsApp para los pedidos',
             'Usuario de Instagram, dirección y horarios',
             'Precios de la doble y la triple',
             'Confirmar las descripciones de cada burger',
             'Si hace envíos y por qué zona')),
         sintesis_at = now()
   where id = v_eddies and sintesis is null;

  update public.prospectos
     set valor_estimado = 500, moneda = 'USD'
   where id = v_eddies and coalesce(valor_estimado, 0) = 0;

  update public.prospectos
     set valor_mensual = 50, moneda_mensual = 'USD'
   where id = v_eddies and coalesce(valor_mensual, 0) = 0;

  -- -------------------------------------------------------------------
  -- 3. Propuesta (borrador)
  -- -------------------------------------------------------------------
  select id into v_cot
    from public.cotizaciones
   where prospecto_id = v_eddies and titulo = 'Carta digital 3D para Eddie''s'
   limit 1;

  if v_cot is not null then
    return;
  end if;

  insert into public.cotizaciones
    (prospecto_id, titulo, estado, fecha, valida_hasta, moneda, descuento_pct, notas,
     introduccion, etapas, propuesta, token_publico)
  values
    (v_eddies, 'Carta digital 3D para Eddie''s', 'borrador', current_date, current_date + 15, 'USD', 0,
     'Planes para negociar: Carta digital USD 250 + 25/mes (sin 3D, si el precio frena), Carta digital 3D USD 500 + 50/mes '
     || '(la recomendada, la de la propuesta) y Carta 3D completa USD 800 + 70/mes (la opcional suma la diferencia: +300 + 20/mes). '
     || 'Plato extra en 3D: USD 70 cada uno. Los modelos de la muestra son burgers parecidas (Meshy); para la versión final '
     || 'conviene hacerlas desde fotos de sus burgers reales. Falta: WhatsApp, Instagram, horarios y precios doble/triple.',
     'Una carta que se mira en 3D desde la mesa y que convierte cada escaneo del QR en un pedido por WhatsApp, ya escrito y sin errores.',
     jsonb_build_array(jsonb_build_object(
       'titulo', 'Carta digital 3D',
       'detalle', 'La carta con todas las burgers, 4 de ellas en 3D con "Ver en tu mesa", pedido por WhatsApp y QR para las mesas y para Instagram.',
       'plazo', '1 a 2 semanas')),
     jsonb_build_object(
       'subtitulo', 'en carta digital 3D.',
       'punto_texto', 'Eddie''s ya tiene lo más difícil: burgers que se ven increíbles y una marca con personalidad. '
                      || 'Hoy la carta vive en las publicaciones de Instagram y cada pedido se arma a mano.',
       'puntos', jsonb_build_array(
         jsonb_build_object('titulo', 'La carta está repartida',
                            'detalle', 'Para ver qué hay y cuánto sale, el cliente tiene que ir publicación por publicación en Instagram.'),
         jsonb_build_object('titulo', 'Pedidos escritos a mano',
                            'detalle', 'Cada pedido llega distinto por mensaje: faltan aclaraciones, la dirección o cómo paga, y hay que preguntar.'),
         jsonb_build_object('titulo', 'Una foto no muestra el tamaño',
                            'detalle', 'En una foto no se nota lo que es una smash de verdad: la altura, el cheddar, el tamaño en la mano.')),
       'objetivos', jsonb_build_array(
         'Que el cliente vea cada burger de cerca, en 3D y a tamaño real en su mesa',
         'Que el pedido llegue por WhatsApp completo: burgers, aclaraciones, retiro o envío y forma de pago',
         'Tener la carta siempre al día con precios y burgers nuevas',
         'Diferenciarse de las otras hamburgueserías con algo que nadie tiene'),
       'plan_titulo', 'El plan',
       'plan_texto', 'En una o dos semanas, Eddie''s tiene su carta digital con las burgers en 3D, el QR en las mesas y el link en la bio de Instagram. '
                     || 'Desde ese día, cada cliente mira, elige y manda su pedido ya armado por WhatsApp.',
       'mantenimiento', jsonb_build_array(
         'Cambios de precios y promos cuando los necesites',
         'Burgers nuevas en la carta',
         'Hosting de la carta y de los modelos 3D',
         'Soporte por WhatsApp'),
       'mantenimiento_nota', 'El abono arranca cuando la carta está andando con el QR en las mesas. Sin permanencia mínima.',
       'aviso', jsonb_build_object(
         'titulo', 'Sobre los modelos 3D',
         'texto', 'En la carta de muestra usamos modelos 3D parecidos a tus burgers. Si querés que sean tus hamburguesas reales, '
                  || 'hechas desde fotos de tus burgers, está la opción de tener todas en 3D.'),
       'pago', '50% al aprobar la propuesta y 50% al entregar la carta funcionando.',
       'financiacion', 'Se puede pagar en pesos al cambio del día de pago.',
       'moneda_texto', 'Valores en dólares; se pueden abonar en pesos al cambio del día de pago.',
       'validez', 'Propuesta válida por 15 días.',
       'cierre', 'Con la carta andando en las mesas, cada escaneo del QR es un pedido que llega listo.',
       'conclusion', 'Eddie''s tiene burgers que la gente quiere ver de cerca. Con la carta digital 3D, cada cliente las gira, las pone en su mesa '
                     || 'a tamaño real y pide por WhatsApp con todo ya escrito: menos idas y vueltas para el local, más ganas de pedir para el cliente '
                     || 'y una carta que nadie más en la zona tiene.',
       'sin_video', true,
       'sin_seguridad', true),
     gen_random_uuid())
  returning id into v_cot;

  insert into public.cotizacion_items
    (cotizacion_id, servicio_id, descripcion, cantidad, precio_implementacion, precio_mensual, orden, etapa, opcional,
     resumen, incluye, entregable)
  values
    (v_cot, s_3d,
     'Carta digital 3D — carta con todas las burgers, 4 en 3D con "Ver en tu mesa", pedido por WhatsApp y QR para las mesas',
     1, 500, 50, 0, 1, false,
     'Tu carta en el celular de cada cliente, con las burgers en 3D y el pedido listo para mandar.',
     jsonb_build_array(
       'Carta con todas tus burgers, fotos, precios y filtros',
       '4 burgers en 3D que se giran y se ponen en la mesa a tamaño real',
       'Pedido con cantidades, aclaraciones, retiro o envío y forma de pago',
       'QR para las mesas y link para la bio de Instagram'),
     'La carta publicada, con su QR y el link listo para compartir.'),
    (v_cot, s_full,
     'Todas las burgers en 3D, desde tus hamburguesas reales (pasa a Carta 3D completa)',
     1, 300, 20, 1, 1, true,
     'Pasamos todas las burgers de la carta a 3D, hechas desde fotos de tus propias hamburguesas.',
     jsonb_build_array(
       'Fotos de cada burger para armar su modelo 3D',
       'Un modelo 3D por burger, a tamaño real',
       'Dominio propio para la carta',
       'Diseño de los QR para las mesas'),
     'Toda la carta en 3D con tus burgers reales.');
end $$;
