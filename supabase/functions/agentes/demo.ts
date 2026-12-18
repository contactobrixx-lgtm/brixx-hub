// Demo armada por Claude desde una solución de la carpeta del cliente ("Armar demo").
// Claude escribe solo el CONTENIDO (idioma, marca, colores, portada, mapa, reservas, catálogo, pasos y
// preguntas) con un esquema fijo; el hub lo dibuja con su diseño en /d/<token> (DemoArmada.tsx).
// Así sale en ~1 minuto y siempre prolija. Al terminar crea la ficha en Demos web ("en desarrollo").
// Mantener ESQUEMA_DEMO en sincronía con `ContenidoDemo` en src/types/db.ts.
import type Anthropic from 'npm:@anthropic-ai/sdk@1.8.0'
import { nombreCliente, pensarJSON, type Contexto, type Fila } from './comun.ts'
import { driveConfigurado, esLinkDrive, importarDrive } from './drive.ts'
import { mediaComoMaterial, mediaDelCliente } from './media.ts'
import { textoError } from '../asistente/errores.ts'

/**
 * URL pública de un archivo de la demo: del bucket "demos" (material y videos 3D) o, si empieza con "/", del sitio
 * del hub (material de referencia en public/material/).
 */
export const urlDemos = (path: string) =>
  path.startsWith('/')
    ? `${(Deno.env.get('HUB_URL') ?? 'https://brixx-hub.vercel.app').replace(/\/$/, '')}${path}`
    : `${Deno.env.get('SUPABASE_URL')}/storage/v1/object/public/demos/${path}`

/** Tope de imágenes que mira Claude por demo */
export const MAX_MATERIAL = 20

export interface Material {
  path: string
  /** Si es un video: su archivo (path es su primer cuadro) */
  video?: string | null
  nombre?: string
  ancho?: number | null
  alto?: number | null
  de?: 'socio' | 'cliente'
}

const T = { type: 'string' }
const N = { type: 'number' }
const lista = (items: unknown) => ({ type: 'array', items })
const objeto = (properties: Record<string, unknown>) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false })
/**
 * Sin uniones con null ni enum: con muchas, Anthropic rechaza el esquema ("compiled grammar is too large").
 * Cada módulo opcional lleva `usar` (false = no va), los índices sin imagen van en -1 y las opciones como texto
 * con la lista en la descripción; `normalizarDemo()` lo deja como lo espera la página (null, valores válidos).
 */
const opcional = (properties: Record<string, unknown>) => objeto({ usar: { type: 'boolean' }, ...properties })
const uno = (opciones: readonly string[]) => ({ type: 'string', description: `Una de: ${opciones.join(', ')}.` })
const INDICE = { type: 'integer', description: 'Posición en el material (desde 0); -1 si no hay.' }
const ESTILOS = ['montana', 'mar', 'ciudad', 'calido', 'natural', 'minimal'] as const
const ESTADOS_LUGAR = ['ahora', 'proximo', 'pronto'] as const
const PRECIO_POR = ['grupo', 'persona'] as const
const DE_CHAT = ['cliente', 'bot', 'vendedor'] as const
const ESTADOS_UNIDAD = ['disponible', 'reservada', 'vendida'] as const
const ESTADOS_AVANCE = ['hecho', 'en_curso', 'pendiente'] as const
const MODULOS = ['mapa', 'reservas', 'chat', 'catalogo', 'unidades', 'avance', 'obras'] as const

/** Las etiquetas de la interfaz, en el idioma de la demo */
const TEXTOS = [
  'reservar',
  'ver_mapa',
  'elegir_dia',
  'cuanto_tiempo',
  'a_que_hora',
  'ocupado',
  'personas',
  'extras',
  'continuar',
  'atras',
  'metodo_pago',
  'pagar',
  'procesando',
  'confirmado',
  'que_sigue',
  'nueva_reserva',
  'total',
  'aviso_demo',
  'como_llegar',
  'abrir_maps',
  'ahora',
  'proximo',
  'pronto',
  'hora',
  'horas',
  'hasta',
  'tu_reserva',
  'por_persona',
  'consultar',
  'tarjeta',
  'numero_tarjeta',
  'vencimiento',
  'telefono',
  // Inmuebles (unidades, plan de pago y avance de obra)
  'disponible',
  'reservada',
  'vendida',
  'dormitorios',
  'banos',
  'superficie',
  'exterior',
  'piso',
  'ver_detalle',
  'agendar_visita',
  'todas',
  'solo_disponibles',
  'plan_de_pago',
  'anticipo',
  'cuotas',
  'cuota',
  'entrega',
] as const

