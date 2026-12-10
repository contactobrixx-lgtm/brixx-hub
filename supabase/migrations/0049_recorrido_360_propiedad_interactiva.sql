-- =====================================================================
-- Brixx Hub — 0049: el recorrido 360 como demo de "Propiedad interactiva"
--
-- El recorrido (6 ambientes 360 generados con IA en Pannellum, con flechas
-- entre ambientes) vive en public/material/recorrido-360/ y lo sirve Vercel.
-- Queda como la demo de la herramienta (botón "Demo" arriba a la derecha de
-- su tarjeta) y la función "Recorrido navegable por ambientes" pasa a "en
-- curso" (la demo anda; falta armarlo desde el material de cada cliente).
-- Idempotente: si la demo ya es esa, no cambia nada.
-- =====================================================================
update public.herramientas h
set url = '/material/recorrido-360/index.html',
    funciones = (
      select coalesce(jsonb_agg(
        case when f->>'titulo' = 'Recorrido navegable por ambientes' and f->>'estado' = 'pendiente'
          then f || jsonb_build_object(
            'estado', 'en_curso',
            'detalle', 'Pasar de un ambiente a otro tocando flechas sobre fotos 360, como una visita. Demo andando (casa con pileta, 6 ambientes); falta armarlo solo con el material de cada cliente.')
          else f end
        order by o), '[]'::jsonb)
      from jsonb_array_elements(h.funciones) with ordinality as e(f, o)
    )
where h.nombre = 'Propiedad interactiva'
  and h.url is distinct from '/material/recorrido-360/index.html';
