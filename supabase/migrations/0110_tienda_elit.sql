-- Tienda de Elit (Energía con Litio): ficha en Demos web. `cliente` = el nombre de la carpeta, así se vincula sola
-- (0011) y aparece en sus entregables. Idempotente.
do $$
begin
  if not exists (select 1 from public.fichas where url = '/material/tienda-elit.html') then
    insert into public.fichas (seccion, nombre, cliente, categoria, descripcion, url, modo_apertura, estado, etiquetas, orden)
    values ('demo', 'Elit — Tienda de baterías de litio',
            coalesce((select coalesce(nullif(empresa, ''), nombre) from public.prospectos where id = '1c0c0933-a74e-4a71-af88-e26919534109'), 'Energía con Litio'),
            'Tienda online',
            'Tienda de baterías de litio con nombre provisorio: portada donde se corta la luz y la casa sigue encendida, '
            || 'baterías en 3D y "Ver en tu casa", calculadora de tamaño, comparación con el grupo electrógeno y pedido '
            || 'de cotización por WhatsApp. Modelos y datos de ejemplo.',
            '/material/tienda-elit.html', 'iframe', 'en_desarrollo',
            array['tienda online', '3d', 'energía'],
            coalesce((select max(orden) from public.fichas where seccion = 'demo'), 0) + 1);
  end if;
end $$;
