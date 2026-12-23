-- =====================================================================
-- Brixx Hub — 0106: contenido de clientes (herramienta "Estudio de contenido con IA" como servicio)
--
-- brixx arma las publicaciones de un cliente, él las ve en su panel (/redes/<token>) y desde ese link, sin usuario,
-- aprueba, pide un cambio o propone una idea. Lo aprobado sale en su Instagram (si su cuenta está conectada) o se
-- publica a mano y se marca.
--
--   · contenido_publicaciones: las piezas de cada panel. Va aparte de redes_publicaciones (la cola de brixx).
--       borrador (solo la ven los socios) → propuesta → aprobada → publicando → publicada | error
--       propuesta → cambios (con el pedido del cliente) → propuesta; idea = la propuso el cliente
--   · Si cambia lo que el cliente aprobó (fotos, video, título o texto), vuelve a "propuesta": nunca se publica algo
--     distinto de lo que vio.
--   · paneles_redes: ig_user_id (la cuenta conectada, la escribe la función) y publicar_solo (apagado por defecto).
--   · contenido_publico / contenido_responder / contenido_pedir: lo que usa el link, sin sesión (security definer).
--   · bucket público "contenido" ({panel}/<archivo>): Instagram baja las piezas desde su URL.
-- Idempotente.
-- =====================================================================
create table if not exists public.contenido_publicaciones (
  id             uuid primary key default gen_random_uuid(),
  panel_id       uuid not null references public.paneles_redes (id) on delete cascade,
  titulo         text not null default '',
  medios         jsonb not null default '[]'::jsonb,   -- [{path}] en el bucket "contenido" (un reel: el mp4 y su portada)
  caption        text not null default '',
  fecha          timestamptz,                          -- día y hora propuestos
  estado         text not null default 'borrador',
  pedido         text,                                 -- lo que pidió cambiar el cliente
  respondida_at  timestamptz,
  error          text,
  ig_media_id    text,
  permalink      text,
  publicada_at   timestamptz,
  creado_por     text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

alter table public.contenido_publicaciones drop constraint if exists contenido_publicaciones_estado_check;
alter table public.contenido_publicaciones add constraint contenido_publicaciones_estado_check
  check (estado in ('idea', 'borrador', 'propuesta', 'cambios', 'aprobada', 'publicando', 'publicada', 'error'));
alter table public.contenido_publicaciones drop constraint if exists contenido_publicaciones_fecha_check;
alter table public.contenido_publicaciones add constraint contenido_publicaciones_fecha_check
  check (estado not in ('propuesta', 'aprobada', 'publicando') or (fecha is not null and jsonb_array_length(medios) > 0));

create index if not exists contenido_publicaciones_panel on public.contenido_publicaciones (panel_id, fecha);
create index if not exists contenido_publicaciones_cola on public.contenido_publicaciones (fecha) where estado = 'aprobada';

-- Lo aprobado es lo que se publica: si cambia el contenido, el cliente lo tiene que volver a ver
create or replace function public.contenido_cuidar_aprobacion()
returns trigger
language plpgsql
as $$
begin
  if old.estado in ('aprobada', 'error') and new.estado in ('aprobada', 'publicando', 'error')
     and (new.medios is distinct from old.medios or new.caption is distinct from old.caption or new.titulo is distinct from old.titulo) then
    new.estado := 'propuesta';
    new.respondida_at := null;
  end if;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists contenido_publicaciones_cuidar on public.contenido_publicaciones;
create trigger contenido_publicaciones_cuidar
  before update on public.contenido_publicaciones
  for each row execute function public.contenido_cuidar_aprobacion();

alter table public.contenido_publicaciones enable row level security;
drop policy if exists "contenido_publicaciones_miembros" on public.contenido_publicaciones;
create policy "contenido_publicaciones_miembros" on public.contenido_publicaciones
  for all to authenticated using (public.es_miembro()) with check (public.es_miembro());
revoke all on public.contenido_publicaciones from anon, authenticated;
grant select, insert, update, delete on public.contenido_publicaciones to authenticated;

alter table public.paneles_redes add column if not exists ig_user_id text;
alter table public.paneles_redes add column if not exists publicar_solo boolean not null default false;
drop policy if exists "paneles_redes_publicar_solo" on public.paneles_redes;
create policy "paneles_redes_publicar_solo" on public.paneles_redes
  for update to authenticated using (public.es_miembro()) with check (public.es_miembro());
grant update (publicar_solo) on public.paneles_redes to authenticated;

-- Lo que ve el cliente en su link (los borradores y los errores de publicación quedan para los socios)
create or replace function public.contenido_publico(t uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'marca', coalesce(nullif(btrim(p.marca), ''), nullif(btrim(c.empresa), ''), c.nombre, 'Tu marca'),
    'instagram', coalesce(p.instagram, c.instagram),
    'piezas', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', x.id, 'titulo', x.titulo, 'medios', x.medios, 'caption', x.caption, 'fecha', x.fecha,
          'estado', case when x.estado in ('publicando', 'error') then 'aprobada' else x.estado end,
          'pedido', x.pedido, 'version', x.updated_at, 'permalink', x.permalink, 'publicada_at', x.publicada_at)
        order by x.fecha nulls last, x.created_at)
      from public.contenido_publicaciones x
      where x.panel_id = p.id and x.estado <> 'borrador'), '[]'::jsonb))
  from public.paneles_redes p
  left join public.prospectos c on c.id = p.prospecto_id
  where p.token = t and not p.propio
$$;