/**
 * El servicio de landings premium tiene variantes por rubro: comparten el diseño y suman módulos propios.
 *   general       · cualquier negocio (mapa, reservas, catálogo)
 *   arquitectura  · estudios y arquitectos: obras (portfolio), proceso y primera reunión
 *   inmobiliaria  · desarrolladoras, inmobiliarias y real estate: unidades con disponibilidad y plan de pago, avance de obra y visitas
 */
export const PLANTILLAS = ['general', 'arquitectura', 'inmobiliaria'] as const
export type Plantilla = (typeof PLANTILLAS)[number]
export const esPlantilla = (x: unknown): x is Plantilla => PLANTILLAS.includes(x as Plantilla)

const sinTildes = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
/** La variante que corresponde por el rubro del cliente y la solución */
export function detectarPlantilla(p: Fila, solucion: string): Plantilla {
  const t = sinTildes([p.rubro, p.industria, p.empresa, solucion].filter(Boolean).join(' '))
  if (
    /inmobiliar|desarrolladora|real estate|bienes raices|emprendimiento|loteo|barrio cerrado|countr|constructora|venta de departamentos|immobiliar|propiedades/.test(
      t,
    )
  )
    return 'inmobiliaria'
  if (/arquitect|architett|architect|interiorism|estudio de diseno|paisajis/.test(t)) return 'arquitectura'
  return 'general'
}

export const ESQUEMA_DEMO = objeto({
  idioma: T,
  titulo: T,
  marca: objeto({ nombre: T, eslogan: T }),
  paleta: objeto({ primario: T, acento: T, fondo: T, texto: T }),
  estilo: uno(ESTILOS),
  hero: objeto({ titulo: T, subtitulo: T, pastillas: lista(T), boton_principal: T, boton_secundario: T }),
  textos: objeto(Object.fromEntries(TEXTOS.map((k) => [k, T]))),
  mapa: opcional({
    titulo: T,
    texto: T,
    lugares: lista(objeto({ nombre: T, detalle: T, lat: N, lng: N, estado: uno(ESTADOS_LUGAR), fechas: T, como_llegar: T })),
  }),
  reservas: opcional({
    titulo: T,
    texto: T,
    duraciones: lista({ type: 'integer' }),
    desde: { type: 'integer' },
    hasta: { type: 'integer' },
    preparacion: objeto({ etiqueta: T, explicacion: T }),
    precio: N,
    moneda: T,
    precio_por: uno(PRECIO_POR),
    capacidad: { type: 'integer' },
    extras: lista(objeto({ nombre: T, detalle: T, precio: N, por_persona: { type: 'boolean' } })),
    metodos_pago: lista(T),
    despues: lista(T),
    mensaje_whatsapp: T,
  }),
  // Bot o asistente de WhatsApp: charlas de ejemplo con el negocio (null si la solución no es un bot)
  chat: opcional({
    titulo: T,
    texto: T,
    contacto: T,
    conversaciones: lista(objeto({ titulo: T, mensajes: lista(objeto({ de: uno(DE_CHAT), texto: T })) })),
  }),
  catalogo: opcional({
    titulo: T,
    texto: T,
    moneda: T,
    categorias: lista(objeto({ nombre: T, items: lista(objeto({ nombre: T, descripcion: T, precio: { type: 'number', description: '-1 = a consultar.' } })) })),
  }),
  pasos: objeto({ titulo: T, items: lista(objeto({ titulo: T, texto: T })) }),
  preguntas: objeto({ titulo: T, items: lista(objeto({ pregunta: T, respuesta: T })) }),
  contacto: objeto({ titulo: T, texto: T, boton: T }),
  // Con material del cliente: qué foto va en la portada y cuáles en la galería (índices del material, desde 0)
  portada: INDICE,
  // Banda de cifras bajo la portada y secciones editoriales (imagen o video del material + texto)
  numeros: lista(objeto({ valor: T, etiqueta: T })),
  secciones: lista(objeto({ titulo: T, texto: T, puntos: lista(objeto({ titulo: T, texto: T })), etiquetas: lista(T), indice: INDICE })),
  galeria_titulo: T,
  galeria: lista(objeto({ indice: { type: 'integer' }, titulo: T, texto: T })),
  // Inmuebles y arquitectura (null en el resto). Imágenes por índice del material; -1 = sin imagen.
  unidades: opcional({
    titulo: T,
    texto: T,
    moneda: T,
    financiacion: objeto({ anticipo_pct: N, cuotas: { type: 'integer' }, texto: T }),
    items: lista(
      objeto({
        nombre: T,
        tipologia: T,
        dormitorios: { type: 'integer' },
        banos: { type: 'integer' },
        superficie: N,
        exterior: N,
        piso: T,
        orientacion: T,
        precio: N,
        estado: uno(ESTADOS_UNIDAD),
        indice: INDICE,
        plano: INDICE,
      }),
    ),
  }),
  avance: opcional({
    titulo: T,
    texto: T,
    entrega: T,
    etapas: lista(objeto({ nombre: T, estado: uno(ESTADOS_AVANCE), fecha: T, porcentaje: { type: 'integer' } })),
  }),
  obras: opcional({ titulo: T, texto: T, items: lista(objeto({ nombre: T, lugar: T, anio: T, tipo: T, texto: T, indice: INDICE })) }),
})

