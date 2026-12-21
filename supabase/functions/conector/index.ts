// Edge Function "conector": conecta los chats de Claude (claude.ai / app de escritorio) con el hub.
//
// Es un servidor MCP (JSON-RPC por HTTP, sin sesión) que se agrega en Claude como "conector personalizado"
// con la URL secreta  https://<proyecto>.supabase.co/functions/v1/conector/<clave>  y "Sin inicio de sesión".
// La clave sale de la service role (HMAC), así que no hay que cargar ningún secret: el hub la muestra a los
// miembros en "Conectar con Claude", junto a la cuenta. Para cambiarla (si se filtra el enlace), cargar o cambiar el
// secret opcional CONECTOR_VERSION y volver a copiar el enlace.
//
// Herramientas (lo justo para cargar clientes nuevos y actualizar los existentes; nada de borrar ni finanzas):
//   buscar_cliente      · carpetas que coinciden con un nombre, Instagram, web, mail o teléfono
//   leer_cliente        · la carpeta: datos, síntesis e intervenciones
//   cargar_intervencion · texto + links → el mismo análisis que "Nueva intervención" del hub (crea la carpeta si no existe)
//   estado_intervencion · el resultado del análisis
//   completar_cliente   · completa datos vacíos y agrega una nota (nunca pisa lo cargado)
//   armar_landing       · landing premium para un cliente (general, arquitectura o inmobiliaria), con material de Drive
//   estado_landing      · cómo va, sus links (público y de revisión del cliente) y los cambios que pidió el cliente
//   mejorar_landing     · la rehace con un pedido y/o más material de Drive
//   generar_voz         · voz en off con la clave de ElevenLabs del hub (MP3 por escena + tiempo de cada palabra), para
//                         videos hechos a mano desde Claude Code: así ningún socio necesita su propia clave
//   correcciones_redes  · las mejoras que los socios escribieron con "Editar" en los posts del panel de redes de brixx
//                         (/redes), y marcarlas hechas cuando se aplican
// Las landings las arma la función "agentes" (la misma de "Armar demo" en la carpeta), llamada con una firma interna.
// Todo queda en las tablas del hub, así que Jarvis lo ve igual que lo cargado a mano.
//
// Pedido del hub (POST JSON, con la sesión del socio):  { accion: "enlace" } → { url }
import { createClient } from 'npm:@supabase/supabase-js@2'
import { Hub, normalizar, ZONA } from '../asistente/datos.ts'
import { textoError } from '../asistente/errores.ts'
import { vozConfigurada, vozDeEscenas } from '../videos/voz.ts'

const URL_SUPABASE = Deno.env.get('SUPABASE_URL')!
const ANON = Deno.env.get('SUPABASE_ANON_KEY')!
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const HUB_URL = (Deno.env.get('HUB_URL') ?? 'https://brixx-hub.vercel.app').replace(/\/$/, '')
const admin = createClient(URL_SUPABASE, SERVICE, { auth: { persistSession: false } })

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, mcp-protocol-version, mcp-session-id',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'content-type': 'application/json' } })

async function hmac(texto: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(SERVICE), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(texto))
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, '0')).join('')
}
const claveConector = async () => (await hmac(`conector-claude:${Deno.env.get('CONECTOR_VERSION') ?? '1'}`)).slice(0, 40)

function igual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let r = 0
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return r === 0
}

async function esMiembro(req: Request): Promise<boolean> {
  const auth = req.headers.get('Authorization')
  if (!auth) return false
  const cliente = createClient(URL_SUPABASE, ANON, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } })
  const { data, error } = await cliente.rpc('es_miembro')
  return !error && data === true
}

// ---------------------------------------------------------------------------
// Herramientas

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
type Fila = Record<string, unknown>
const corto = (s: unknown, n: number) => {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim()
  return t.length > n ? `${t.slice(0, n - 1)}…` : t
}
const linkCarpeta = (id: string) => `${HUB_URL}/clientes/${id}`
const nombreDe = (p: Fila) => (p.empresa ? `${p.empresa} (contacto: ${p.nombre})` : String(p.nombre))

