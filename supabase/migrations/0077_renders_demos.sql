-- 0077: Renders con IA en las demos armadas.
-- Del plano, boceto o foto de obra a una foto hiperrealista de cada ambiente (función agentes, renders.ts).
-- Cada render es un ítem de demos_armadas.renders:
--   {id, ambiente, vista, pedido, base, estado (generando | listo | error), proveedor (gemini | openai | manual), path?, error?, creado}
-- Los socios los leen (ya leen la tabla); los escribe la función, de a uno, con estas funciones (un solo UPDATE cada
-- una: dos renders que terminan a la vez no se pisan). Las fotos van al bucket público "demos" ({demo}/r-<id>.png);
-- las hechas a mano (ChatGPT) las sube el socio como material ({demo}/m-…).

alter table public.demos_armadas add column if not exists renders jsonb not null default '[]'::jsonb;

create or replace function public.demo_render_sumar(d uuid, nuevos jsonb)
returns void
language sql
security definer
set search_path = public
as $$
  update public.demos_armadas
     set renders = coalesce(renders, '[]'::jsonb) || coalesce(nuevos, '[]'::jsonb)
   where id = d;
$$;

create or replace function public.demo_render_cambiar(d uuid, rid text, datos jsonb)
returns void
language sql
security definer
set search_path = public
as $$
  update public.demos_armadas
     set renders = (
       select coalesce(jsonb_agg(case when r->>'id' = rid then r || datos else r end order by o), '[]'::jsonb)
         from jsonb_array_elements(coalesce(renders, '[]'::jsonb)) with ordinality as t(r, o)
     )
   where id = d;
$$;

create or replace function public.demo_render_quitar(d uuid, rid text)
returns void
language sql
security definer
set search_path = public
as $$
  update public.demos_armadas
     set renders = (
       select coalesce(jsonb_agg(r order by o), '[]'::jsonb)
         from jsonb_array_elements(coalesce(renders, '[]'::jsonb)) with ordinality as t(r, o)
        where r->>'id' is distinct from rid
     )
   where id = d;
$$;

revoke all on function public.demo_render_sumar(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.demo_render_cambiar(uuid, text, jsonb) from public, anon, authenticated;
revoke all on function public.demo_render_quitar(uuid, text) from public, anon, authenticated;
grant execute on function public.demo_render_sumar(uuid, jsonb) to service_role;
grant execute on function public.demo_render_cambiar(uuid, text, jsonb) to service_role;
grant execute on function public.demo_render_quitar(uuid, text) to service_role;