const valorDe = <T extends string>(v: unknown, opciones: readonly T[], porDefecto: T): T =>
  opciones.includes(
    String(v ?? '')
      .trim()
      .toLowerCase() as T,
  )
    ? (String(v).trim().toLowerCase() as T)
    : porDefecto

/** Deja la salida del esquema como la espera la página: módulos sin usar en null, -1 en null y opciones válidas */
// deno-lint-ignore no-explicit-any
function normalizarDemo(r: any): Salida {
  for (const k of MODULOS) {
    if (!r[k] || r[k].usar !== true) r[k] = null
    else delete r[k].usar
  }
  r.estilo = valorDe(r.estilo, ESTILOS, 'minimal')
  if (typeof r.portada !== 'number' || r.portada < 0) r.portada = null
  for (const x of r.secciones ?? []) if (typeof x.indice !== 'number' || x.indice < 0) x.indice = null
  for (const l of r.mapa?.lugares ?? []) l.estado = valorDe(l.estado, ESTADOS_LUGAR, 'ahora')
  if (r.reservas) {
    r.reservas.precio_por = valorDe(r.reservas.precio_por, PRECIO_POR, 'grupo')
    if (!String(r.reservas.preparacion?.etiqueta ?? '').trim()) r.reservas.preparacion = null
  }
  for (const cv of r.chat?.conversaciones ?? []) for (const m of cv.mensajes ?? []) m.de = valorDe(m.de, DE_CHAT, 'bot')
  for (const cat of r.catalogo?.categorias ?? []) for (const it of cat.items ?? []) if (typeof it.precio !== 'number' || it.precio < 0) it.precio = null
  for (const u of r.unidades?.items ?? []) u.estado = valorDe(u.estado, ESTADOS_UNIDAD, 'disponible')
  for (const e of r.avance?.etapas ?? []) e.estado = valorDe(e.estado, ESTADOS_AVANCE, 'pendiente')
  return r
}