const PLANTILLA = {
  type: 'string',
  enum: ['general', 'arquitectura', 'inmobiliaria'],
  description:
    'Variante: arquitectura (estudios y arquitectos: obras, proceso, primera reunión), inmobiliaria (desarrolladoras, inmobiliarias, real estate: unidades con disponibilidad y plan de pago, avance de obra, visitas) o general. Si no la pasás, sale del rubro del cliente.',
}
const DRIVE = {
  type: 'array',
  items: { type: 'string' },
  description: 'Links de Google Drive (carpeta o archivo, compartidos como "Cualquier persona con el enlace") con fotos, renders, planos o videos del cliente. Se copian a la landing.',
}

const HERRAMIENTAS = [
  {
    name: 'buscar_cliente',
    description:
      'Busca carpetas de clientes y clientes potenciales de brixx por nombre, empresa, usuario de Instagram, web, mail o teléfono. Usala SIEMPRE antes de cargar un cliente, para no duplicar carpetas. Devuelve el id de cada carpeta.',
    inputSchema: {
      type: 'object',
      properties: { texto: { type: 'string', description: 'Nombre, marca, @usuario, dominio web, mail o teléfono.' } },
      required: ['texto'],
    },
  },
  {
    name: 'leer_cliente',
    description: 'Lee la carpeta de un cliente del hub: datos, etapa, notas, síntesis (situación, objetivos, soluciones, qué hacer) e intervenciones recientes.',
    inputSchema: { type: 'object', properties: { id: { type: 'string', description: 'Id de la carpeta (de buscar_cliente).' } }, required: ['id'] },
  },
  {
    name: 'cargar_intervencion',
    description:
      'Carga en el hub una intervención de texto (lo que se sabe del cliente: notas de la charla, datos, pedido) con sus links (Instagram, web, página de ventas). El hub la analiza con el catálogo de brixx: dolores, cuellos de botella, soluciones y un mensaje para mandarle; si no hay carpeta, la crea en el pipeline (etapa contacto) y completa sus datos. Pasá prospecto_id si el cliente ya existe. Tarda alrededor de un minuto: después consultá estado_intervencion.',
    inputSchema: {
      type: 'object',
      properties: {
        texto: { type: 'string', description: 'Todo lo que se sabe del cliente, en texto (hasta ~15.000 caracteres).' },
        urls: { type: 'array', items: { type: 'string' }, description: 'Links del cliente (máximo 5).' },
        prospecto_id: { type: 'string', description: 'Id de la carpeta si el cliente ya existe.' },
        titulo: { type: 'string', description: 'Título corto de la intervención.' },
      },
      required: ['texto'],
    },
  },
  {
    name: 'estado_intervencion',
    description: 'Estado y resultado del análisis de una intervención cargada con cargar_intervencion (dolores, soluciones, mensaje para el cliente y la carpeta creada o actualizada).',
    inputSchema: { type: 'object', properties: { id: { type: 'string', description: 'Id que devolvió cargar_intervencion.' } }, required: ['id'] },
  },
  {
    name: 'completar_cliente',
    description:
      'Completa datos VACÍOS de la carpeta de un cliente (nunca pisa los que ya están) y/o le agrega una nota con fecha. Para cambiar un dato ya cargado, hacelo desde el hub.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        empresa: { type: 'string' },
        rubro: { type: 'string' },
        industria: { type: 'string' },
        telefono: { type: 'string' },
        email: { type: 'string' },
        instagram: { type: 'string', description: 'Link o @usuario.' },
        web: { type: 'string' },
        nota: { type: 'string', description: 'Nota corta para la carpeta.' },
      },
      required: ['id'],
    },
  },
  {
    name: 'armar_landing',
    description:
      'Arma una landing interactiva premium para un cliente del hub (servicio de brixx): Claude escribe el contenido en el idioma de sus clientes y el hub la dibuja con diseño de alta gama (portada con fotos o videos, secciones, mapa, reservas o visitas, y para inmobiliarias unidades con disponibilidad, plan de pago y avance de obra). Tarda 1 a 2 minutos: después consultá estado_landing. Devuelve el link público y el link de revisión para mandarle al cliente (ahí deja cambios y sube su material, y la landing se actualiza sola).',
    inputSchema: {
      type: 'object',
      properties: {
        prospecto_id: { type: 'string', description: 'Id de la carpeta (de buscar_cliente).' },
        que_mostrar: { type: 'string', description: 'Qué tiene que mostrar la landing: el proyecto, el emprendimiento, el estudio o la solución (1 a 3 oraciones).' },
        plantilla: PLANTILLA,
        drive: DRIVE,
        indicaciones: { type: 'string', description: 'Pedidos puntuales: datos reales (unidades, precios, m², entrega, ubicación), tono, idioma, qué destacar.' },
      },
      required: ['prospecto_id', 'que_mostrar'],
    },
  },
  {
    name: 'estado_landing',
    description: 'Estado de una landing armada con armar_landing (o desde el hub), sus links y los cambios que pidió el cliente desde su link de revisión.',
    inputSchema: { type: 'object', properties: { id: { type: 'string', description: 'Id que devolvió armar_landing (o que muestra leer_cliente).' } }, required: ['id'] },
  },
  {
    name: 'mejorar_landing',
    description: 'Rehace una landing con un pedido (qué cambiar) y/o más material de Google Drive. Mantiene lo que no se pide cambiar; la versión anterior queda guardada en el hub para volver atrás.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string' }, pedido: { type: 'string', description: 'Qué cambiar.' }, drive: DRIVE, plantilla: PLANTILLA },
      required: ['id'],
    },
  },
  {
    name: 'correcciones_redes',
    description:
      'Mejoras y correcciones que los socios escribieron con "Editar" en los posts del panel de redes de brixx (/redes). Sin id: lista las pendientes (post, nombre, texto, quién y cuándo). Con id: la marca hecha, después de aplicarla en public/material/panel-redes/brixx/ (config.json, imágenes y reels).',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Id de la corrección que ya se aplicó (para marcarla hecha).' },
        todas: { type: 'boolean', description: 'true: también las hechas de los últimos 30 días.' },
      },
    },
  },
  {
    name: 'generar_voz',
    description:
      'Genera la voz en off de un video con la cuenta de ElevenLabs del hub (voz "Fran", la de los videos de brixx): un MP3 por texto (una escena cada uno, con la entonación encadenada) y el tiempo de cada palabra, para sincronizar subtítulos y animaciones. Para videos hechos a mano desde Claude Code; nadie necesita su propia clave. Devuelve JSON: escenas [{url, duracion, palabras: [[palabra, inicio, fin], ...]}]; las url se bajan sin sesión durante 24 h. Gasta créditos de ElevenLabs: pedila cuando el texto esté cerrado.',
    inputSchema: {
      type: 'object',
      properties: {
        textos: { type: 'array', items: { type: 'string' }, description: 'La narración de cada escena, en orden (1 a 20; hasta 6.000 caracteres en total).' },
      },
      required: ['textos'],
    },
  },
]

