-- =====================================================================
-- Brixx Hub — 0067: WhatsApp del encargado del cliente en la propuesta
--
-- · miembros.telefono: el WhatsApp de cada socio. El cierre de la propuesta lleva un botón de WhatsApp
--   al encargado del cliente (prospectos.responsable = mail del socio).
-- · Cheky: +5493815082828 (el socio cuyo nombre o mail dice "chek"; si no aparece, el encargado de Hernán).
-- · La propuesta vigente de Hernán (cb3a32a3…) pasa a llevar ese número.
-- Idempotente.
-- =====================================================================
alter table public.miembros add column if not exists telefono text;

do $$
declare
  v_tel text := '+5493815082828';
  v_prospecto uuid := 'cb3a32a3-7a56-4bd9-ad9c-cd9b768ff526';
  n int;
begin
  update public.miembros set telefono = v_tel
   where telefono is null and (nombre ilike '%chek%' or email ilike '%chek%');
  get diagnostics n = row_count;
  if n = 0 and not exists (select 1 from public.miembros where telefono = v_tel) then
    update public.miembros m set telefono = v_tel
      from public.prospectos p
     where p.id = v_prospecto and m.email = p.responsable and m.telefono is null;
    get diagnostics n = row_count;
  end if;
  raise notice '0067: teléfono cargado en % socio(s)', n;

  update public.cotizaciones c
     set propuesta = coalesce(c.propuesta, '{}'::jsonb) || jsonb_build_object('telefono', v_tel)
   where c.id = (select id from public.cotizaciones
                  where prospecto_id = v_prospecto and estado <> 'rechazada'
                  order by created_at desc limit 1);
end $$;