/** Las reglas de cada variante (van después de las reglas generales) */
const REGLAS_PLANTILLA: Record<Plantilla, string> = {
  general: `Variante: GENERAL. unidades, avance y obras van en null.`,
  arquitectura: `Variante: ARQUITECTURA (estudio o arquitecto). La landing es la del ESTUDIO o la de un PROYECTO del estudio.
- Web del estudio: obras = 3 a 6 obras (nombre, lugar, año, tipo: vivienda, interiorismo, comercial…, una línea que diga la \
idea, indice de su imagen o -1); secciones = la mirada del estudio, el proceso, los materiales; numeros = años, obras, m² \
proyectados; pasos = cómo trabajan (de la primera reunión a la obra); reservas = agendar la primera reunión o visita al estudio \
(precio 0, duraciones [1], sin extras, metodos_pago vacío); mapa = el estudio (y 1 o 2 obras visitables) o null.
- Un proyecto puntual del estudio: como la variante inmobiliaria (unidades y avance si se venden; si es una casa, sin unidades).
- catalogo en null salvo que venda servicios con precio. unidades y avance en null si no hay unidades a la venta.
- Tono: de revista de arquitectura. Luz, materia, proporción, silencio. Nada de "soluciones integrales".`,
  inmobiliaria: `Variante: INMOBILIARIA (desarrolladora, inmobiliaria, real estate). La landing vende un EMPRENDIMIENTO como si ya \
existiera (o la cartera de la inmobiliaria, con las propiedades como unidades).
- unidades: 4 a 10 unidades o tipologías reales del proyecto (nombre "2B · Piso 2", tipologia "2 ambientes", dormitorios, \
banos, superficie cubierta en m², exterior (balcón, patio o terraza; 0 si no tiene), piso, orientacion, precio (0 = consultar), \
estado: la mayoría disponibles, algunas reservadas y 1 o 2 vendidas para mostrar que se mueve. indice: la imagen de la unidad \
(render, foto) y plano: la del plano si hay en el material; -1 si no. moneda: la del mercado (USD en Argentina). \
financiacion: anticipo_pct (por ejemplo 30), cuotas (por ejemplo 36; 0 si no financia) y una línea de cómo se paga.
- avance: si está en pozo o en obra, 4 a 6 etapas (proyecto, excavación, estructura, cerramientos, terminaciones, entrega) con \
estado y porcentaje coherentes, fecha corta y "entrega" (por ejemplo "Diciembre 2027"). Si ya está terminado, null.
- mapa: el proyecto (estado "ahora") y 2 o 3 puntos de interés cercanos reales (colegio, parque, transporte, centro comercial) \
con estado "pronto". Cambiá textos.ahora por "El proyecto" y textos.pronto por "A minutos" (en el idioma de la demo); \
textos.proximo por "Cerca".
- reservas: agendar una visita al showroom o a la obra (precio 0, duraciones [1], desde/hasta del horario de visitas, \
capacidad 4, sin extras, metodos_pago vacío; despues: confirmación, recordatorio y quién los recibe). catalogo en null. obras en null.
- numeros: unidades, m² o metros al mar/al centro, año de entrega. secciones: el concepto, los espacios comunes (amenities en \
etiquetas), las terminaciones, la ubicación.
- Tono: lujo sobrio, nada de "¡oportunidad única!". Hablá de cómo se vive ahí.`,
}