// ---------------------------------------------------------------------------
// Landings (las arma la función "agentes")

async function agentes(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const r = await fetch(`${URL_SUPABASE}/functions/v1/agentes`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', Authorization: `Bearer ${ANON}`, apikey: ANON, 'x-brixx-conector': await hmac('conector-agentes') },
    body: JSON.stringify(body),
  })
  const datos = (await r.json().catch(() => ({}))) as Record<string, unknown>
  if (!r.ok) throw new Error(String(datos.error ?? `La función de landings respondió ${r.status}.`))
  return datos
}

const links = (d: Fila) => `Landing: ${HUB_URL}/d/${d.token_publico}\nLink de revisión para el cliente: ${HUB_URL}/r/${d.token_revision}`
const avisoDrive = (drive: unknown) =>
  drive === false ? '\nOjo: falta la clave de Google para leer Drive (GOOGLE_DRIVE_API_KEY en Supabase): los links quedaron anotados pero no se importó el material.' : ''

async function armarLanding(a: Record<string, unknown>): Promise<string> {
  const id = String(a.prospecto_id ?? '')
  if (!UUID.test(id)) return 'prospecto_id inválido: buscalo con buscar_cliente (si es nuevo, cargalo antes con cargar_intervencion).'
  const solucion = corto(a.que_mostrar, 600)
  if (!solucion) return 'Falta que_mostrar.'
  const r = await agentes({
    accion: 'armar_demo',
    prospecto_id: id,
    solucion,
    servicio: 'Landing premium',
    plantilla: a.plantilla,
    drive: Array.isArray(a.drive) ? a.drive : [],
    instrucciones: a.indicaciones ? `Lo pide un socio de brixx desde Claude:\n${corto(a.indicaciones, 2000)}` : null,
  })
  return `Armando la landing (id: ${r.id}). Tarda 1 a 2 minutos: consultá estado_landing.\n${links(r)}${avisoDrive(r.drive)}`
}

