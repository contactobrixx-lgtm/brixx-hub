-- Panel de redes (herramienta "Estudio de contenido con IA", skill panel-redes-brixx): el panel HTML de Instagram de
-- una marca (calendario, grilla como en Instagram, análisis top con puntaje y réplicas con 3 hooks) que el hub arma
-- solo desde la carpeta del cliente, o el de brixx (propio = true), que es la demo de la herramienta.
--
--   · paneles_redes: una fila por cliente (y una de brixx) con su `config` (el mismo config.json de la skill, con las
--     imágenes como URLs del bucket) y un `token` para el link /redes/<token> (se abre sin sesión, como /p/:token).
--     Escribe la función agentes (service role); los socios leen y borran.
--   · panel_redes_publico(token): lo que dibuja /redes/:token (solo el config y el estado).
--   · bucket público "paneles" ({panel}/post-N.jpg): las imágenes copiadas de Instagram (sus URLs vencen).
--   · La herramienta "Estudio de contenido con IA" se fusiona con el panel: sus funciones se unifican sin perder lo
--     que ya tenía (y lo que hayan sumado los socios), y su demo pasa a ser el panel de brixx.

create table if not exists public.paneles_redes (
  id           uuid primary key default gen_random_uuid(),
  prospecto_id uuid references public.prospectos (id) on delete cascade,
  propio       boolean not null default false,
  token        uuid not null unique default gen_random_uuid(),
  estado       text not null default 'pendiente' check (estado in ('pendiente', 'trabajando', 'listo', 'error')),
  error        text,
  config       jsonb,
  pedido_por   text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create unique index if not exists paneles_redes_prospecto on public.paneles_redes (prospecto_id) where prospecto_id is not null;
create unique index if not exists paneles_redes_propio on public.paneles_redes (propio) where propio;

drop trigger if exists paneles_redes_updated_at on public.paneles_redes;
create trigger paneles_redes_updated_at
  before update on public.paneles_redes
  for each row execute function public.set_updated_at();

alter table public.paneles_redes enable row level security;

drop policy if exists "paneles_redes_leer" on public.paneles_redes;
create policy "paneles_redes_leer" on public.paneles_redes
  for select to authenticated using (public.es_miembro());

drop policy if exists "paneles_redes_borrar" on public.paneles_redes;
create policy "paneles_redes_borrar" on public.paneles_redes
  for delete to authenticated using (public.es_miembro());

revoke all on public.paneles_redes from anon, authenticated;
grant select, delete on public.paneles_redes to authenticated;

-- Lo que se ve en /redes/:token, sin sesión
create or replace function public.panel_redes_publico(t uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object('estado', p.estado, 'config', p.config, 'actualizado', p.updated_at, 'propio', p.propio)
  from public.paneles_redes p
  where p.token = t
$$;

revoke all on function public.panel_redes_publico(uuid) from public;
grant execute on function public.panel_redes_publico(uuid) to anon, authenticated;

-- Imágenes del panel: público (el link se abre sin sesión); escribe solo la función
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('paneles', 'paneles', true, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- El panel de brixx (la demo de la herramienta), con un link fijo; se arma la primera vez que lo abre un socio
insert into public.paneles_redes (propio, token, pedido_por)
values (true, '3f1c9a7e-2b64-4d8e-9a51-6c0e2f7b8d43', 'brixx')
on conflict do nothing;

-- "Estudio de contenido con IA" + panel de redes: una sola herramienta
do $$
declare
  h record;
  nuevas jsonb := $j$[
    {"titulo": "Análisis del perfil y la competencia", "detalle": "Métricas reales de Instagram con la API de Meta (interacción, frecuencia, formatos y mejores publicaciones) y el top de sus publicaciones con puntaje: potencial estimado (35%) + repercusión real (65%).", "estado": "hecho"},
    {"titulo": "Panel de redes de la marca", "detalle": "Panel con su marca y sus colores: resumen, actividad semanal, próxima acción, plan de contenido y la grilla como en Instagram. El hub lo arma solo desde la carpeta del cliente (o desde Claude con la skill panel-redes-brixx) y se comparte con un link.", "estado": "hecho"},
    {"titulo": "Calendario recomendado", "detalle": "Publicaciones listas para dos semanas con gancho, guion, caption, CTA y hashtags (agente Competencia y contenido), y en el panel el calendario con lo publicado y lo programado.", "estado": "hecho"},
    {"titulo": "Réplicas con hooks", "detalle": "De cada publicación que funciona, 3 ganchos nuevos para públicos vecinos y cuándo publicarlos (ahora o programado).", "estado": "hecho"},
    {"titulo": "Posts-catálogo para marcas sin feed", "detalle": "Si la marca no tiene publicaciones, se diseñan primero: foto de cada servicio con el gancho en grande y el logo (desde Claude con la skill).", "estado": "hecho"},
    {"titulo": "Aprobación del calendario", "detalle": "En el panel ya se agregan, editan y programan publicaciones; falta que queden guardadas en el hub y las vean el cliente y los socios a la vez.", "estado": "en_curso"},
    {"titulo": "Reels editados con su estilo", "detalle": "A partir de sus videos anteriores aprende cortes, ritmo, subtítulos y música, y edita los videos nuevos solo.", "estado": "pendiente"},
    {"titulo": "Cuenta de Instagram vinculada", "detalle": "El cliente conecta su cuenta (Meta pide revisar la app y el permiso para publicar): con eso se leen alcance, guardados y compartidos de cada publicación y se puede publicar.", "estado": "pendiente"},
    {"titulo": "Publicación automática", "detalle": "Sube reels y publicaciones aprobados en la fecha y hora del calendario.", "estado": "pendiente"}
  ]$j$::jsonb;
  conocidas text[];
  extra jsonb;
  f jsonb;
  final jsonb := '[]'::jsonb;
  previa jsonb;
  orden_estado jsonb := '{"pendiente": 0, "en_curso": 1, "hecho": 2}'::jsonb;
begin
  select * into h from public.herramientas where nombre = 'Estudio de contenido con IA' limit 1;
  if not found then return; end if;
  -- Ya fusionada: no se vuelve a tocar
  if exists (select 1 from jsonb_array_elements(h.funciones) x where x->>'titulo' = 'Panel de redes de la marca') then return; end if;

  select array_agg(x->>'titulo') into conocidas from jsonb_array_elements(nuevas) x;
  -- Cada función unificada conserva el estado más avanzado entre el que tenía y el nuevo
  for f in select * from jsonb_array_elements(nuevas) loop
    select x into previa from jsonb_array_elements(h.funciones) x where x->>'titulo' = f->>'titulo' limit 1;
    if previa is not null and coalesce((orden_estado->>(previa->>'estado'))::int, 0) > coalesce((orden_estado->>(f->>'estado'))::int, 0) then
      f := jsonb_set(f, '{estado}', previa->'estado');
    end if;
    final := final || jsonb_build_array(f);
    previa := null;
  end loop;
  -- Lo que hayan sumado los socios y no está en la lista, queda al final
  select coalesce(jsonb_agg(x), '[]'::jsonb) into extra
  from jsonb_array_elements(h.funciones) x
  where not (x->>'titulo' = any (conocidas));

  update public.herramientas
  set publico = 'Creadores de contenido, marcas personales y negocios que manejan sus redes (y brixx, para sus propias redes)',
      resumen = 'Panel de redes con su marca: calendario, grilla como en Instagram, análisis de sus publicaciones con puntaje y réplicas con hooks, más el plan de contenido recomendado por IA; después, reels editados solos y publicación automática.',
      problema = coalesce(h.problema, '') || case when h.problema ilike '%panel%' then '' else ' Con el panel ve en un solo lugar qué publicó, qué le funcionó y qué publicar después, sin pensar los ganchos desde cero.' end,
      funciones = final || extra,
      url = '/redes/3f1c9a7e-2b64-4d8e-9a51-6c0e2f7b8d43'
  where id = h.id;
end $$;