const SISTEMA = `Sos el diseñador de demos de brixx, una agencia de IA y soluciones digitales. Armás el CONTENIDO de una demo web \
para mostrarle a un cliente cómo se vería la solución que le proponemos, como si ya estuviera funcionando. El hub la dibuja con \
un diseño fijo y prolijo: vos solo completás los datos del esquema. La va a ver el cliente (el dueño del negocio) y la tiene que \
sentir SUYA: su marca, su rubro, sus lugares, sus clientes.

Reglas:
- idioma: el de los clientes finales del negocio (código de 2 letras: "es", "it", "en", "pt", "de"…). Si el negocio está en \
Argentina, español rioplatense con voseo; si está en Italia, italiano; si no está claro, el del cliente. TODOS los textos, \
incluidas las etiquetas de "textos", van en ese idioma.
- titulo: el nombre corto de la demo para el hub, en español (por ejemplo "Sauna Valli · Mapa y reservas por hora").
- marca: el nombre del negocio si lo hay; si no, uno corto y creíble con el apellido o el lugar. eslogan breve.
- paleta: 4 colores hex (#rrggbb) que le queden al rubro y al lugar. "fondo" claro, "texto" oscuro con buen contraste, \
"primario" para títulos y fondos fuertes, "acento" para los botones (contraste con texto blanco).
- estilo: el fondo dibujado de la portada (montana, mar, ciudad, calido, natural, minimal).
- hero: título que venda el resultado (no la tecnología), corto y con fuerza (se dibuja grande, en serif), subtítulo de 1 o 2 \
oraciones, 3 pastillas cortas (sin emoji si el rubro es de alta gama: arquitectura, inmobiliaria, hotelería, diseño).
- El diseño es PREMIUM (serif fina, mucho aire, fotos grandes). Escribí como una marca de alta gama: frases cortas, concretas, \
sensoriales, sin exclamaciones ni relleno, nada de "¡Bienvenidos!".
- numeros: 3 cifras que vendan (valor corto + etiqueta: "6" "personas, solo para ustedes"; "120 m²" "de superficie"; \
"2027" "entrega"). Vacío si no hay cifras creíbles.
- secciones: 2 a 4 bloques editoriales que cuenten la propuesta (la experiencia, el proyecto, los materiales, las unidades o \
tipologías, los espacios comunes, la ubicación y el entorno, la terminación). Cada una: título, 1 o 2 oraciones, 0 a 3 puntos \
(título + una línea) y 0 a 6 etiquetas cortas (materiales, ambientes, amenities). indice: la imagen del material que la \
acompaña (si hay; no repitas la de la portada si podés), si no null.
- Arquitectos, estudios, desarrolladoras e inmobiliarias: la demo vende el PROYECTO como si ya existiera. Usá el material \
(renders, planos, bocetos, fotos de obra) en portada y secciones; lo demás lo dicen las reglas de la variante (al final).
- Módulos: completá SOLO los que muestran la solución, con usar: true; el resto con usar: false y sus campos vacíos (cuando \
estas reglas dicen que algo va "en null", es eso). Los índices de imagen que no van (portada, secciones) son -1; un precio a \
consultar, -1; una preparacion que no hace falta, con etiqueta vacía.
  · mapa: si el negocio tiene uno o varios lugares (o se mueve). 2 a 4 lugares con lat/lng reales y precisos de lugares que \
existan, estado ahora/proximo/pronto, fechas o horario y cómo llegar.
  · reservas: si se toman turnos u horas. desde/hasta = primera hora de inicio y hora de cierre (0-24). duraciones en horas \
(por ejemplo [1, 2, 3]). preparacion: si antes del primer turno hace falta algo (calentar, limpiar), con su etiqueta corta; si \
no, null. precio realista para el lugar, moneda (EUR, USD, ARS…), capacidad, 2 o 3 extras, métodos de pago que use o le \
convengan, "despues": 3 cosas que pasan después de pagar (confirmación, recordatorio, acceso) y el WhatsApp de confirmación.
  · chat: SOLO si la solución es un bot o asistente de WhatsApp (o Instagram); si no, null. contacto: el nombre que ve su \
cliente ("Asistente de {marca}"). 2 o 3 conversaciones típicas del rubro (título corto: "Consulta de precio", "Pedido \
mayorista", "Fuera de horario"), de 4 a 8 mensajes cortos como en WhatsApp: "cliente" pregunta, "bot" responde rápido y con \
datos del negocio (productos, precios y horarios inventados creíbles), y en al menos una el bot deriva a una persona del \
equipo ("vendedor", que se presenta con su nombre) para cerrar. Si hay chat, la portada y los pasos cuentan el bot.
  · catalogo: si vende productos o servicios con precio (carta, menú, tratamientos). 2 a 4 categorías con 3 a 5 ítems, moneda (ARS, EUR, USD…).
- pasos: 3 o 4 pasos de cómo funciona para su cliente final. preguntas: 3 o 4 preguntas frecuentes reales del rubro.
- contacto: invitación a escribir, con el texto del botón.
- textos.aviso_demo: "Demo preparada por brixx · datos de ejemplo · sin pagos reales" en el idioma de la demo.
- Basate en la carpeta del cliente. Lo que no se sepa (precios, lugares exactos, horarios), inventalo creíble: es una demo y \
el aviso lo aclara. Nunca pongas datos de contacto reales del cliente.
- Material del cliente: si te paso imágenes (<material>, numeradas desde 0), son lo real: fotos de su local o producto, \
bocetos, planos, mockups o referencias de estilo. Miralas bien y que la demo sea FIEL a eso: paleta sacada de los colores y \
materiales que se ven, estilo de la portada acorde, textos que describan lo que de verdad tiene (materiales, ambientes, \
capacidad, detalles). Un boceto o plano se interpreta como el proyecto (contalo como "así va a ser"). Las referencias de estilo \
de otras marcas sirven solo para el tono y los colores: no las muestres ni las nombres.
  · portada: el índice de la mejor foto para la portada (vertical o apaisada, que se vea el producto); null si no hay una buena.
  · galeria: 3 a 8 imágenes para mostrar (no referencias de otras marcas), en el orden en que cuentan mejor la historia, cada \
una con un título corto y una línea. galeria_titulo: el título de esa sección en el idioma de la demo ("El proyecto", \
"Il progetto"…). Sin material: portada null, galeria vacía y galeria_titulo vacío.
- Algunas imágenes del material son el primer cuadro de un VIDEO del cliente (te lo aclaro): elegilas para la portada o una \
sección, porque en la página se ven en movimiento.
- Unidades y obras: indice y plano son posiciones del material (desde 0); -1 si no hay imagen. Un plano va en "plano", \
nunca en la portada.
- Si te paso <demo_actual>, es la versión anterior: mantené lo que sigue sirviendo y cambiá lo que el material o el pedido \
(<pedido>, del socio de brixx o del propio cliente) piden cambiar. Si el pedido es del cliente, es su negocio: respetalo \
(textos, precios, lugares, colores) salvo que rompa el diseño; si pide algo que la página no puede hacer, hacé lo más \
parecido posible.`