async function estadoLanding(id: string): Promise<string> {
  if (!UUID.test(id)) return 'Id inválido.'
  const { data: d } = await admin
    .from('demos_armadas')
    .select('id, titulo, estado, error, token_publico, token_revision, material, contenido, revisiones, updated_at, prospecto_id')
    .eq('id', id)
    .maybeSingle()
  if (!d) return 'No existe esa landing.'
  const colgada = d.estado === 'armando' && Date.now() - new Date(d.updated_at).getTime() > 6 * 60_000
  const estado =
    d.estado === 'lista'
      ? 'Lista.'
      : d.estado === 'error' || colgada
        ? `No salió: ${d.error ?? 'se cortó'}. Probá mejorar_landing para reintentar.`
        : 'Armándose (volvé a consultar en unos segundos; mientras, el link muestra la versión anterior si había).'
  const c = (d.contenido ?? {}) as { plantilla?: string; idioma?: string; unidades?: { items?: unknown[] } | null }
  const revs = ((d.revisiones ?? []) as { autor: string; nombre?: string; fecha: string; notas: string; avisos?: string[] }[]).slice(-5)
  return [
    `${d.titulo ?? 'Landing'} · ${estado}`,
    c.plantilla ? `Variante: ${c.plantilla}${c.idioma ? ` · idioma: ${c.idioma}` : ''}${c.unidades?.items?.length ? ` · ${c.unidades.items.length} unidades` : ''}` : '',
    `Material: ${((d.material ?? []) as unknown[]).length} archivo(s).`,
    links(d),
    d.prospecto_id ? `Carpeta: ${linkCarpeta(d.prospecto_id)}` : '',
    revs.length ? 'Últimos cambios pedidos:' : '',
    ...revs.map(
      (r) =>
        `- ${r.fecha.slice(0, 10)} · ${r.autor === 'cliente' ? `cliente${r.nombre ? ` (${r.nombre})` : ''}` : (r.nombre ?? 'socio')}: ${corto(r.notas || '(solo material)', 300)}${r.avisos?.length ? ` · avisos: ${r.avisos.join(' ')}` : ''}`,
    ),
  ]
    .filter(Boolean)
    .join('\n')
}

async function mejorarLanding(a: Record<string, unknown>): Promise<string> {
  const id = String(a.id ?? '')
  if (!UUID.test(id)) return 'Id inválido.'
  const drive = Array.isArray(a.drive) ? a.drive : []
  const pedido = String(a.pedido ?? '').trim()
  if (!pedido && !drive.length && !a.plantilla) return 'Decime qué cambiar o pasá material de Drive.'
  const { data: d } = await admin.from('demos_armadas').select('token_publico, token_revision').eq('id', id).maybeSingle()
  if (!d) return 'No existe esa landing.'
  const r = await agentes({ accion: 'rehacer_demo', id, instrucciones: pedido, drive, plantilla: a.plantilla })
  return `Rehaciendo la landing (1 a 2 minutos; mientras, el link muestra la versión anterior). Consultá estado_landing.\n${links(d)}${avisoDrive(r.drive)}`
}

async function buscarCliente(texto: string): Promise<string> {
  const q = normalizar(String(texto ?? '')).replace(/^@/, '').replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '').trim()
  if (q.length < 2) return 'Escribí al menos 2 letras para buscar.'
  const digitos = q.replace(/\D/g, '')
  const filas = (await new Hub(admin).prospectos()).filter((p) => {
    const campos = normalizar([p.nombre, p.empresa, p.instagram, p.web, p.email].filter(Boolean).join(' '))
    return campos.includes(q) || (digitos.length >= 6 && String(p.telefono ?? '').replace(/\D/g, '').includes(digitos))
  })
  if (!filas.length) return `No hay ninguna carpeta que coincida con "${texto}". Si es un cliente nuevo, cargalo con cargar_intervencion sin prospecto_id.`
  return filas
    .slice(0, 10)
    .map((p) =>
      [
        `- id: ${p.id}`,
        nombreDe(p),
        `etapa: ${p.etapa}`,
        p.rubro ? `rubro: ${p.rubro}` : '',
        p.instagram ? `instagram: ${p.instagram}` : '',
        p.web ? `web: ${p.web}` : '',
        p.telefono ? `tel: ${p.telefono}` : '',
        `carpeta: ${linkCarpeta(p.id as string)}`,
      ]
        .filter(Boolean)
        .join(' | '),
    )
    .join('\n')
}

