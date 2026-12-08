-- Herramientas: los productos de brixx que se venden a clientes por suscripción (Proyectos → Herramientas).
-- Una ficha por herramienta: para quién es, qué problema resuelve, cómo se cobra (vinculada a un servicio del
-- catálogo, que tiene los precios), en qué estado está y sus funciones con su avance (hecho / en curso / pendiente).
-- Se editan desde el hub. Carga las dos primeras: Propiedad interactiva y Estudio de contenido con IA.

create table if not exists public.herramientas (
  id           uuid primary key default gen_random_uuid(),
  nombre       text not null,
  publico      text,                       -- para quién es (rubros, perfil del cliente)
  resumen      text,                       -- una línea: qué hace
  problema     text,                       -- qué le resuelve al cliente y por qué paga todos los meses
  funciones    jsonb not null default '[]'::jsonb, -- [{titulo, detalle, estado: hecho | en_curso | pendiente}]
  estado       text not null default 'idea' check (estado in ('idea', 'en_desarrollo', 'beta', 'lista', 'pausada')),
  cobro        text not null default 'suscripcion' check (cobro in ('suscripcion', 'unico', 'mixto')),
  servicio_id  uuid references public.servicios (id) on delete set null,
  url          text,                       -- demo o app
  notas        text,                       -- internas
  orden        numeric not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

drop trigger if exists herramientas_updated_at on public.herramientas;
create trigger herramientas_updated_at
  before update on public.herramientas
  for each row execute function public.set_updated_at();

alter table public.herramientas enable row level security;

drop policy if exists "herramientas_miembros" on public.herramientas;
create policy "herramientas_miembros" on public.herramientas
  for all to authenticated
  using (public.es_miembro())
  with check (public.es_miembro());

revoke all on public.herramientas from anon;
grant select, insert, update, delete on public.herramientas to authenticated;

-- Las dos primeras (solo si no están)
insert into public.herramientas (nombre, publico, resumen, problema, funciones, estado, cobro, orden)
select v.nombre, v.publico, v.resumen, v.problema, v.funciones::jsonb, 'en_desarrollo', 'suscripcion', v.orden
from (values
  (
    'Propiedad interactiva',
    'Inmobiliarias, desarrolladoras y estudios de arquitectura',
    'Convierte fotos, renders, planos y maquetas o bocetos de una propiedad en un recorrido interactivo para navegarla antes de comprarla.',
    'El comprador decide sin poder visitar la propiedad (o la obra todavía no existe): con un recorrido que puede navegar desde el celular entiende los espacios, se entusiasma y llega a la visita más decidido. Las inmobiliarias lo usan en cada propiedad que publican (suscripción mensual) y los arquitectos lo usan para presentar proyectos digitales a sus clientes.',
    $j$[
      {"titulo": "Landing del proyecto", "detalle": "Unidades con disponibilidad, filtros, ficha con plano y plan de pago, avance de obra, mapa y visitas (landing premium, variante inmobiliaria).", "estado": "hecho"},
      {"titulo": "Material del cliente y revisión", "detalle": "El cliente sube fotos, renders, planos y videos (o pasa una carpeta de Google Drive) desde su link de revisión y la página se actualiza sola.", "estado": "hecho"},
      {"titulo": "Videos con movimiento de cámara", "detalle": "Cada foto o render pasa a un video corto con IA (Runway). Integrado; falta cargar saldo en Runway.", "estado": "en_curso"},
      {"titulo": "Recorrido navegable por ambientes", "detalle": "Pasar de un ambiente a otro tocando puntos sobre la imagen o el video, con transiciones, como una visita.", "estado": "pendiente"},
      {"titulo": "Plano interactivo", "detalle": "Tocar un ambiente en el plano y ver su imagen o su video; el plano marca dónde estás.", "estado": "pendiente"},
      {"titulo": "Del boceto o la maqueta al render", "detalle": "Con IA, un boceto, una maqueta o un plano se convierte en una imagen realista que alimenta el recorrido.", "estado": "pendiente"},
      {"titulo": "Panel por propiedad para la inmobiliaria", "detalle": "Cargar propiedades, ver cuántos las recorrieron y qué miraron, y compartir el link de cada una.", "estado": "pendiente"}
    ]$j$,
    1
  ),
  (
    'Estudio de contenido con IA',
    'Creadores de contenido y marcas personales',
    'Calendario de publicaciones recomendado por IA según las métricas de su perfil, reels editados solos con su estilo y publicación automática en Instagram de lo que aprueban.',
    'El creador pierde horas decidiendo qué publicar, editando y subiendo. La herramienta mira qué le funciona (y a su competencia), le arma el plan, le edita los reels a partir de sus videos con su estilo de siempre y publica en fecha lo que él aprobó. Paga todos los meses porque le ahorra trabajo cada semana.',
    $j$[
      {"titulo": "Análisis del perfil y la competencia", "detalle": "Métricas reales de Instagram con la API de Meta: interacción, frecuencia, formatos y mejores publicaciones (hoy lo usamos desde el hub).", "estado": "hecho"},
      {"titulo": "Calendario recomendado", "detalle": "Publicaciones listas para dos semanas con gancho, guion, caption, CTA y hashtags (agente Competencia y contenido).", "estado": "hecho"},
      {"titulo": "Aprobación del calendario", "detalle": "El creador ve el calendario en su panel, aprueba, cambia o pide otra idea para cada publicación.", "estado": "pendiente"},
      {"titulo": "Reels editados con su estilo", "detalle": "A partir de sus videos anteriores aprende cortes, ritmo, subtítulos y música, y edita los videos nuevos solo.", "estado": "pendiente"},
      {"titulo": "Cuenta de Instagram vinculada", "detalle": "El creador conecta su cuenta (Meta pide revisar la app y el permiso para publicar).", "estado": "pendiente"},
      {"titulo": "Publicación automática", "detalle": "Sube reels y publicaciones aprobados en la fecha y hora del calendario.", "estado": "pendiente"}
    ]$j$,
    2
  )
) as v(nombre, publico, resumen, problema, funciones, orden)
where not exists (select 1 from public.herramientas h where h.nombre = v.nombre);