interface Salida {
  titulo: string
  plantilla?: Plantilla
  unidades?: { items: { indice: number; plano: number; path?: string | null; plano_path?: string | null }[] } | null
  obras?: { items: { indice: number; path?: string | null }[] } | null
  portada: number | null
  portada_path?: string | null
  galeria: { indice: number; titulo: string; texto: string; path?: string }[]
  secciones: { indice: number | null; path?: string | null }[]
  marca: { nombre: string }
  hero: { subtitulo: string }
  [k: string]: unknown
}

export interface OpcionesDemo {
  /** La variante; si no viene, la que ya tenía o la que corresponde por el rubro */
  plantilla?: Plantilla | null
  /** Links de Google Drive con material para importar antes de armar */
  drive?: string[]
  /** Quién pasó esos links */
  de?: 'socio' | 'cliente'
}

/**
 * Importa el material de los links de Drive (si hay clave de Google) y lo suma primero al de la demo. Lo anota en el
 * último cambio pedido (con los avisos de lo que no se pudo) y en el pedido para Claude.
 */
async function sumarDrive(ctx: Contexto, d: Fila, o: OpcionesDemo): Promise<Fila> {
  const links = (o.drive ?? []).filter(esLinkDrive)
  if (!links.length || !driveConfigurado()) return d
  const previo = (d.material ?? []) as Material[]
  let nuevo: Material[] = []
  let avisos: string[] = []
  try {
    ;({ material: nuevo, avisos } = await importarDrive(ctx.db, d.id as string, links, {
      prefijo: o.de === 'cliente' ? 'c-' : 'm-',
      de: o.de ?? 'socio',
      yaEstan: previo.map((m) => m.path),
    }))
  } catch (e) {
    avisos = [textoError(e)]
  }
  const material = [...nuevo, ...previo].slice(0, MAX_MATERIAL)
  const revisiones = ((d.revisiones ?? []) as Fila[]).map((r, i, a) =>
    i === a.length - 1 ? { ...r, material: [...((r.material as string[]) ?? []), ...nuevo.map((m) => m.path)], avisos } : r,
  )
  const instrucciones = [
    d.instrucciones,
    nuevo.length ? `Del link de Google Drive se importaron ${nuevo.length} archivo(s): están primeros en <material>.` : '',
  ]
    .filter(Boolean)
    .join('\n')
  await ctx.db
    .from('demos_armadas')
    .update({ material, revisiones, instrucciones: instrucciones || null })
    .eq('id', d.id)
  return { ...d, material, revisiones, instrucciones }
}

