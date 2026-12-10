-- Cartas 3D: el socio también puede subir un modelo 3D propio del plato (.glb y, para el iPhone, .usdz),
-- por ejemplo el que bajó del Playground de Meshy. Mismo prefijo "real-" que las fotos propias.
drop policy if exists "cartas_subir" on storage.objects;
create policy "cartas_subir" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'cartas' and public.es_miembro() and name ~ '^[0-9a-f-]{36}/real-[0-9a-z-]+\.(jpg|jpeg|png|webp|glb|usdz)$');