-- El cliente aprueba o pide un cambio. `version` = lo que tenía a la vista: si un socio la cambió mientras tanto, no se
-- aprueba sin que la vuelva a ver. Aprobar algo que ya pasó de fecha lo corre al próximo día, a la misma hora.
create or replace function public.contenido_responder(t uuid, pieza uuid, respuesta text, texto text default null, version timestamptz default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.contenido_publicaciones;
  v_texto text := left(btrim(coalesce(texto, '')), 2000);
begin
  if respuesta = 'aprobar' then
    update public.contenido_publicaciones x
       set estado = 'aprobada', pedido = null, respondida_at = now(),
           fecha = case when x.fecha > now() + interval '10 minutes' then x.fecha
                        else x.fecha + make_interval(days => ceil(extract(epoch from (now() + interval '10 minutes' - x.fecha)) / 86400)::int) end
      from public.paneles_redes p
     where x.id = pieza and p.id = x.panel_id and p.token = t and not p.propio and x.estado = 'propuesta'
       and x.updated_at = version
    returning x.* into v;
  elsif respuesta = 'cambios' then
    if v_texto = '' then return jsonb_build_object('error', 'Contanos qué querés cambiar.'); end if;
    update public.contenido_publicaciones x
       set estado = 'cambios', pedido = v_texto, respondida_at = now()
      from public.paneles_redes p
     where x.id = pieza and p.id = x.panel_id and p.token = t and not p.propio and x.estado in ('propuesta', 'cambios', 'aprobada')
    returning x.* into v;
  else
    return jsonb_build_object('error', 'Pedido inválido.');
  end if;
  if v.id is null then
    return jsonb_build_object('error', 'Esta publicación cambió recién. Volvé a abrir el panel para ver cómo quedó.');
  end if;
  return jsonb_build_object('estado', v.estado, 'fecha', v.fecha, 'pedido', v.pedido);
end $$;

-- El cliente propone una idea (hasta 20 sin tomar, para que un link compartido no llene la lista)
create or replace function public.contenido_pedir(t uuid, texto text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_panel uuid;
  v_texto text := left(btrim(coalesce(texto, '')), 1000);
begin
  if v_texto = '' then return jsonb_build_object('error', 'Contanos la idea.'); end if;
  select id into v_panel from public.paneles_redes where token = t and not propio for update;
  if v_panel is null then return jsonb_build_object('error', 'Este panel no está disponible.'); end if;
  if (select count(*) from public.contenido_publicaciones where panel_id = v_panel and estado = 'idea') >= 20 then
    return jsonb_build_object('error', 'Ya hay muchas ideas esperando. Escribinos y las vemos juntos.');
  end if;
  insert into public.contenido_publicaciones (panel_id, titulo, estado, creado_por) values (v_panel, v_texto, 'idea', 'cliente');
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.contenido_publico(uuid) from public;
revoke all on function public.contenido_responder(uuid, uuid, text, text, timestamptz) from public;
revoke all on function public.contenido_pedir(uuid, text) from public;
grant execute on function public.contenido_publico(uuid) to anon, authenticated;
grant execute on function public.contenido_responder(uuid, uuid, text, text, timestamptz) to anon, authenticated;
grant execute on function public.contenido_pedir(uuid, text) to anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('contenido', 'contenido', true, 52428800, array['image/jpeg', 'video/mp4'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "contenido_subir" on storage.objects;
create policy "contenido_subir" on storage.objects for insert to authenticated
  with check (bucket_id = 'contenido' and public.es_miembro() and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|mp4)$');
drop policy if exists "contenido_leer" on storage.objects;
create policy "contenido_leer" on storage.objects for select to authenticated
  using (bucket_id = 'contenido' and public.es_miembro());
drop policy if exists "contenido_borrar" on storage.objects;
create policy "contenido_borrar" on storage.objects for delete to authenticated
  using (bucket_id = 'contenido' and public.es_miembro());

-- La ficha de la herramienta: lo que ya se puede vender y lo que falta probar (una sola vez; no toca lo que sumaron los socios)
do $$
declare
  h record;
  f jsonb;
  final jsonb := '[]'::jsonb;
begin
  select * into h from public.herramientas where nombre = 'Estudio de contenido con IA' limit 1;
  if not found or exists (select 1 from jsonb_array_elements(h.funciones) x where x->>'titulo' = 'Contenido hecho por brixx') then return; end if;
  for f in select * from jsonb_array_elements(h.funciones) loop
    if f->>'titulo' = 'Aprobación del calendario' then
      f := f || '{"estado": "hecho", "detalle": "El cliente abre su link, sin usuario: ve cada publicación en su día, la aprueba, pide un cambio o propone una idea. Los socios ven sus respuestas en Contenido de clientes."}'::jsonb;
    elsif f->>'titulo' = 'Cuenta de Instagram vinculada' then
      f := f || '{"estado": "en_curso", "detalle": "El cliente comparte su página y su Instagram con el negocio de brixx en Meta y se conecta desde Contenido de clientes. Falta probarlo con el primer cliente."}'::jsonb;
    elsif f->>'titulo' = 'Publicación automática' then
      f := f || '{"estado": "en_curso", "detalle": "Lo aprobado sale solo en su día y hora si la cuenta está conectada; si no, se publica a mano y se marca. Falta probarlo con el primer cliente."}'::jsonb;
    elsif f->>'titulo' = 'Reels editados con su estilo' then
      f := f || '{"detalle": "Que la herramienta edite sola los videos del cliente. Hoy los reels los hace brixx."}'::jsonb;
    end if;
    final := final || jsonb_build_array(f);
  end loop;
  final := final || '[{"titulo": "Contenido hecho por brixx", "detalle": "Posts, carruseles y reels con voz con la identidad de la marca. Se cargan uno por uno o se importa el feed completo de una vez.", "estado": "hecho"}]'::jsonb;
  update public.herramientas
     set funciones = final, estado = case when estado in ('idea', 'en_desarrollo') then 'beta' else estado end
   where id = h.id;
end $$;