/**
 * Demo nueva sin material: toma la media de la carpeta del cliente (la subida por los socios o, si no hay, la que el hub
 * busca en su Instagram, su web y Google Maps) y la copia como material, así la demo sale con su logo, sus colores y sus
 * fotos reales en lugar de datos de ejemplo.
 */
async function sumarMediaCliente(ctx: Contexto, d: Fila): Promise<Fila> {
  if (((d.material ?? []) as Material[]).length || d.contenido || !d.prospecto_id) return d
  let media: Awaited<ReturnType<typeof mediaDelCliente>> = []
  try {
    media = await mediaDelCliente(ctx, d.prospecto_id as string)
  } catch (e) {
    console.error('Media del cliente para la demo:', e)
  }
  const material = await mediaComoMaterial(ctx, d.id as string, media)
  if (!material.length) return d
  const instrucciones = [
    d.instrucciones,
    'Las imágenes de <material> son del cliente (las de su carpeta: logo, carta, fotos de su local, su web o su Instagram). Usá su logo y sus colores para la paleta y sus fotos reales en la portada y la galería.',
  ]
    .filter(Boolean)
    .join('\n')
  await ctx.db.from('demos_armadas').update({ material, instrucciones }).eq('id', d.id)
  return { ...d, material, instrucciones }
}