async function leerCliente(id: string): Promise<string> {
  if (!UUID.test(id)) return 'Id de carpeta inválido.'
  const { data: p } = await admin.from('prospectos').select('*').eq('id', id).maybeSingle()
  if (!p) return 'No existe esa carpeta.'
  const s = p.sintesis as {
    situacion?: string
    objetivos?: string[]
    soluciones?: { solucion: string; servicio: string }[]
    hacer_ahora?: { accion: string; fecha: string | null }[]
    falta_saber?: string[]
  } | null
  const { data: gs } = await admin
    .from('grabaciones')
    .select('id, titulo, origen, estado, created_at, analisis')
    .eq('prospecto_id', id)
    .order('created_at', { ascending: false })
    .limit(6)
  const { data: ls } = await admin
    .from('demos_armadas')
    .select('id, titulo, estado, token_publico, updated_at')
    .eq('prospecto_id', id)
    .order('created_at', { ascending: false })
    .limit(5)
  const lineas = [
    `${nombreDe(p)} · etapa: ${p.etapa} · carpeta: ${linkCarpeta(id)}`,
    ...['rubro', 'industria', 'telefono', 'email', 'instagram', 'web', 'responsable', 'proxima_accion', 'fecha_proxima_accion'].map((k) =>
      p[k] ? `${k}: ${p[k]}` : '',
    ),
    p.notas ? `notas: ${corto(p.notas, 1200)}` : '',
    s?.situacion ? `situación: ${s.situacion}` : '',
    s?.objetivos?.length ? `objetivos: ${s.objetivos.join('; ')}` : '',
    s?.soluciones?.length ? `soluciones que le proponemos: ${s.soluciones.map((x) => `${x.solucion} (${x.servicio})`).join('; ')}` : '',
    s?.hacer_ahora?.length ? `hacer ahora: ${s.hacer_ahora.map((x) => x.accion + (x.fecha ? ` (${x.fecha})` : '')).join('; ')}` : '',
    s?.falta_saber?.length ? `falta saber: ${s.falta_saber.join('; ')}` : '',
    gs?.length ? 'intervenciones recientes:' : 'Sin intervenciones todavía.',
    ...(gs ?? []).map(
      (g) =>
        `- ${String(g.created_at).slice(0, 10)} · ${g.titulo} (${g.origen}, ${g.estado})${(g.analisis as Fila | null)?.en_una_linea ? ` · ${(g.analisis as Fila).en_una_linea}` : ''}`,
    ),
    ls?.length ? 'landings y demos (id para estado_landing / mejorar_landing):' : '',
    ...(ls ?? []).map((l) => `- id: ${l.id} · ${l.titulo ?? 'Landing'} (${l.estado}) · ${HUB_URL}/d/${l.token_publico}`),
  ]
  return lineas.filter(Boolean).join('\n')
}

async function cargarIntervencion(a: { texto?: string; urls?: unknown; prospecto_id?: string; titulo?: string }): Promise<string> {
  const texto = String(a.texto ?? '').trim().slice(0, 15000)
  const urls = (Array.isArray(a.urls) ? a.urls : [])
    .map((u) => String(u).trim())
    .filter((u) => u && u.length < 500)
    .slice(0, 5)
  if (!texto && !urls.length) return 'Falta el texto o algún link para cargar.'
  let prospectoId: string | null = null
  if (a.prospecto_id) {
    if (!UUID.test(a.prospecto_id)) return 'prospecto_id inválido: buscalo con buscar_cliente.'
    const { data } = await admin.from('prospectos').select('id').eq('id', a.prospecto_id).maybeSingle()
    if (!data) return 'No existe esa carpeta: buscala con buscar_cliente o cargá sin prospecto_id.'
    prospectoId = a.prospecto_id
  }
  const titulo = corto(a.titulo || `Desde Claude: ${texto || urls[0]}`, 90)
  const { data, error } = await admin
    .from('grabaciones')
    .insert({ titulo, prospecto_id: prospectoId, grabado_por: 'Claude (conector)', origen: 'texto', estado: 'pendiente', texto_original: texto || null, urls })
    .select('id')
    .single()
  if (error) return `No se pudo cargar: ${error.message}`
  const id = data.id as string
  // Mismo procesamiento que el botón del hub (función "grabaciones"), firmado con la clave del servidor.
  const r = await fetch(`${URL_SUPABASE}/functions/v1/grabaciones`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', Authorization: `Bearer ${ANON}`, 'x-brixx-token': await hmac(`grabacion:${id}`) },
    body: JSON.stringify({ accion: 'procesar', id }),
  }).catch((e) => ({ ok: false, statusText: String(e) }) as Response)
  const estado = r.ok ? ((await r.json().catch(() => ({}))) as { estado?: string; falta?: string }) : null
  if (!estado) return `Intervención guardada (id: ${id}), pero no se pudo arrancar el análisis. Se puede procesar desde ${HUB_URL}/grabaciones/${id}.`
  if (estado.falta) return `Intervención guardada (id: ${id}) y pendiente: falta cargar la clave de ${estado.falta} en el hub.`
  return `Intervención cargada (id: ${id}). El hub la está analizando: consultá estado_intervencion en alrededor de un minuto.`
}

