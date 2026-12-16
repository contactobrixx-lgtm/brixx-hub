-- 0083: Torre Norte (la inmobiliaria de prueba de la 0078) suma los renders que hizo un socio en ChatGPT
-- con el plano de prueba: balcón, dormitorio 2, dormitorio principal y baño (public/material/demo-torre-norte/).
-- Quedan como renders hechos a mano (con el plano como base), en el material de la demo, en una sección
-- "Dormitorios" y en una galería. Idempotente: si ya están, no hace nada; si la demo no existe, tampoco.
do $$
declare
  v_token uuid := 'c7a1e3d2-5b4f-4e8a-9d61-7f2b0a9c4e15';
  v_base text := '/material/demo-torre-norte/plano.jpg';
  v_dir text := '/material/demo-torre-norte/';
  v_material jsonb;
  v_n int;
begin
  if not exists (select 1 from public.demos_armadas where token_publico = v_token) then return; end if;
  if exists (select 1 from public.demos_armadas, jsonb_array_elements(coalesce(renders, '[]'::jsonb)) r
             where token_publico = v_token and r->>'id' = 'torre-norte-balcon') then return; end if;

  -- El material nuevo va al final: su índice es la cantidad que había antes
  select jsonb_array_length(coalesce(material, '[]'::jsonb)) into v_n from public.demos_armadas where token_publico = v_token;
  v_material := jsonb_build_array(
    jsonb_build_object('path', v_dir || 'balcon.jpg', 'nombre', 'Render del balcón (ChatGPT)', 'ancho', 1672, 'alto', 941, 'de', 'socio'),
    jsonb_build_object('path', v_dir || 'dormitorio-2.jpg', 'nombre', 'Render del dormitorio 2 (ChatGPT)', 'ancho', 1672, 'alto', 941, 'de', 'socio'),
    jsonb_build_object('path', v_dir || 'dormitorio-principal.jpg', 'nombre', 'Render del dormitorio principal (ChatGPT)', 'ancho', 1672, 'alto', 941, 'de', 'socio'),
    jsonb_build_object('path', v_dir || 'bano.jpg', 'nombre', 'Render del baño (ChatGPT)', 'ancho', 1672, 'alto', 941, 'de', 'socio'));

  update public.demos_armadas set
    material = coalesce(material, '[]'::jsonb) || v_material,
    renders = coalesce(renders, '[]'::jsonb) || jsonb_build_array(
      jsonb_build_object('id', 'torre-norte-balcon', 'ambiente', 'Balcón', 'vista', 'desde una punta, a lo largo del balcón', 'pedido', 'Render hecho a mano en ChatGPT con el plano de prueba.', 'base', v_base, 'estado', 'listo', 'proveedor', 'manual', 'path', v_dir || 'balcon.jpg', 'creado', '2026-12-16T00:40:00Z'),
      jsonb_build_object('id', 'torre-norte-dormitorio-2', 'ambiente', 'Dormitorio 2', 'vista', 'desde la puerta, mirando a la ventana', 'pedido', 'Render hecho a mano en ChatGPT con el plano de prueba.', 'base', v_base, 'estado', 'listo', 'proveedor', 'manual', 'path', v_dir || 'dormitorio-2.jpg', 'creado', '2026-12-16T00:40:00Z'),
      jsonb_build_object('id', 'torre-norte-dormitorio-principal', 'ambiente', 'Dormitorio principal', 'vista', 'desde la puerta, mirando a la ventana', 'pedido', 'Render hecho a mano en ChatGPT con el plano de prueba.', 'base', v_base, 'estado', 'listo', 'proveedor', 'manual', 'path', v_dir || 'dormitorio-principal.jpg', 'creado', '2026-12-16T00:40:00Z'),
      jsonb_build_object('id', 'torre-norte-bano', 'ambiente', 'Baño', 'vista', 'desde la puerta, mirando a la ducha', 'pedido', 'Render hecho a mano en ChatGPT con el plano de prueba.', 'base', v_base, 'estado', 'listo', 'proveedor', 'manual', 'path', v_dir || 'bano.jpg', 'creado', '2026-12-16T00:40:00Z')),
    contenido = contenido
      || jsonb_build_object(
        'secciones', coalesce(contenido->'secciones', '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
          'titulo', 'Dormitorios que descansan.',
          'texto', 'Placares de piso a techo en roble claro, ventanas con vista a los árboles y luz cálida para el final del día.',
          'puntos', jsonb_build_array(
            jsonb_build_object('titulo', 'Principal de 13,9 m²', 'texto', 'Entra una cama king con mesas de luz a los dos lados.'),
            jsonb_build_object('titulo', 'Placares completos', 'texto', 'Puertas lisas de roble, sin tiradores a la vista.'),
            jsonb_build_object('titulo', 'Vista al verde', 'texto', 'Ventanales corredizos de aluminio negro.')),
          'etiquetas', jsonb_build_array('Render', 'Dormitorio principal'),
          'indice', v_n + 2, 'path', v_dir || 'dormitorio-principal.jpg')),
        'galeria_titulo', 'Recorré el departamento.',
        'galeria', jsonb_build_array(
          jsonb_build_object('indice', v_n, 'titulo', 'El balcón', 'texto', '6,20 m de balcón entre los árboles, para comer afuera.', 'path', v_dir || 'balcon.jpg'),
          jsonb_build_object('indice', v_n + 1, 'titulo', 'Dormitorio 2', 'texto', 'Ideal para los chicos, un cuarto de huéspedes o una oficina.', 'path', v_dir || 'dormitorio-2.jpg'),
          jsonb_build_object('indice', v_n + 3, 'titulo', 'El baño', 'texto', 'Ducha amplia con mampara de vidrio y vanitory de madera.', 'path', v_dir || 'bano.jpg')))
  where token_publico = v_token;

  -- Cada unidad con una foto distinta (antes todas mostraban el living)
  update public.demos_armadas d set contenido = jsonb_set(d.contenido, '{unidades,items}', (
    select jsonb_agg(case x->>'nombre'
        when '6B' then x || jsonb_build_object('path', v_dir || 'balcon.jpg', 'indice', v_n)
        when '4A' then x || jsonb_build_object('path', v_dir || 'dormitorio-principal.jpg', 'indice', v_n + 2)
        when '3C' then x || jsonb_build_object('path', v_dir || 'dormitorio-2.jpg', 'indice', v_n + 1)
        when 'PH' then x || jsonb_build_object('path', v_dir || 'balcon.jpg', 'indice', v_n)
        when '2B' then x || jsonb_build_object('path', v_dir || 'bano.jpg', 'indice', v_n + 3)
        else x end order by o)
    from jsonb_array_elements(d.contenido->'unidades'->'items') with ordinality as t(x, o)))
  where d.token_publico = v_token and jsonb_typeof(d.contenido->'unidades'->'items') = 'array';
end
$$;
