-- =====================================================================
-- Brixx Hub — 0066: carta digital 3D de Eddie's (smash burgers)
--
-- La carta vive en public/material/carta-eddies.html (+ carpeta carta-eddies/ con
-- fotos y modelos 3D; la escena de estudio y model-viewer, compartidos con Moritz,
-- en public/material/comun/). Esta migración:
--   1. Crea la carpeta de Eddie's en "contacto" si no hay una comparable.
--   2. Crea la ficha en Demos web (si no existe) apuntando a la carta; el trigger
--      de la 0011/0035 la vincula sola con la carpeta.
-- Idempotente.
-- =====================================================================
do $$
begin
  if not exists (
    select 1 from public.prospectos
     where public.nombre_comparable(coalesce(empresa, '')) like 'eddie%'
        or public.nombre_comparable(coalesce(nombre, '')) like 'eddie%'
  ) then
    insert into public.prospectos
      (nombre, empresa, rubro, etapa, moneda, servicio, proxima_accion, notas, orden)
    values
      ('Eddie''s', 'Eddie''s', 'Hamburguesería · smash burgers', 'contacto', 'USD',
       'Carta digital 3D',
       'Mostrarle la carta digital 3D y confirmar precios dobles/triples, descripciones, horarios y WhatsApp',
       'Carta digital 3D armada como demo (/material/carta-eddies.html): 7 burgers con foto, 3 en 3D '
       || '(Americana, Cheeseburger y Oklahoma Spicy, modelos de Meshy parecidos, a 13 cm) con "Ver en tu mesa" '
       || 'y pedido por WhatsApp. Falta: número de WhatsApp, Instagram, horarios, dirección, precios doble/triple '
       || 'y confirmar las descripciones (se sacaron de las fotos del catálogo de Instagram).',
       coalesce((select max(orden) from public.prospectos where etapa = 'contacto'), 0) + 1);
  end if;

  if not exists (select 1 from public.fichas where url = '/material/carta-eddies.html') then
    insert into public.fichas (seccion, nombre, cliente, categoria, descripcion, url, modo_apertura, estado, etiquetas, orden)
    values ('demo', 'Eddie''s — Carta digital 3D', 'Eddie''s', 'Carta digital',
            'Carta digital de Eddie''s (smash burgers): hamburguesas con foto y en 3D (escena de estudio, '
            || 'vistas y "Ver en tu mesa" con realidad aumentada), pedido con cantidades y aclaraciones, '
            || 'retiro o envío y envío del pedido por WhatsApp.',
            '/material/carta-eddies.html', 'iframe', 'en_desarrollo',
            array['carta digital', '3d', 'qr', 'gastronomía'],
            coalesce((select max(orden) from public.fichas where seccion = 'demo'), 0) + 1);
  end if;
end $$;