async function estadoIntervencion(id: string): Promise<string> {
  if (!UUID.test(id)) return 'Id inválido.'
  const { data: g } = await admin.from('grabaciones').select('id, estado, error, analisis, prospecto_id').eq('id', id).maybeSingle()
  if (!g) return 'No existe esa intervención.'
  if (g.estado === 'error') return `El análisis falló: ${g.error ?? 'sin detalle'}. Se puede reintentar desde ${HUB_URL}/grabaciones/${id}.`
  if (g.estado !== 'lista') return `Todavía está en "${g.estado}". Volvé a consultar en unos segundos.`
  const a = (g.analisis ?? {}) as {
    en_una_linea?: string
    dolores?: string[]
    cuellos_de_botella?: string[]
    soluciones?: { solucion: string; servicio: string }[]
    falta_saber?: string[]
    propuesta?: { asunto: string; mensaje: string }
    carpeta_creada?: boolean
  }
  let carpeta = ''
  if (g.prospecto_id) {
    const { data: p } = await admin.from('prospectos').select('nombre, empresa, etapa').eq('id', g.prospecto_id).maybeSingle()
    if (p) carpeta = `${a.carpeta_creada ? 'Carpeta NUEVA creada' : 'Carpeta actualizada'}: ${nombreDe(p)} (etapa ${p.etapa}) · id ${g.prospecto_id} · ${linkCarpeta(g.prospecto_id)}`
  }
  return [
    carpeta,
    a.en_una_linea ? `En una línea: ${a.en_una_linea}` : '',
    a.dolores?.length ? `Dolores: ${a.dolores.join('; ')}` : '',
    a.cuellos_de_botella?.length ? `Cuellos de botella: ${a.cuellos_de_botella.join('; ')}` : '',
    a.soluciones?.length ? `Soluciones: ${a.soluciones.map((s) => `${s.solucion} (${s.servicio})`).join('; ')}` : '',
    a.falta_saber?.length ? `Falta saber: ${a.falta_saber.join('; ')}` : '',
    a.propuesta?.mensaje ? `Mensaje para el cliente (${a.propuesta.asunto}):\n${a.propuesta.mensaje}` : '',
    `Intervención: ${HUB_URL}/grabaciones/${id}`,
  ]
    .filter(Boolean)
    .join('\n')
}

async function completarCliente(a: Record<string, unknown>): Promise<string> {
  const id = String(a.id ?? '')
  if (!UUID.test(id)) return 'Id de carpeta inválido.'
  const { data: p } = await admin.from('prospectos').select('*').eq('id', id).maybeSingle()
  if (!p) return 'No existe esa carpeta.'
  const cambios: Record<string, string> = {}
  const ignorados: string[] = []
  const poner = (campo: string, valor: unknown) => {
    const v = String(valor ?? '').trim().slice(0, 300)
    if (!v) return
    if (p[campo]) ignorados.push(campo)
    else cambios[campo] = v
  }
  poner('empresa', a.empresa)
  poner('rubro', a.rubro)
  poner('industria', a.industria)
  poner('telefono', a.telefono)
  poner('email', a.email)
  const ig = String(a.instagram ?? '').trim().replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/\/.*$/, '')
  if (ig) poner('instagram', `https://www.instagram.com/${ig}/`)
  const web = String(a.web ?? '').trim()
  if (web) poner('web', /^https?:\/\//i.test(web) ? web : `https://${web}`)
  const nota = String(a.nota ?? '').trim().slice(0, 1000)
  if (nota) {
    const fecha = new Date().toLocaleDateString('es-AR', { timeZone: ZONA, day: '2-digit', month: '2-digit' })
    const linea = `[${fecha} · Claude] ${nota}`
    cambios.notas = p.notas ? `${p.notas}\n${linea}` : linea
  }
  if (!Object.keys(cambios).length) return `No había nada para completar${ignorados.length ? ` (ya cargado: ${ignorados.join(', ')})` : ''}.`
  const { error } = await admin.from('prospectos').update(cambios).eq('id', id)
  if (error) return `No se pudo guardar: ${error.message}`
  return `Listo: ${Object.keys(cambios).join(', ')} en ${nombreDe(p)}.${ignorados.length ? ` No se tocó lo ya cargado: ${ignorados.join(', ')}.` : ''} ${linkCarpeta(id)}`
}