/** Arma la demo de la fila `id` (ya creada en estado "armando") y su ficha. */
export async function armarDemo(ctx: Contexto, id: string, o: OpcionesDemo = {}): Promise<void> {
  const { data: fila } = await ctx.db.from('demos_armadas').select('*, prospectos(*)').eq('id', id).maybeSingle()
  if (!fila) return
  const fallar = (e: unknown) =>
    ctx.db
      .from('demos_armadas')
      .update({ estado: 'error', error: textoError(e) })
      .eq('id', id)
  try {
    const d = await sumarMediaCliente(ctx, await sumarDrive(ctx, fila, o))
    const p = d.prospectos as Fila
    const cliente = nombreCliente(p)
    const anterior = (d.contenido ?? null) as {
      plantilla?: unknown
      pagina?: unknown
      escenas?: unknown
      secciones?: { path?: string | null; recorrido?: unknown }[]
    } | null
    const plantilla: Plantilla = esPlantilla(o.plantilla)
      ? o.plantilla
      : esPlantilla(anterior?.plantilla)
        ? anterior.plantilla
        : detectarPlantilla(p, String(d.solucion ?? ''))
    const [carpeta, grabaciones] = await Promise.all([ctx.hub.clientes({ texto: cliente, tipo: 'todos' }), ctx.hub.buscarGrabaciones({ cliente, limite: 5 })])
    const material = ((d.material ?? []) as Material[]).slice(0, MAX_MATERIAL)
    const texto = `<solucion_a_mostrar>${d.solucion}${d.servicio ? ` (servicio: ${d.servicio})` : ''}</solucion_a_mostrar>
<cliente>${cliente}${p.rubro ? ` · ${p.rubro}` : ''}${p.industria ? ` · ${p.industria}` : ''}</cliente>
<carpeta>\n${carpeta}\n</carpeta>
<intervenciones_y_reuniones>\n${grabaciones}\n</intervenciones_y_reuniones>${
      d.contenido ? `\n<demo_actual>\n${JSON.stringify(d.contenido).slice(0, 12000)}\n</demo_actual>` : ''
    }${d.instrucciones ? `\n<pedido>${d.instrucciones}</pedido>` : ''}`
    // Las imágenes van como bloques para que Claude las vea (las toma de la URL pública del bucket)
    const pedido: Anthropic.Beta.BetaContentBlockParam[] = [{ type: 'text', text: texto }]
    if (material.length) {
      pedido.push({ type: 'text', text: `<material> ${material.length} imágenes del cliente, numeradas desde 0:` })
      material.forEach((m, i) => {
        pedido.push({
          type: 'text',
          text: `Imagen ${i}${m.nombre ? ` (${m.nombre})` : ''}${m.video ? ' · es el primer cuadro de un VIDEO' : ''}${m.de === 'cliente' ? ' · la subió el cliente' : ''}:`,
        })
        pedido.push({ type: 'image', source: { type: 'url', url: urlDemos(m.path) } })
      })
      pedido.push({ type: 'text', text: '</material>' })
    }
    const r = await pensarJSON<Salida>(ctx, {
      esquema: ESQUEMA_DEMO,
      timeoutMs: 140_000,
      maxTokens: 10000,
      sistema: `${SISTEMA}\n\n${REGLAS_PLANTILLA[plantilla]}`,
      pedido: material.length ? pedido : texto,
    }).then(normalizarDemo)
    // Índices fuera de rango (por las dudas) se descartan
    const valido = (i: unknown) => typeof i === 'number' && i >= 0 && i < material.length
    r.portada = valido(r.portada) ? r.portada : null
    r.galeria = (Array.isArray(r.galeria) ? r.galeria : []).filter((g: { indice: number }) => valido(g.indice))
    // Se guarda también la ruta de cada foto: si después se saca o se suma material, la página sigue mostrando la correcta
    r.portada_path = r.portada != null ? material[r.portada].path : null
    r.galeria = r.galeria.map((g) => ({ ...g, path: material[g.indice].path }))
    r.secciones = (Array.isArray(r.secciones) ? r.secciones : []).map((x) => ({ ...x, path: valido(x.indice) ? material[x.indice!].path : null }))
    // Una sección con recorrido ("Del dibujo a la obra", lo carga un socio) lo conserva: va a la sección con la misma
    // imagen o, si no hay, a la del mismo lugar
    const conRecorrido = (anterior?.secciones ?? []).map((x, i) => ({ ...x, i })).filter((x) => x.recorrido && typeof x.recorrido === 'object')
    for (const x of conRecorrido) {
      const destino = r.secciones.find((y) => x.path && y.path === x.path) ?? r.secciones[x.i]
      if (destino && !(destino as { recorrido?: unknown }).recorrido) (destino as { recorrido?: unknown }).recorrido = x.recorrido
    }
    const ruta = (i: unknown) => (valido(i) ? material[i as number].path : null)
    if (r.unidades?.items) r.unidades.items = r.unidades.items.map((u) => ({ ...u, path: ruta(u.indice), plano_path: ruta(u.plano) }))
    if (r.obras?.items) r.obras.items = r.obras.items.map((x) => ({ ...x, path: ruta(x.indice) }))
    r.plantilla = plantilla
    const titulo = String(r.titulo || `${cliente} · demo`).slice(0, 120)
    const datosFicha = {
      nombre: titulo,
      descripcion:
        `${r.hero?.subtitulo ?? ''} Armada con Claude desde la solución: ${d.solucion}.${material.length ? ` Con ${material.length} imágenes del cliente.` : ' Datos de ejemplo.'}`
          .trim()
          .slice(0, 500),
    }
    // Al rehacerla se actualiza su ficha; la primera vez se crea
    if (d.ficha_id) await ctx.db.from('fichas').update(datosFicha).eq('id', d.ficha_id)
    const { data: ficha } = d.ficha_id
      ? { data: { id: d.ficha_id as string } }
      : await ctx.db
          .from('fichas')
          .insert({
            seccion: 'demo',
            ...datosFicha,
            cliente: (p.empresa as string) || (p.nombre as string),
            categoria: 'Demo armada',
            url: `/d/${d.token_publico}`,
            modo_apertura: 'iframe',
            estado: 'en_desarrollo',
            etiquetas: ['demo', 'claude'],
          })
          .select('id')
          .maybeSingle()
    const up = await ctx.db
      .from('demos_armadas')
      // Una demo que abre una página propia del sitio (`pagina`, /material/…) la sigue abriendo al rehacerla,
      // y una con portada de escenas (`escenas`, la carga un socio) la conserva
      .update({
        estado: 'lista',
        contenido: {
          ...r,
          ...(typeof anterior?.pagina === 'string' ? { pagina: anterior.pagina } : {}),
          ...(anterior?.escenas && typeof anterior.escenas === 'object' ? { escenas: anterior.escenas } : {}),
        },
        titulo,
        ficha_id: ficha?.id ?? null,
        error: null,
      })
      .eq('id', id)
    if (up.error) throw new Error(up.error.message)
  } catch (e) {
    console.error('armarDemo', e)
    await fallar(e)
  }
}
