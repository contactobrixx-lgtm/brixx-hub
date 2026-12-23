-- =====================================================================
-- Brixx Hub — 0107: reels editados solos (herramienta "Estudio de contenido con IA")
--
-- En Contenido de clientes se suben los videos crudos y la herramienta arma el reel con el estilo de la marca. El crudo no
-- se guarda: se edita en el navegador y queda solo el MP4 terminado en el bucket "contenido", como cualquier pieza.
--   · paneles_redes.estilo_reel: letra, colores, subtítulos, logo, cierre y tono de cada cliente (lo cambian los socios).
-- Idempotente.
-- =====================================================================
alter table public.paneles_redes add column if not exists estilo_reel jsonb;
alter table public.paneles_redes drop constraint if exists paneles_redes_estilo_reel_valido;
alter table public.paneles_redes add constraint paneles_redes_estilo_reel_valido
  check (estilo_reel is null or (jsonb_typeof(estilo_reel) = 'object' and length(estilo_reel::text) < 4000));
grant update (estilo_reel) on public.paneles_redes to authenticated;

-- La ficha de la herramienta
update public.herramientas h
   set funciones = (
     select jsonb_agg(
       case when f->>'titulo' = 'Reels editados con su estilo'
         then f || '{"estado": "en_curso", "detalle": "Se suben los videos como salen del celular y la herramienta elige lo mejor, corta las pausas, pone subtítulos, gancho, logo, cierre y portada con el estilo de la marca, y escribe el texto. Se corrige con un pedido. Falta probarlo con el primer cliente."}'::jsonb
         else f end order by n)
     from jsonb_array_elements(h.funciones) with ordinality as x(f, n))
 where h.nombre = 'Estudio de contenido con IA'
   and exists (select 1 from jsonb_array_elements(h.funciones) f where f->>'titulo' = 'Reels editados con su estilo' and f->>'estado' = 'pendiente');