// ---------------------------------------------------------------------------
// Voz en off (ElevenLabs con la clave del hub)

async function generarVoz(a: Record<string, unknown>): Promise<string> {
  const textos = (Array.isArray(a.textos) ? a.textos : []).map((t) => String(t ?? '').replace(/\s+/g, ' ').trim()).filter(Boolean)
  if (!textos.length || textos.length > 20) return 'Pasá entre 1 y 20 textos (uno por escena).'
  if (textos.join('').length > 6000) return 'Son más de 6.000 caracteres: partilo en dos pedidos.'
  if (!vozConfigurada()) return 'El hub no tiene la clave de ElevenLabs (ELEVENLABS_API_KEY en los secrets de Supabase).'
  const carpeta = `conector/${crypto.randomUUID()}`
  const audios = await vozDeEscenas(textos, async (i, mp3) => {
    const path = `${carpeta}/escena-${i}.mp3`
    const { error } = await admin.storage.from('videos').upload(path, new Blob([mp3], { type: 'audio/mpeg' }), { contentType: 'audio/mpeg', upsert: true })
    if (error) throw new Error(`No se pudo guardar el audio: ${error.message}`)
    return path
  })
  const { data: firmadas, error } = await admin.storage.from('videos').createSignedUrls(audios.map((x) => x.path!), 24 * 3600)
  if (error) throw new Error(`No se pudieron firmar los audios: ${error.message}`)
  return JSON.stringify({
    voz: 'Fran (ElevenLabs, eleven_multilingual_v2)',
    escenas: audios.map((x, i) => ({
      url: firmadas?.[i]?.signedUrl ?? null,
      duracion: x.duracion,
      palabras: x.palabras.map((p) => [p.w, p.s, p.e]),
    })),
  })
}

// ---------------------------------------------------------------------------
// Correcciones del panel de redes de brixx

async function correccionesRedes(a: Record<string, unknown>): Promise<string> {
  const id = String(a.id ?? '').trim()
  if (id) {
    if (!UUID.test(id)) return 'Id de corrección inválido.'
    const { data, error } = await admin.from('redes_correcciones').update({ estado: 'hecha', hecha_at: new Date().toISOString() }).eq('id', id).select('post, nombre').maybeSingle()
    if (error) return `No se pudo marcar: ${error.message}`
    if (!data) return 'No existe esa corrección.'
    return `Listo: marcada hecha (post ${data.post} · ${data.nombre}).`
  }
  let q = admin.from('redes_correcciones').select('id, post, nombre, texto, estado, por, created_at').order('post').order('created_at')
  q = a.todas ? q.gte('created_at', new Date(Date.now() - 30 * 864e5).toISOString()) : q.eq('estado', 'pendiente')
  const { data, error } = await q
  if (error) return `No se pudieron leer: ${error.message}`
  if (!data?.length) return a.todas ? 'No hay correcciones en los últimos 30 días.' : 'No hay correcciones pendientes.'
  return data
    .map((c) => {
      const f = new Date(c.created_at).toLocaleDateString('es-AR', { timeZone: ZONA, day: '2-digit', month: '2-digit' })
      return `- [${c.id}] Post ${c.post} · ${c.nombre} (${f}${c.por ? ` · ${c.por}` : ''}${c.estado === 'hecha' ? ' · hecha' : ''}): ${c.texto}`
    })
    .join('\n')
}

