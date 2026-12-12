-- Demo de la tienda urbana "Drip Store" (solo para los socios): 3 prendas y 3 looks con fotos de referencia
-- que se sirven desde el sitio (public/material/tienda-drip/). urlCartas toma las rutas que empiezan con "/"
-- como del sitio, así no hace falta subirlas al bucket. Reemplaza las prendas que Claude había escrito sin foto.
-- Si no hay ninguna tienda "Drip Store", no hace nada. Correrla dos veces deja lo mismo.

update public.cartas c
set
  diseno = 'urbana',
  subtitulo = 'Invierno en paño',
  paleta = '["#eee8df", "#e3dbcf", "#8a2424", "#1b1512"]'::jsonb,
  platos = jsonb_build_array(
    jsonb_build_object(
      'id', 'drip-campera-rayada', 'categoria', 'Camperas', 'nombre', 'Campera Harrington Rayada',
      'descripcion', 'Paño de lana con raya diplomática, cuello camisero, cierre metálico y bolsillos de ojal. Calce corto y amplio.',
      'precio', 189000, 'medida', 62, 'indicacion', 'Foto de referencia cargada a mano.',
      'foto', jsonb_build_object('estado', 'listo', 'path', '/material/tienda-drip/campera-rayada.jpg', 'real', true),
      'video', null, 'modelo', null
    ),
    jsonb_build_object(
      'id', 'drip-pantalon-sastrero', 'categoria', 'Pantalones', 'nombre', 'Pantalón Sastrero Amplio',
      'descripcion', 'Mismo paño rayado que la campera, con dos pinzas al frente y pierna ancha que cae recta hasta el zapato.',
      'precio', 129000, 'medida', 105, 'indicacion', 'Foto de referencia cargada a mano.',
      'foto', jsonb_build_object('estado', 'listo', 'path', '/material/tienda-drip/pantalon-sastrero.jpg', 'real', true),
      'video', null, 'modelo', null
    ),
    jsonb_build_object(
      'id', 'drip-tapado', 'categoria', 'Abrigos', 'nombre', 'Tapado Pied de Poule',
      'descripcion', 'Tapado largo de lana en pied de poule marrón, solapa clásica, tres botones y presillas en los puños.',
      'precio', 289000, 'medida', 98, 'indicacion', 'Foto de referencia cargada a mano.',
      'foto', jsonb_build_object('estado', 'listo', 'path', '/material/tienda-drip/tapado-pied-de-poule.jpg', 'real', true),
      'video', null, 'modelo', null
    )
  ),
  looks = jsonb_build_array(
    jsonb_build_object('id', 'drip-look-1', 'nombre', 'Conjunto rayado',
      'foto', '/material/tienda-drip/look-conjunto-rayado.jpg',
      'productos', jsonb_build_array('drip-campera-rayada', 'drip-pantalon-sastrero')),
    jsonb_build_object('id', 'drip-look-2', 'nombre', 'Tapado y pinzas',
      'foto', '/material/tienda-drip/look-tapado.jpg',
      'productos', jsonb_build_array('drip-tapado', 'drip-pantalon-sastrero')),
    jsonb_build_object('id', 'drip-look-3', 'nombre', 'Sastrero',
      'foto', '/material/tienda-drip/look-sastrero.jpg',
      'productos', jsonb_build_array('drip-pantalon-sastrero'))
  )
where c.tipo = 'tienda'
  and (lower(c.titulo) like '%drip store%' or lower(c.nombre) like '%drip%');