async function llamar(nombre: string, a: Record<string, unknown>): Promise<string> {
  switch (nombre) {
    case 'buscar_cliente':
      return await buscarCliente(String(a.texto ?? ''))
    case 'leer_cliente':
      return await leerCliente(String(a.id ?? ''))
    case 'cargar_intervencion':
      return await cargarIntervencion(a as { texto?: string; urls?: unknown; prospecto_id?: string; titulo?: string })
    case 'estado_intervencion':
      return await estadoIntervencion(String(a.id ?? ''))
    case 'completar_cliente':
      return await completarCliente(a)
    case 'armar_landing':
      return await armarLanding(a)
    case 'estado_landing':
      return await estadoLanding(String(a.id ?? ''))
    case 'mejorar_landing':
      return await mejorarLanding(a)
    case 'generar_voz':
      return await generarVoz(a)
    case 'correcciones_redes':
      return await correccionesRedes(a)
    default:
      throw new Error(`Herramienta desconocida: ${nombre}`)
  }
}

// ---------------------------------------------------------------------------
// MCP (JSON-RPC 2.0 por HTTP, respuestas JSON, sin sesión)

type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> }

async function rpc(m: Rpc): Promise<Record<string, unknown> | null> {
  const ok = (result: unknown) => ({ jsonrpc: '2.0', id: m.id, result })
  const err = (code: number, message: string) => ({ jsonrpc: '2.0', id: m.id ?? null, error: { code, message } })
  if (m.id === undefined || m.id === null) return null // notificación
  switch (m.method) {
    case 'initialize':
      return ok({
        protocolVersion: typeof m.params?.protocolVersion === 'string' ? m.params.protocolVersion : '2025-06-18',
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'brixx-hub', version: '1.3.0' },
        instructions:
          'Hub de gestión de brixx (agencia de soluciones digitales e IA). Para un cliente nuevo o una actualización: buscar_cliente primero; si no existe, cargar_intervencion sin prospecto_id (crea la carpeta); si existe, con su prospecto_id. Después estado_intervencion para traer el análisis. completar_cliente solo completa datos vacíos. Landings premium (servicio de brixx, por ejemplo para arquitectos e inmobiliarias): armar_landing con el prospecto_id y, si hay, links de Google Drive con el material; estado_landing para ver cómo va y pasarle al socio el link de revisión para el cliente; mejorar_landing para cambios. Voz en off para un video: generar_voz (usa la cuenta de ElevenLabs del hub). Mejoras pedidas desde el panel de redes de brixx: correcciones_redes.',
      })
    case 'ping':
      return ok({})
    case 'tools/list':
      return ok({ tools: HERRAMIENTAS })
    case 'tools/call': {
      const nombre = String(m.params?.name ?? '')
      if (!HERRAMIENTAS.some((h) => h.name === nombre)) return err(-32602, `Herramienta desconocida: ${nombre}`)
      try {
        const texto = await llamar(nombre, (m.params?.arguments ?? {}) as Record<string, unknown>)
        return ok({ content: [{ type: 'text', text: texto }] })
      } catch (e) {
        return ok({ content: [{ type: 'text', text: textoError(e) }], isError: true })
      }
    }
    default:
      return err(-32601, `Método no soportado: ${m.method}`)
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  const partes = new URL(req.url).pathname.split('/').filter(Boolean)
  const i = partes.lastIndexOf('conector')
  const clave = i >= 0 ? (partes[i + 1] ?? '') : ''

  // Hub: el socio pide el enlace para pegar en Claude
  if (!clave) {
    if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405)
    if (!(await esMiembro(req))) return json({ error: 'No autorizado' }, 401)
    const body = await req.json().catch(() => ({}))
    if (body?.accion !== 'enlace') return json({ error: 'Acción desconocida' }, 400)
    return json({ url: `${URL_SUPABASE}/functions/v1/conector/${await claveConector()}` })
  }

  if (!igual(clave, await claveConector())) return json({ error: 'No autorizado' }, 401)
  if (req.method === 'GET') return new Response('Método no permitido', { status: 405, headers: CORS })
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405)

  let cuerpo: Rpc | Rpc[]
  try {
    cuerpo = await req.json()
  } catch {
    return json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'JSON inválido' } }, 400)
  }
  if (Array.isArray(cuerpo)) {
    const respuestas = (await Promise.all(cuerpo.map(rpc))).filter(Boolean)
    return respuestas.length ? json(respuestas) : new Response(null, { status: 202, headers: CORS })
  }
  const r = await rpc(cuerpo)
  return r ? json(r) : new Response(null, { status: 202, headers: CORS })
})
