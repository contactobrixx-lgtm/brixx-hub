// Carta 3D para bares y restaurantes (tabla "cartas", bucket público "cartas", página /c/:token).
//
// 1. Claude escribe la carta: categorías, platos con descripción y precio sugerido y, para cada uno, la indicación
//    de su foto (en inglés, como la entienden mejor los modelos de imágenes).
// 2. Foto de estudio de cada plato con IA: Hailuo (MiniMax image-01, misma clave que los videos) o Runway (gen4_image,
//    que además puede partir de una foto real del bar como referencia). El hub también acepta fotos propias.
// 3. Video girando alrededor del plato: los mismos proveedores de video 3D de las demos (video3d.ts).
// 4. Modelo 3D (.glb) para girarlo con el dedo y verlo en la mesa con realidad aumentada: Meshy (MESHY_API_KEY) o
//    Tripo (TRIPO_API_KEY), a partir de la foto.
// Tienda 3D (tipo "tienda", 0052): lo mismo para e-commerce: productos en vez de platos, foto de producto, "Ver en tu
// casa" y la medida real de cada producto (medida, en cm) para la realidad aumentada.
// Diseño "urbana" (0054, cartas.diseno): ropa urbana y de moda, con perchero y looks (cartas.looks, guardarLooks).
// Los proveedores devuelven links que vencen: todo lo listo se copia al bucket. Nada de esto le escribe a nadie.

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { bloquesMedia, mediaDelCliente } from './media.ts'
import type Anthropic from 'npm:@anthropic-ai/sdk@1.8.0'
import { nombreCliente, pensarJSON, type Contexto, type Fila } from './comun.ts'
import { consultarVideo, runwayConfigurado, SinCreditoRunway } from './runway.ts'
import { minimaxConfigurado, SinCreditoMinimax } from './minimax.ts'
import { consultarEn, NOMBRE, pedirVideos, PROVEEDORES, proveedores as proveedoresVideo, type Proveedor } from './video3d.ts'
import { textoError } from '../asistente/errores.ts'
import { metaConfigurado, publicacionesInstagram, usuarioInstagram } from '../asistente/meta.ts'
import { productosDeWeb, type ProductoWeb } from './productosWeb.ts'
import { identidadInstagram, recorteDisponible } from './tiendaIdentidad.ts'

// ---------------------------------------------------------------------------------------------------------------
// Tipos y utilidades
// ---------------------------------------------------------------------------------------------------------------

export interface Pieza {
  estado: 'generando' | 'listo' | 'error'
  path?: string | null
  path_ios?: string | null
  proveedor?: string | null
  tarea?: string | null
  progreso?: number | null
  error?: string | null
  real?: boolean
  creado?: string
}

export interface Plato {
  id: string
  categoria: string
  nombre: string
  descripcion: string
  precio: number | null
  /** Tiendas: el lado más largo del producto en cm (para verlo a tamaño real) */
  medida?: number | null
  indicacion: string
  foto?: Pieza | null
  video?: Pieza | null
  modelo?: Pieza | null
  /** De dónde salió (0099): "web" = un producto real de la web de la marca; "muestra" = un producto en 3D que armó
   * brixx en la plantilla y se conserva como muestra; sin origen = lo escribió Claude o un socio */
  origen?: 'web' | 'muestra' | null
  /** El link al producto en la web de la marca */
  url?: string | null
  /** Foto sin fondo (0101): pendiente | procesando | listo | error, desde cuándo se procesa, por qué falló y la foto de antes */
  recorte?: 'pendiente' | 'procesando' | 'listo' | 'error' | null
  recorte_desde?: string | null
  recorte_error?: string | null
  foto_original?: string | null
}

/** Tope de platos o productos por carta (con la web de la marca entran todos sus productos, hasta este tope) */
export const MAX_PLATOS = 60

/** URL pública de un archivo de la carta: del bucket o, si la ruta empieza con "/", del sitio (material cargado a mano) */
export const urlCartas = (path: string) =>
  path.startsWith('/')
    ? `${Deno.env.get('HUB_URL') ?? 'https://brixx-hub.vercel.app'}${path}`
    : `${Deno.env.get('SUPABASE_URL')}/storage/v1/object/public/cartas/${path}`

const T = { type: 'string' } as const
const objeto = (properties: Record<string, unknown>) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false })
const lista = (items: unknown) => ({ type: 'array', items })

export type TipoCarta = 'bar' | 'tienda'

const ESQUEMA_CARTA = objeto({
  titulo: T,
  subtitulo: T,
  moneda: { type: 'string', enum: ['ARS', 'USD', 'EUR'] },
  paleta: objeto({ fondo: T, superficie: T, acento: T, texto: T }),
  platos: lista(
    objeto({
      n: { type: 'integer', description: 'Número del producto en <productos_de_su_web>, o 0 si no viene de su web' },
      categoria: T,
      nombre: T,
      descripcion: T,
      precio: { type: 'number' },
      medida: { type: 'number' },
      indicacion: T,
    }),
  ),
})

interface CartaClaude {
  titulo: string
  subtitulo: string
  moneda: 'ARS' | 'USD' | 'EUR'
  paleta: { fondo: string; superficie: string; acento: string; texto: string }
  platos: { n: number; categoria: string; nombre: string; descripcion: string; precio: number; medida: number; indicacion: string }[]
}

const SISTEMA_CARTA = `Armás cartas digitales para bares y restaurantes de Argentina: una carta que se ve en el celular (por QR en la mesa o desde Instagram) con cada plato en foto de estudio, video girando y 3D.

Escribís:
- titulo: el nombre del lugar tal cual (o uno creíble si es una demo sin nombre).
- subtitulo: una línea corta con la propuesta del lugar ("Hamburguesas de autor y cerveza artesanal").
- moneda: ARS salvo que el pedido diga otra.
- paleta: 4 colores hex que vayan con el lugar, siempre oscura y elegante (fondo muy oscuro, superficie un poco más clara, un acento que destaque para precios y botones, texto claro).
- platos: los que pasó el socio, con sus precios si los dio (respetalos tal cual). Si no pasó platos o pasó pocos, completá con platos típicos y creíbles del rubro hasta 8–12 en 3–4 categorías. Nunca más de ${MAX_PLATOS}.
  - categoria corta ("Burgers", "Para compartir", "Postres", "Tragos").
  - descripcion: 1 línea apetitosa y concreta (ingredientes reales, sin exagerar ni repetir el nombre), en español rioplatense.
  - precio: número sin separadores. Si no lo dieron, sugerí uno realista para ese tipo de lugar en Tucumán, Argentina, en la moneda elegida.
  - medida: 0 (no se usa en las cartas de bares).
  - indicacion: la foto del plato EN INGLÉS para un modelo de imágenes: professional food photography of <plato con sus ingredientes visibles>, served on <vajilla acorde al lugar>, centered, whole dish visible with some space around it, three-quarter view from 45 degrees, soft studio lighting, dark seamless background, shallow depth of field, appetizing, photorealistic, no text, no hands, no people. Para tragos o bebidas, el vaso entero con hielo o espuma según corresponda.`

const SISTEMA_TIENDA = `Armás tiendas 3D para e-commerce de Argentina: un catálogo que se ve en el celular (desde la web, Instagram o un QR al lado del producto en el local) con cada producto en foto de estudio, video girando y 3D para verlo en tu casa a tamaño real.

Escribís:
- titulo: el nombre de la tienda tal cual (o, si es una demo sin nombre, una marca inventada corta y elegante, como una marca premium de deporte o de diseño, que no se parezca a ninguna marca real).
- Nunca uses marcas reales (Nike, Adidas, Puma, etc.) en nombres, descripciones ni fotos, salvo que el socio pase productos reales de la tienda del cliente: en una demo, todo es inventado.
- subtitulo: el titular de la portada, como una campaña de marca premium: 3 a 7 palabras, sobrio, sin signos de exclamación ("Hecho para la distancia larga", "Equipo para correr lejos").
- moneda: ARS salvo que el pedido diga otra.
- paleta: 4 colores hex: fondo #f5f4f0, superficie #e8e6e0, un acento de la marca (se usa solo en un detalle chico) y texto #141414.
- platos (son los productos): los que pasó el socio, con sus precios si los dio (respetalos tal cual). Si no pasó productos o pasó pocos, completá con productos típicos y creíbles del rubro hasta 6–10 en 2–4 categorías. Nunca más de ${MAX_PLATOS}.
  - categoria corta ("Running", "Urbanas", "Living", "Iluminación").
  - descripcion: 1 o 2 líneas concretas que ayuden a comprar (material, uso, detalle técnico que lo distingue), con el tono sobrio de una marca premium, en español rioplatense, sin exagerar ni repetir el nombre.
  - precio: número sin separadores. Si no lo dieron, sugerí uno realista en Argentina, en la moneda elegida.
  - medida: el lado más largo del producto real en centímetros (una zapatilla 28, una taza 12, una lámpara de mesa 45, una silla 85). Si el socio la dio, respetala.
  - indicacion: la foto del producto EN INGLÉS para un modelo de imágenes: professional e-commerce product photography of <producto con color, material y detalles>, the whole product visible and centered with space around it, three-quarter view, soft diffused studio lighting, seamless warm light grey background, minimal premium look, sharp focus, photorealistic, no text, no brand logos, no hands, no people. Para ropa, la prenda sola estirada o en un maniquí invisible (ghost mannequin).`

const SISTEMA: Record<TipoCarta, string> = { bar: SISTEMA_CARTA, tienda: SISTEMA_TIENDA }

export type Diseno = 'running' | 'urbana'
export const disenoDe = (x: unknown): Diseno => (x === 'urbana' ? 'urbana' : 'running')

/** Diseño "urbana": ropa urbana y de moda. Las prendas cuelgan de un perchero dibujado en la página, así que la foto va
 * de frente, sola y sobre blanco puro (la página la funde con su fondo). */
const REGLAS_URBANA = `

Esta tienda es de ROPA URBANA Y DE MODA (streetwear), con un diseño interactivo: las prendas cuelgan de un perchero.
- titulo: si es una demo sin nombre, una marca urbana inventada, corta, con actitud (una o dos palabras, que no se parezca a ninguna real).
- subtitulo: el titular de la colección, 2 a 5 palabras con actitud urbana ("Hecho en la calle", "Nueva temporada").
- paleta: fondo #f4f3ef, superficie #e9e7e1, un acento de la marca (verde, rojo o azul intenso) y texto #121212.
- productos: prendas y accesorios urbanos (buzos con capucha, remeras oversize, pantalones cargo o baggy, camperas, gorras), 6–10 en 3–4 categorías ("Buzos", "Remeras", "Pantalones", "Camperas", "Accesorios"), con el color en el nombre ("Buzo Forest verde").
- medida: el largo de la prenda en cm (un buzo 70, una remera 72, un pantalón 105, una gorra 30).
- indicacion: professional e-commerce photography of <prenda con color, tela y detalles>, ghost mannequin, front view, the whole garment visible and centered with space around it, soft even studio lighting, pure white background (#ffffff), photorealistic, no text, no brand logos, no hanger, no hands, no people.`

const sistemaTienda = (tipo: TipoCarta, diseno: Diseno) => (tipo === 'tienda' && diseno === 'urbana' ? SISTEMA_TIENDA + REGLAS_URBANA : SISTEMA[tipo])

/** La indicación de la foto de un plato o producto nuevo que no la trae */
function indicacionSimple(tipo: TipoCarta, nombre: string, descripcion: string, diseno: Diseno = 'running') {
  const que = `${sinTildes(nombre)}${descripcion ? ` (${sinTildes(descripcion)})` : ''}`
  if (tipo === 'tienda' && diseno === 'urbana')
    return `Professional e-commerce photography of ${que}, ghost mannequin, front view, the whole garment visible and centered with space around it, soft even studio lighting, pure white background (#ffffff), photorealistic, no text, no brand logos, no hanger, no hands, no people.`
  return tipo === 'tienda'
    ? `Professional e-commerce product photography of ${que}, the whole product visible and centered with space around it, three-quarter view, soft diffused studio lighting, seamless warm light grey background, minimal premium look, sharp focus, photorealistic, no text, no brand logos, no hands, no people.`
    : `Professional food photography of ${que}, centered, whole dish visible with some space around it, three-quarter view from 45 degrees, soft studio lighting, dark seamless background, shallow depth of field, appetizing, photorealistic, no text, no hands, no people.`
}

/** Medida en cm: entre 1 y 400, si no null */
const medidaValida = (x: unknown) => {
  const n = Number(x)
  return Number.isFinite(n) && n >= 1 && n <= 400 ? Math.round(n * 10) / 10 : null
}

const sinTildes = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '')
const nuevoId = () => crypto.randomUUID().slice(0, 8)
const hex = (s: unknown, otro: string) => (typeof s === 'string' && /^#[0-9a-f]{6}$/i.test(s.trim()) ? s.trim() : otro)

// ---------------------------------------------------------------------------------------------------------------
// Imágenes: Hailuo (MiniMax image-01) o Runway (gen4_image)
// ---------------------------------------------------------------------------------------------------------------

type ProveedorImagen = 'minimax' | 'runway'
const NOMBRE_IMAGEN: Record<ProveedorImagen, string> = { minimax: 'Hailuo', runway: 'Runway' }

export function proveedoresImagen(): Record<ProveedorImagen, boolean> {
  return { minimax: minimaxConfigurado(), runway: runwayConfigurado() }
}

type PedidoImagen = { listo: string } | { tarea: string }

/** Formato de la imagen: cuadrada (productos), ancha (campaña en la compu) o alta (campaña en el celular) */
type Formato = 'cuadrada' | 'ancha' | 'alta'
const RATIO_MINIMAX: Record<Formato, string> = { cuadrada: '1:1', ancha: '16:9', alta: '9:16' }
const RATIO_RUNWAY: Record<Formato, string> = { cuadrada: '1024:1024', ancha: '1920:1080', alta: '1080:1920' }

async function imagenMinimax(prompt: string, formato: Formato = 'cuadrada'): Promise<PedidoImagen> {
  const r = await fetch('https://api.minimax.io/v1/image_generation', {
    method: 'POST',
    headers: { Authorization: `Bearer ${Deno.env.get('MINIMAX_API_KEY')?.trim()}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      model: Deno.env.get('MINIMAX_MODELO_IMAGEN')?.trim() || 'image-01',
      prompt: prompt.slice(0, 1400),
      aspect_ratio: RATIO_MINIMAX[formato],
      response_format: 'url',
      n: 1,
      prompt_optimizer: true,
    }),
    signal: AbortSignal.timeout(60_000),
  })
  const j = (await r.json().catch(() => ({}))) as { data?: { image_urls?: string[] }; base_resp?: { status_code?: number; status_msg?: string } }
  const codigo = Number(j.base_resp?.status_code ?? 0)
  const msg = String(j.base_resp?.status_msg || 'sin detalle')
  if (r.status === 402 || codigo === 1008) throw new SinCreditoMinimax(`Hailuo (MiniMax) no tiene saldo: ${msg}`)
  if (codigo === 1004 || r.status === 401) throw new Error(`MiniMax rechazó la clave (MINIMAX_API_KEY): ${msg}`)
  const url = j.data?.image_urls?.[0]
  if (!r.ok || codigo !== 0 || !url) throw new Error(`Hailuo no hizo la foto (${r.status}, ${codigo}): ${msg}`)
  return { listo: url }
}

/** `prefijo` va antes de la indicación cuando hay referencia (nombra la imagen con @plato) */
async function imagenRunway(prompt: string, referencia: string | null, formato: Formato = 'cuadrada', prefijo?: string): Promise<PedidoImagen> {
  const cuerpo: Record<string, unknown> = {
    model: Deno.env.get('RUNWAY_MODELO_IMAGEN')?.trim() || 'gen4_image',
    promptText: (referencia ? `${prefijo ?? 'Studio product photo of the dish in @plato, same food and plating.'} ${prompt}` : prompt).slice(0, 900),
    ratio: RATIO_RUNWAY[formato],
  }
  if (referencia) cuerpo.referenceImages = [{ uri: referencia, tag: 'plato' }]
  const r = await fetch('https://api.dev.runwayml.com/v1/text_to_image', {
    method: 'POST',
    headers: { Authorization: `Bearer ${Deno.env.get('RUNWAY_API_KEY')}`, 'X-Runway-Version': '2024-11-06', 'content-type': 'application/json' },
    body: JSON.stringify(cuerpo),
    signal: AbortSignal.timeout(20_000),
  })
  const j = await r.json().catch(() => ({}))
  const detalle = String(j.error ?? j.message ?? 'sin detalle')
  if (!r.ok && (r.status === 402 || /credit|balance|insufficient/i.test(detalle)))
    throw new SinCreditoRunway(`Runway no tiene crédito (${r.status}): ${detalle}`)
  if (!r.ok || !j.id) throw new Error(`Runway no tomó el pedido de la foto (${r.status}): ${detalle}`)
  return { tarea: String(j.id) }
}

/** Pide la foto: con una foto real de referencia, Runway; si no, Hailuo y, si no tiene saldo o clave, Runway. */
async function pedirImagen(
  prompt: string,
  referencia: string | null,
  formato: Formato = 'cuadrada',
  prefijo?: string,
): Promise<{ proveedor: ProveedorImagen; pedido: PedidoImagen }> {
  const hay = proveedoresImagen()
  const orden: ProveedorImagen[] = referencia ? ['runway', 'minimax'] : ['minimax', 'runway']
  const usables = orden.filter((p) => hay[p])
  if (!usables.length) throw new Error('Falta cargar la clave de Hailuo (MINIMAX_API_KEY) o de Runway (RUNWAY_API_KEY) en Supabase para hacer las fotos.')
  const errores: string[] = []
  for (const p of usables) {
    try {
      return { proveedor: p, pedido: p === 'runway' ? await imagenRunway(prompt, referencia, formato, prefijo) : await imagenMinimax(prompt, formato) }
    } catch (e) {
      errores.push(textoError(e))
    }
  }
  throw new Error(errores.join(' · '))
}

// ---------------------------------------------------------------------------------------------------------------
// Modelo 3D: Meshy o Tripo
// ---------------------------------------------------------------------------------------------------------------

type Proveedor3D = 'meshy' | 'tripo'
const NOMBRE_3D: Record<Proveedor3D, string> = { meshy: 'Meshy', tripo: 'Tripo' }

export function proveedores3D(): Record<Proveedor3D, boolean> {
  return { meshy: Boolean(Deno.env.get('MESHY_API_KEY')?.trim()), tripo: Boolean(Deno.env.get('TRIPO_API_KEY')?.trim()) }
}

type Estado3D = { estado: 'generando'; progreso: number | null } | { estado: 'listo'; glb: string; usdz: string | null } | { estado: 'error'; error: string }

async function pedirMeshy(imagen: string, hd = false): Promise<string> {
  const r = await fetch('https://api.meshy.ai/openapi/v1/image-to-3d', {
    method: 'POST',
    headers: { Authorization: `Bearer ${Deno.env.get('MESHY_API_KEY')?.trim()}`, 'content-type': 'application/json' },
    // Sin remesh, Meshy devuelve modelos de ~90 MB; rehecho a 50.000 triángulos y con PBR seguía en 62 MB (el bucket acepta
    // 50 MB y en el celular tarda en abrir). Lo que pesa son las texturas: sin PBR va solo la de color (las de metal,
    // rugosidad y relieve no se notan en ropa ni en comida) y con 30.000 triángulos alcanza para verlo de cerca.
    // Las prendas de las tiendas van en alta definición: la textura de color en 4K (`hd_texture`), con el modelo más
    // nuevo de Meshy (el que usa por defecto) y más triángulos para los pliegues de la tela.
    body: JSON.stringify({
      image_url: imagen,
      enable_pbr: false,
      should_remesh: true,
      topology: 'triangle',
      target_polycount: hd ? 50_000 : 30_000,
      should_texture: true,
      ...(hd ? { hd_texture: true } : {}),
    }),
    signal: AbortSignal.timeout(20_000),
  })
  const j = await r.json().catch(() => ({}))
  const detalle = String(j.message ?? j.error ?? 'sin detalle')
  // si esta cuenta o este modelo no acepta la textura en alta, se pide como siempre
  if (hd && r.status === 400) return pedirMeshy(imagen, false)
  if (r.status === 402 || /credit|balance|insufficient/i.test(r.ok ? '' : detalle)) throw new Error(`Meshy no tiene crédito (${r.status}): ${detalle}`)
  if (r.status === 401) throw new Error('Meshy rechazó la clave (MESHY_API_KEY).')
  if (!r.ok || !j.result) throw new Error(`Meshy no tomó el pedido (${r.status}): ${detalle}`)
  return String(j.result)
}

async function consultarMeshy(tarea: string): Promise<Estado3D> {
  const r = await fetch(`https://api.meshy.ai/openapi/v1/image-to-3d/${encodeURIComponent(tarea)}`, {
    headers: { Authorization: `Bearer ${Deno.env.get('MESHY_API_KEY')?.trim()}` },
    signal: AbortSignal.timeout(15_000),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) return { estado: 'error', error: `Meshy respondió ${r.status}: ${j.message ?? 'sin detalle'}` }
  if (j.status === 'SUCCEEDED' && j.model_urls?.glb)
    return { estado: 'listo', glb: String(j.model_urls.glb), usdz: j.model_urls.usdz ? String(j.model_urls.usdz) : null }
  if (j.status === 'FAILED' || j.status === 'CANCELED' || j.status === 'EXPIRED')
    return { estado: 'error', error: `Meshy no pudo hacer el modelo: ${j.task_error?.message || j.status}` }
  return { estado: 'generando', progreso: typeof j.progress === 'number' ? j.progress : null }
}

async function pedirTripo(imagen: string): Promise<string> {
  const r = await fetch('https://api.tripo3d.ai/v2/openapi/task', {
    method: 'POST',
    headers: { Authorization: `Bearer ${Deno.env.get('TRIPO_API_KEY')?.trim()}`, 'content-type': 'application/json' },
    body: JSON.stringify({ type: 'image_to_model', file: { type: 'jpg', url: imagen }, texture: true, pbr: true }),
    signal: AbortSignal.timeout(20_000),
  })
  const j = await r.json().catch(() => ({}))
  const detalle = String(j.message ?? j.suggestion ?? 'sin detalle')
  if (r.status === 403 || /credit|balance|insufficient/i.test(r.ok ? '' : detalle)) throw new Error(`Tripo no tiene crédito (${r.status}): ${detalle}`)
  if (r.status === 401) throw new Error('Tripo rechazó la clave (TRIPO_API_KEY).')
  if (!r.ok || j.code !== 0 || !j.data?.task_id) throw new Error(`Tripo no tomó el pedido (${r.status}): ${detalle}`)
  return String(j.data.task_id)
}

async function consultarTripo(tarea: string): Promise<Estado3D> {
  const r = await fetch(`https://api.tripo3d.ai/v2/openapi/task/${encodeURIComponent(tarea)}`, {
    headers: { Authorization: `Bearer ${Deno.env.get('TRIPO_API_KEY')?.trim()}` },
    signal: AbortSignal.timeout(15_000),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok || j.code !== 0) return { estado: 'error', error: `Tripo respondió ${r.status}: ${j.message ?? 'sin detalle'}` }
  const d = j.data ?? {}
  const glb = d.output?.pbr_model ?? d.output?.model ?? d.result?.pbr_model?.url ?? d.result?.model?.url
  if (d.status === 'success' && glb) return { estado: 'listo', glb: String(glb), usdz: null }
  if (['failed', 'cancelled', 'banned', 'expired', 'unknown'].includes(d.status))
    return { estado: 'error', error: `Tripo no pudo hacer el modelo (${d.status}).` }
  return { estado: 'generando', progreso: typeof d.progress === 'number' ? d.progress : null }
}

async function pedirModelo(imagen: string, hd = false): Promise<{ proveedor: Proveedor3D; tarea: string }> {
  const hay = proveedores3D()
  const usables = (['meshy', 'tripo'] as Proveedor3D[]).filter((p) => hay[p])
  if (!usables.length) throw new Error('Para el modelo 3D falta cargar la clave de Meshy (MESHY_API_KEY) o de Tripo (TRIPO_API_KEY) en Supabase.')
  const errores: string[] = []
  for (const p of usables) {
    try {
      return { proveedor: p, tarea: p === 'meshy' ? await pedirMeshy(imagen, hd) : await pedirTripo(imagen) }
    } catch (e) {
      errores.push(textoError(e))
    }
  }
  throw new Error(errores.join(' · '))
}

const consultar3D = (p: Proveedor3D, tarea: string) => (p === 'tripo' ? consultarTripo(tarea) : consultarMeshy(tarea))

// ---------------------------------------------------------------------------------------------------------------
// Guardar en el bucket
// ---------------------------------------------------------------------------------------------------------------

/** Tope por archivo del bucket `cartas` (0050) */
const TOPE_ARCHIVO = 50 * 1024 * 1024
const mb = (n: number) => `${Math.round(n / 1024 / 1024)} MB`

/** El archivo listo pesa más de lo que acepta el bucket: no tiene sentido reintentar */
class ArchivoPesado extends Error {}

async function copiar(db: SupabaseClient, url: string, path: string, tipo: string): Promise<string> {
  const r = await fetch(url, { signal: AbortSignal.timeout(90_000) })
  if (!r.ok) throw new Error(`No se pudo bajar el archivo (${r.status}).`)
  const largo = Number(r.headers.get('content-length') ?? 0)
  if (largo > TOPE_ARCHIVO) {
    await r.body?.cancel()
    throw new ArchivoPesado(`pesa ${mb(largo)} y el máximo es ${mb(TOPE_ARCHIVO)}`)
  }
  const archivo = await r.blob()
  if (archivo.size > TOPE_ARCHIVO) throw new ArchivoPesado(`pesa ${mb(archivo.size)} y el máximo es ${mb(TOPE_ARCHIVO)}`)
  const sube = await db.storage.from('cartas').upload(path, archivo, { contentType: tipo, upsert: true })
  if (sube.error) {
    if (/maximum allowed size|too large|413/i.test(sube.error.message)) throw new ArchivoPesado(`pesa ${mb(archivo.size)} y no entra en el bucket`)
    throw new Error(sube.error.message)
  }
  return path
}

const TIPOS_IMAGEN: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }

/** Copia una imagen de la web o de Instagram al bucket (jpeg, png o webp de hasta 9 MB); null si no se pudo */
async function copiarImagen(db: SupabaseClient, url: string, base: string): Promise<string | null> {
  try {
    const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; brixx-hub/1.0)' }, signal: AbortSignal.timeout(15_000) })
    const tipo = (r.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase()
    if (!r.ok || !TIPOS_IMAGEN[tipo]) return null
    const datos = await r.blob()
    if (datos.size < 2000 || datos.size > 9_000_000) return null
    const path = `${base}.${TIPOS_IMAGEN[tipo]}`
    const { error } = await db.storage.from('cartas').upload(path, datos, { contentType: tipo, upsert: true })
    return error ? null : path
  } catch {
    return null
  }
}

async function enTandas<T, R>(items: T[], cuantos: number, f: (x: T, i: number) => Promise<R>): Promise<R[]> {
  const salida: R[] = new Array(items.length)
  let i = 0
  await Promise.all(
    Array.from({ length: Math.min(cuantos, items.length) }, async () => {
      while (i < items.length) {
        const k = i++
        salida[k] = await f(items[k], k)
      }
    }),
  )
  return salida
}

const comparableNombre = (s: string) =>
  sinTildes(s)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

/** La indicación del video: la cámara gira alrededor del plato */
const INDICACION_VIDEO: Record<TipoCarta, string> = {
  bar:
    'The camera slowly orbits around the dish in a smooth half circle, turntable motion, the food stays perfectly still and centered, ' +
    'subtle steam or condensation, soft studio lighting, dark background, professional food commercial, no hands, no people, no text.',
  tienda:
    'The camera slowly orbits around the product in a smooth half circle, turntable motion, the product stays perfectly still and centered, ' +
    'soft studio lighting, clean background, professional product commercial, no hands, no people, no text.',
}
const tipoDe = (x: unknown): TipoCarta => (x === 'tienda' ? 'tienda' : 'bar')

// ---------------------------------------------------------------------------------------------------------------
// Armar la carta con Claude
// ---------------------------------------------------------------------------------------------------------------

/** Escribe la carta y, si se pidió, larga las fotos de todos los platos. Corre en segundo plano. */
export async function armarCarta(ctx: Contexto, id: string, o: { fotos: boolean }) {
  const db = ctx.db
  try {
    const { data: c } = await db.from('cartas').select('*').eq('id', id).single()
    if (!c) return
    let cliente = ''
    if (c.prospecto_id) {
      const { data: p } = await db
        .from('prospectos')
        .select('nombre, empresa, rubro, industria, instagram, web, notas, sintesis')
        .eq('id', c.prospecto_id)
        .maybeSingle()
      if (p) {
        const s = (p.sintesis ?? {}) as Fila
        cliente = `<carpeta_del_cliente>\nNombre: ${nombreCliente(p)}\nRubro: ${p.rubro ?? ''} ${p.industria ?? ''}\nInstagram: ${p.instagram ?? ''}\nWeb: ${p.web ?? ''}\nSituación: ${String(s.situacion ?? '').slice(0, 1200)}\nNotas: ${String(p.notas ?? '').slice(0, 1200)}\n</carpeta_del_cliente>`
      }
    }
    const tipo = tipoDe(c.tipo)
    // Plantilla general por rubro o personalizada para una marca a partir de una plantilla
    let base = ''
    if (c.es_plantilla) {
      base = `<plantilla>Es una PLANTILLA general del rubro "${c.rubro ?? ''}": sirve para mostrársela a cualquier negocio de ese rubro. Marca inventada (que no se parezca a ninguna real) y ${tipo === 'tienda' ? 'productos' : 'platos'} típicos del rubro.</plantilla>`
    } else if (c.plantilla_id) {
      const { data: pl } = await db.from('cartas').select('titulo, subtitulo, rubro, platos').eq('id', c.plantilla_id).maybeSingle()
      if (pl) {
        const lista = ((pl.platos ?? []) as Fila[])
          .map((x) => `- ${x.categoria} · ${x.nombre}${x.precio ? ` — ${x.precio}` : ''}${x.descripcion ? `: ${x.descripcion}` : ''}`)
          .join('\n')
          .slice(0, 3000)
        base = `<plantilla_base>Personalizá esta plantilla del rubro "${pl.rubro ?? ''}" ("${pl.titulo ?? ''}", ${pl.subtitulo ?? ''}) para la marca de arriba: su nombre, sus colores y sus ${tipo === 'tienda' ? 'productos' : 'platos'} y precios reales si están en el pedido o en su media; lo que no sepas, tomalo de la plantilla. Mantené la estructura de categorías y el estilo.\n${lista}\n</plantilla_base>`
      }
    }
    // Los productos de muestra en 3D que armó brixx en la plantilla se conservan tal cual (con sus archivos)
    let muestras: Plato[] = []
    if (!c.es_plantilla && c.plantilla_id) {
      const { data: pl } = await db.from('cartas').select('platos').eq('id', c.plantilla_id).maybeSingle()
      muestras = ((pl?.platos ?? []) as Plato[])
        .filter((x) => x.modelo?.estado === 'listo' && x.modelo.path)
        .map((x) => ({ ...x, id: nuevoId(), categoria: tipo === 'tienda' ? 'Probalo en 3D' : 'En 3D', origen: 'muestra' as const, url: null }))
    }

    // Instagram de la marca (datos e identidad visual) y su web actual (datos y productos)
    const avisos: string[] = []
    let instagram = ''
    let fuentesIg: { usuario: string; seguidores: number } | null = null
    const imagenesIg: string[] = []
    const usuario = c.instagram ? usuarioInstagram(String(c.instagram)) : null
    if (usuario) {
      try {
        if (!metaConfigurado()) throw new Error('La lectura de Instagram no está disponible (falta la API de Meta).')
        const ig = await publicacionesInstagram(usuario, 9)
        fuentesIg = { usuario: ig.usuario, seguidores: ig.seguidores }
        instagram = `<instagram>@${ig.usuario} · ${ig.nombre ?? ''} · ${ig.seguidores.toLocaleString('es-AR')} seguidores\nBio: ${ig.bio ?? ''}\nÚltimas publicaciones:\n${ig.publicaciones
          .map((x) => `- ${x.caption.replace(/\s+/g, ' ').slice(0, 220)}`)
          .join('\n')}\n</instagram>`
        const copias = await Promise.all(
          [ig.perfil, ...ig.publicaciones.slice(0, 4).map((x) => x.imagen)]
            .filter((x): x is string => !!x)
            .map((u, i) => copiarImagen(db, u, `${id}/ig-${Date.now().toString(36)}-${i}`)),
        )
        imagenesIg.push(...copias.filter((x): x is string => !!x))
      } catch (e) {
        avisos.push(`Instagram: ${e instanceof Error ? e.message : String(e)}`)
      }
    } else if (c.instagram) avisos.push('No entiendo ese Instagram: pegá el link del perfil o el @usuario.')

    let deWeb: ProductoWeb[] = []
    let textoWeb = ''
    let plataforma: string | null = null
    if (c.web) {
      try {
        const r = await productosDeWeb(String(c.web), MAX_PLATOS - muestras.length)
        deWeb = r.productos
        textoWeb = r.texto
        plataforma = r.plataforma
        avisos.push(...r.avisos)
      } catch (e) {
        avisos.push(`Web: ${e instanceof Error ? e.message : String(e)}`)
      }
    }
    // La foto de cada producto de la web, al bucket (sus URLs pueden cambiar o bloquear)
    const sello = Date.now().toString(36)
    const fotosWeb = await enTandas(deWeb, 8, (x, i) => (x.imagen ? copiarImagen(db, x.imagen, `${id}/web-${sello}-${i + 1}`) : Promise.resolve(null)))

    const marca = [
      instagram,
      textoWeb ? `<su_web>\n${String(c.web)}\n${textoWeb.slice(0, 2500)}\n</su_web>` : '',
      deWeb.length
        ? `<productos_de_su_web> Son sus ${tipo === 'tienda' ? 'productos' : 'platos'} reales: devolvé UNO por cada n, con el mismo nombre (podés acortarlo si es muy largo) y el mismo precio; no inventes otros, no sumes los de la plantilla ni saques ninguno. Agrupalos en categorías cortas (las de su web si tienen sentido) y escribí la descripción con su información.\n${deWeb
            .map(
              (x, i) =>
                `n=${i + 1} · ${x.nombre}${x.precio ? ` — ${x.precio}${x.moneda ? ` ${x.moneda}` : ''}` : ' — sin precio'}${x.categoria ? ` · ${x.categoria}` : ''}${x.descripcion ? ` · ${x.descripcion.slice(0, 220)}` : ''}`,
            )
            .join('\n')}\n</productos_de_su_web>`
        : '',
    ]
      .filter(Boolean)
      .join('\n')
    const texto = `${tipo === 'tienda' ? 'Tienda' : 'Lugar'}: ${c.nombre}${c.rubro ? ` (rubro: ${c.rubro})` : ''}\n${cliente}\n${marca}\n${base}\n<pedido_del_socio>\n${c.pedido || (deWeb.length ? 'Usá sus productos reales y su identidad visual.' : tipo === 'tienda' ? 'Un catálogo de demo típico del rubro.' : 'Una carta de demo típica del rubro.')}\n</pedido_del_socio>${instagram || textoWeb ? `\nEs una marca REAL: usá su nombre, su tono y los colores de su Instagram y su web (mirá las imágenes: el logo y sus fotos) para la paleta, dentro de las reglas de la paleta.` : ''}`
    // La media de la carpeta (la carta física actual, el logo, fotos; si no hay, la que el hub busca en sus redes):
    // Claude la mira para usar los platos o productos, los precios y los colores reales
    let media: Anthropic.Beta.BetaContentBlockParam[] = []
    if (c.prospecto_id) {
      try {
        media = await bloquesMedia(ctx, await mediaDelCliente(ctx, c.prospecto_id), { max: 8 })
      } catch (e) {
        console.error('Media del cliente para la carta:', e)
      }
    }
    // Su logo, sus publicaciones y algunas fotos de sus productos, para la identidad visual
    const deLaMarca: Anthropic.Beta.BetaContentBlockParam[] = [...imagenesIg, ...fotosWeb.filter((x): x is string => !!x).slice(0, 3)]
      .slice(0, 8)
      .map((path) => ({ type: 'image' as const, source: { type: 'url' as const, url: urlCartas(path) } }))
    if (deLaMarca.length) media = [{ type: 'text', text: 'Imágenes de su Instagram y de su web:' }, ...deLaMarca, ...media]
    const r = await pensarJSON<CartaClaude>(ctx, {
      sistema: sistemaTienda(tipo, disenoDe(c.diseno)),
      pedido: media.length
        ? [
            { type: 'text', text: texto },
            {
              type: 'text',
              text: `<media_del_cliente> Archivos de su carpeta. Si alguno es la carta o lista de precios actual, usá esos ${tipo === 'tienda' ? 'productos' : 'platos'}, categorías y precios tal cual (salvo que el pedido del socio diga otra cosa); si hay logo o fotos, sacá la paleta de sus colores:`,
            },
            ...media,
            { type: 'text', text: '</media_del_cliente>' },
          ]
        : texto,
      esquema: ESQUEMA_CARTA,
      maxTokens: deWeb.length > 20 ? 16000 : 8000,
    })
    const escritos: Plato[] = r.platos.slice(0, MAX_PLATOS).map((p) => ({
      id: nuevoId(),
      categoria: p.categoria.trim().slice(0, 40) || 'Carta',
      nombre: p.nombre.trim().slice(0, 80),
      descripcion: p.descripcion.trim().slice(0, 240),
      precio: Number.isFinite(p.precio) && p.precio > 0 ? Math.round(p.precio) : null,
      medida: tipo === 'tienda' ? medidaValida(p.medida) : null,
      indicacion: p.indicacion.trim().slice(0, 1200),
      foto: null,
      video: null,
      modelo: null,
    }))
    // Con productos de su web, van TODOS (los datos de la web mandan; Claude solo agrupa y describe) y no se inventan
    // otros; sin web, los que escribió Claude. Primero las muestras en 3D de brixx.
    let platos: Plato[] = escritos
    if (deWeb.length) {
      const porN = new Map(r.platos.map((p, i) => [p.n, escritos[i]]))
      const porNombre = new Map(escritos.map((p) => [comparableNombre(p.nombre), p]))
      platos = deWeb.map((x, i) => {
        const e = porN.get(i + 1) ?? porNombre.get(comparableNombre(x.nombre))
        const nombre = (e?.nombre || x.nombre).slice(0, 80)
        const descripcion = (e?.descripcion || x.descripcion).slice(0, 240)
        return {
          id: nuevoId(),
          categoria: (e?.categoria || x.categoria || (tipo === 'tienda' ? 'Catálogo' : 'Carta')).slice(0, 40),
          nombre,
          descripcion,
          precio: x.precio ?? e?.precio ?? null,
          medida: tipo === 'tienda' ? (e?.medida ?? null) : null,
          indicacion: e?.indicacion || indicacionSimple(tipo, nombre, descripcion, disenoDe(c.diseno)),
          foto: fotosWeb[i] ? { estado: 'listo', path: fotosWeb[i], real: true, creado: new Date().toISOString() } : null,
          video: null,
          modelo: null,
          origen: 'web',
          url: x.url,
          // En las tiendas, la foto de su web pasa a fondo blanco (la página la recorta): queda en cola
          recorte: tipo === 'tienda' && fotosWeb[i] && recorteDisponible() ? 'pendiente' : null,
        }
      })
    }
    platos = [...muestras, ...platos].slice(0, MAX_PLATOS)
    const paleta = [hex(r.paleta.fondo, '#141110'), hex(r.paleta.superficie, '#1f1a17'), hex(r.paleta.acento, '#e8a33d'), hex(r.paleta.texto, '#f4ede4')]
    const titulo = r.titulo.trim().slice(0, 80) || String(c.nombre)
    const { data: p } = c.prospecto_id ? await db.from('prospectos').select('nombre, empresa').eq('id', c.prospecto_id).maybeSingle() : { data: null }
    // La ficha en Demos web (la primera vez, solo las personalizadas)
    // Las plantillas no van a Demos web: solo las personalizadas para una marca
    let fichaId = c.ficha_id as string | null
    if (!fichaId && !c.es_plantilla) {
      const { data: f } = await db
        .from('fichas')
        .insert({
          seccion: 'demo',
          nombre: `${tipo === 'tienda' ? 'Tienda 3D' : 'Carta 3D'} · ${titulo}`,
          cliente: p ? nombreCliente(p) : null,
          categoria: tipo === 'tienda' ? 'Tienda 3D' : 'Carta 3D',
          descripcion:
            `${r.subtitulo}. ${tipo === 'tienda' ? `Tienda 3D con ${platos.length} productos` : `Carta digital con ${platos.length} platos`} en foto, video y 3D.`.slice(
              0,
              500,
            ),
          url: `/c/${c.token_publico}`,
          modo_apertura: 'iframe',
          estado: 'en_desarrollo',
          etiquetas: tipo === 'tienda' ? ['tienda', '3d', 'e-commerce'] : ['carta', '3d', 'gastronomía'],
        })
        .select('id')
        .maybeSingle()
      fichaId = (f?.id as string) ?? null
    }
    const up = await db
      .from('cartas')
      .update({
        titulo,
        subtitulo: r.subtitulo.trim().slice(0, 160),
        moneda: c.moneda !== 'ARS' ? c.moneda : r.moneda,
        paleta,
        platos,
        estado: 'lista',
        error: null,
        ficha_id: fichaId,
        fuentes:
          c.instagram || c.web
            ? { instagram: fuentesIg, web: c.web ? { plataforma, productos: deWeb.length } : null, avisos, fecha: new Date().toISOString() }
            : null,
      })
      .eq('id', id)
    if (up.error) throw new Error(up.error.message)
    // Tienda con su Instagram: el logo para la barra y una foto del local para el fondo del perchero
    if (tipo === 'tienda' && c.instagram) {
      try {
        await identidadInstagram(ctx, id)
      } catch (e) {
        console.error('identidad de la tienda', e)
      }
    }
    if (o.fotos && (proveedoresImagen().minimax || proveedoresImagen().runway)) {
      // Solo a los que no tienen foto (los de su web y las muestras ya la traen)
      for (const pl of platos.filter((x) => !x.foto)) {
        await pedirFoto(db, id, pl.id).catch((e) => console.error('foto', e))
      }
    }
  } catch (e) {
    console.error('armarCarta', e)
    await db
      .from('cartas')
      .update({ estado: 'error', error: textoError(e) })
      .eq('id', id)
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Cambios sobre un plato (siempre leyendo la carta de nuevo antes de escribir)
// ---------------------------------------------------------------------------------------------------------------

async function cambiarPlato(db: SupabaseClient, id: string, platoId: string, cambio: (p: Plato) => Partial<Plato>): Promise<Plato[]> {
  const { data: c } = await db.from('cartas').select('platos').eq('id', id).single()
  const platos = ((c?.platos ?? []) as Plato[]).map((p) => (p.id === platoId ? { ...p, ...cambio(p) } : p))
  await db.from('cartas').update({ platos }).eq('id', id)
  return platos
}

async function leerPlato(db: SupabaseClient, id: string, platoId: string): Promise<Plato> {
  const { data: c } = await db.from('cartas').select('platos').eq('id', id).single()
  const p = ((c?.platos ?? []) as Plato[]).find((x) => x.id === platoId)
  if (!p) throw new Error('Ese plato no es de esta carta.')
  return p
}

/** Foto de estudio del plato. Si tiene una foto real, la usa de referencia (Runway). */
export async function pedirFoto(db: SupabaseClient, id: string, platoId: string, extra?: string): Promise<Plato[]> {
  const p = await leerPlato(db, id, platoId)
  const referencia = p.foto?.real && p.foto.path ? urlCartas(p.foto.path) : null
  const prompt = extra?.trim() ? `${p.indicacion} ${extra.trim()}` : p.indicacion
  const creado = new Date().toISOString()
  try {
    const { proveedor, pedido } = await pedirImagen(prompt, referencia)
    if ('listo' in pedido) {
      const path = await copiar(db, pedido.listo, `${id}/foto-${platoId}-${Date.now().toString(36)}.jpg`, 'image/jpeg')
      return cambiarPlato(db, id, platoId, () => ({ foto: { estado: 'listo', path, proveedor, creado } }))
    }
    return cambiarPlato(db, id, platoId, (x) => ({ foto: { estado: 'generando', tarea: pedido.tarea, proveedor, creado, path: x.foto?.path ?? null } }))
  } catch (e) {
    return cambiarPlato(db, id, platoId, (x) => ({ foto: { ...(x.foto ?? {}), estado: x.foto?.path ? 'listo' : 'error', error: textoError(e) } }))
  }
}

/** Video girando alrededor del plato (necesita la foto) */
export async function pedirVideoPlato(db: SupabaseClient, id: string, platoId: string, pedido?: Proveedor): Promise<{ platos: Plato[]; avisos: string[] }> {
  const p = await leerPlato(db, id, platoId)
  if (p.foto?.estado !== 'listo' || !p.foto.path) throw new Error('Primero hace falta la foto del plato.')
  const { data: c } = await db.from('cartas').select('tipo').eq('id', id).single()
  const r = await pedirVideos(pedido, { imagenUrl: urlCartas(p.foto.path), indicacion: INDICACION_VIDEO[tipoDe(c?.tipo)], ratio: '960:960' })
  const t = r.tareas[0]
  const platos = await cambiarPlato(db, id, platoId, () => ({
    video: { estado: 'generando', tarea: t.tarea, proveedor: t.proveedor, creado: new Date().toISOString() },
  }))
  return { platos, avisos: r.avisos }
}

/** Modelo 3D del plato (necesita la foto) */
export async function pedirModeloPlato(db: SupabaseClient, id: string, platoId: string): Promise<Plato[]> {
  const p = await leerPlato(db, id, platoId)
  if (p.foto?.estado !== 'listo' || !p.foto.path) throw new Error('Primero hace falta la foto del plato.')
  const { data: c } = await db.from('cartas').select('tipo').eq('id', id).single()
  const { proveedor, tarea } = await pedirModelo(urlCartas(p.foto.path), c?.tipo === 'tienda')
  return cambiarPlato(db, id, platoId, () => ({ modelo: { estado: 'generando', tarea, proveedor, progreso: 0, creado: new Date().toISOString() } }))
}

/**
 * Modelos 3D de todos los productos de una tienda que todavía no tienen (los pide el hub solo al abrir la tienda): de la
 * foto sin fondo, en alta definición. Los que fallaron no se vuelven a pedir solos (cuestan crédito); los que esperan que
 * les saquen el fondo, después. Se piden todos a la vez y se guardan en un solo cambio.
 */
export async function pedirModelosCarta(db: SupabaseClient, id: string): Promise<{ platos: Plato[]; pedidos: number; avisos: string[] }> {
  const { data: c } = await db.from('cartas').select('tipo, platos').eq('id', id).single()
  if (!c) throw new Error('No encontré esa tienda.')
  const candidatos = ((c.platos ?? []) as Plato[])
    .filter((p) => p.foto?.estado === 'listo' && p.foto.path && !p.modelo && p.recorte !== 'pendiente' && p.recorte !== 'procesando')
    .slice(0, 16)
  if (!candidatos.length) return { platos: (c.platos ?? []) as Plato[], pedidos: 0, avisos: [] }
  const hd = c.tipo === 'tienda'
  const res = await Promise.allSettled(candidatos.map((p) => pedirModelo(urlCartas(p.foto!.path!), hd)))
  const creado = new Date().toISOString()
  const nuevos = new Map<string, Plato['modelo']>()
  const avisos = new Set<string>()
  res.forEach((r, i) => {
    if (r.status === 'fulfilled') nuevos.set(candidatos[i].id, { estado: 'generando', tarea: r.value.tarea, proveedor: r.value.proveedor, progreso: 0, creado })
    else avisos.add(textoError(r.reason))
  })
  // se vuelve a leer: mientras se pedían, otra tarea (sacar fondos) pudo cambiar los platos
  const { data: c2 } = await db.from('cartas').select('platos').eq('id', id).single()
  const platos = ((c2?.platos ?? []) as Plato[]).map((p) => (nuevos.has(p.id) && !p.modelo ? { ...p, modelo: nuevos.get(p.id) } : p))
  if (nuevos.size) await db.from('cartas').update({ platos }).eq('id', id)
  return { platos, pedidos: nuevos.size, avisos: [...avisos] }
}

/** Cómo va lo que está en camino; lo listo se copia al bucket. Lo llama el hub cada unos segundos mientras hay algo generando. */
export async function actualizarCarta(db: SupabaseClient, id: string): Promise<Plato[]> {
  const { data: c } = await db.from('cartas').select('platos').eq('id', id).single()
  const platos = ((c?.platos ?? []) as Plato[]).map((p) => ({ ...p }))
  let cambio = false
  for (const p of platos) {
    // Foto (solo Runway queda en camino; Hailuo responde enseguida)
    if (p.foto?.estado === 'generando' && p.foto.tarea) {
      try {
        const r = await consultarVideo(p.foto.tarea)
        if (r.estado === 'listo') {
          const path = await copiar(db, r.url, `${id}/foto-${p.id}-${Date.now().toString(36)}.jpg`, 'image/jpeg')
          p.foto = { estado: 'listo', path, proveedor: p.foto.proveedor, creado: p.foto.creado }
          cambio = true
        } else if (r.estado === 'error') {
          p.foto = { ...p.foto, estado: p.foto.path ? 'listo' : 'error', tarea: null, error: r.error }
          cambio = true
        }
      } catch (e) {
        console.error('foto', e)
      }
    }
    // Video
    if (p.video?.estado === 'generando' && p.video.tarea) {
      const prov = (PROVEEDORES.includes(p.video.proveedor as Proveedor) ? p.video.proveedor : 'runway') as Proveedor
      try {
        const r = await consultarEn(prov, p.video.tarea)
        if (r.estado === 'listo') {
          const path = await copiar(db, r.url, `${id}/video-${p.id}-${Date.now().toString(36)}.mp4`, 'video/mp4')
          p.video = { estado: 'listo', path, proveedor: prov, creado: p.video.creado }
          cambio = true
        } else if (r.estado === 'error') {
          p.video = { ...p.video, estado: 'error', error: r.error }
          cambio = true
        }
      } catch (e) {
        if (e instanceof ArchivoPesado && p.video) {
          p.video = { ...p.video, estado: 'error', error: `El video ${e.message}.` }
          cambio = true
        } else console.error('video', e)
      }
    }
    // Modelo 3D
    if (p.modelo?.estado === 'generando' && p.modelo.tarea) {
      const prov = (p.modelo.proveedor === 'tripo' ? 'tripo' : 'meshy') as Proveedor3D
      try {
        const r = await consultar3D(prov, p.modelo.tarea)
        if (r.estado === 'generando') {
          if (r.progreso != null && r.progreso !== p.modelo.progreso) {
            p.modelo = { ...p.modelo, progreso: r.progreso }
            cambio = true
          }
        } else if (r.estado === 'error') {
          p.modelo = { ...p.modelo, estado: 'error', error: r.error }
          cambio = true
        } else {
          const marca = Date.now().toString(36)
          const path = await copiar(db, r.glb, `${id}/modelo-${p.id}-${marca}.glb`, 'model/gltf-binary')
          const path_ios = r.usdz ? await copiar(db, r.usdz, `${id}/modelo-${p.id}-${marca}.usdz`, 'model/vnd.usdz+zip').catch(() => null) : null
          p.modelo = { estado: 'listo', path, path_ios, proveedor: prov, creado: p.modelo.creado }
          cambio = true
        }
      } catch (e) {
        if (e instanceof ArchivoPesado) {
          // Sin esto quedaba "generando" para siempre: cada consulta volvía a bajarlo y a fallar
          p.modelo = {
            ...p.modelo,
            estado: 'error',
            error: `El modelo de ${NOMBRE_3D[prov]} ${e.message}. Achicalo (gltf-transform) y subilo con "Subir 3D", o pedilo de nuevo.`,
          }
          cambio = true
        } else console.error('modelo', e)
      }
    }
  }
  if (cambio) {
    // Se vuelve a leer por si mientras tanto se editó la carta: solo se pisan las piezas que cambiaron acá
    const { data: ahora } = await db.from('cartas').select('platos').eq('id', id).single()
    const porId = new Map(platos.map((p) => [p.id, p]))
    const juntos = ((ahora?.platos ?? []) as Plato[]).map((p) => {
      const n = porId.get(p.id)
      return n ? { ...p, foto: n.foto, video: n.video, modelo: n.modelo } : p
    })
    await db.from('cartas').update({ platos: juntos }).eq('id', id)
    return juntos
  }
  return platos
}

/** Editar los textos de los platos: los que vienen con id se actualizan, los nuevos se agregan y los que faltan se borran. */
export async function editarPlatos(db: SupabaseClient, id: string, lista: Partial<Plato>[]): Promise<Plato[]> {
  const { data: c } = await db.from('cartas').select('platos, tipo, diseno').eq('id', id).single()
  const tipo = tipoDe(c?.tipo)
  const diseno = disenoDe(c?.diseno)
  const viejos = new Map(((c?.platos ?? []) as Plato[]).map((p) => [p.id, p]))
  const platos: Plato[] = lista.slice(0, MAX_PLATOS).flatMap((x) => {
    const nombre = String(x.nombre ?? '')
      .trim()
      .slice(0, 80)
    if (!nombre) return []
    const base = (x.id && viejos.get(x.id)) || null
    const descripcion = String(x.descripcion ?? '')
      .trim()
      .slice(0, 240)
    const precio = x.precio == null || !Number.isFinite(Number(x.precio)) || Number(x.precio) <= 0 ? null : Math.round(Number(x.precio))
    return [
      {
        ...(base ?? { foto: null, video: null, modelo: null }),
        id: base?.id ?? nuevoId(),
        categoria:
          String(x.categoria ?? '')
            .trim()
            .slice(0, 40) || 'Carta',
        nombre,
        descripcion,
        precio,
        medida: medidaValida(x.medida),
        // Un plato nuevo o renombrado sin indicación propia: se arma una simple a partir del nombre
        indicacion: base && base.nombre === nombre && base.indicacion ? base.indicacion : indicacionSimple(tipo, nombre, descripcion, diseno),
      },
    ]
  })
  // Los archivos de los platos que se sacaron se borran del bucket
  const quedan = new Set(platos.map((p) => p.id))
  const borrar = [...viejos.values()]
    .filter((p) => !quedan.has(p.id))
    .flatMap((p) => [p.foto?.path, p.video?.path, p.modelo?.path, p.modelo?.path_ios])
    .filter((x): x is string => !!x)
  // Solo los archivos de esta carta: las muestras en 3D usan los de su plantilla
  if (borrar.length) await db.storage.from('cartas').remove(borrar.filter((x) => x.startsWith(`${id}/`)))
  await db.from('cartas').update({ platos }).eq('id', id)
  return platos
}

/** Foto propia del plato (la subió el socio al bucket): queda como foto y como referencia para la de estudio */
export async function fotoReal(db: SupabaseClient, id: string, platoId: string, path: string): Promise<Plato[]> {
  if (!path.startsWith(`${id}/real-`)) throw new Error('Esa foto no es de esta carta.')
  return cambiarPlato(db, id, platoId, () => ({ foto: { estado: 'listo', path, real: true, creado: new Date().toISOString() } }))
}

/** Modelo 3D propio del plato (.glb y, opcional, .usdz para el iPhone), por ejemplo el que se bajó de Meshy */
export async function modeloReal(db: SupabaseClient, id: string, platoId: string, path: string, pathIos: string | null): Promise<Plato[]> {
  if (!path.startsWith(`${id}/real-`) || !path.endsWith('.glb')) throw new Error('Ese modelo no es de esta carta.')
  if (pathIos && (!pathIos.startsWith(`${id}/real-`) || !pathIos.endsWith('.usdz'))) throw new Error('Ese modelo no es de esta carta.')
  const antes = await leerPlato(db, id, platoId)
  const viejos = [antes.modelo?.path, antes.modelo?.path_ios].filter((x): x is string => !!x && x !== path && x !== pathIos)
  const platos = await cambiarPlato(db, id, platoId, () => ({
    modelo: { estado: 'listo', path, path_ios: pathIos, real: true, creado: new Date().toISOString() },
  }))
  if (viejos.length) await db.storage.from('cartas').remove(viejos.filter((x) => !x.startsWith('/')))
  return platos
}

/** Qué proveedores hay para cada cosa */
export async function proveedoresCarta() {
  const v = await proveedoresVideo()
  const img = proveedoresImagen()
  const m = proveedores3D()
  return {
    fotos: (Object.keys(img) as ProveedorImagen[]).filter((k) => img[k]).map((k) => NOMBRE_IMAGEN[k]),
    videos: PROVEEDORES.filter((p) => v[p].disponible).map((p) => NOMBRE[p]),
    modelos: (Object.keys(m) as Proveedor3D[]).filter((k) => m[k]).map((k) => NOMBRE_3D[k]),
    /** Sacar el fondo de las fotos (0101): Gemini u OpenAI */
    recorte: recorteDisponible(),
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Fotos de campaña (tiendas, 0053): una persona usando los productos en un paisaje, como las marcas premium.
// Una escena para la portada y una por cada una de las primeras 2 categorías, cada una en dos formatos: ancha
// (portada en la compu) y alta (portada en el celular). Con Runway, la foto del producto va de referencia para que
// la prenda sea la misma; con Hailuo, la indicación la describe.
// ---------------------------------------------------------------------------------------------------------------

export interface EscenaCampana {
  /** 'portada' o el nombre de la categoría */
  clave: string
  indicacion: string
  /** El producto que se usa de referencia */
  producto?: string | null
  ancha?: Pieza | null
  alta?: Pieza | null
}

const FORMATOS_CAMPANA = ['ancha', 'alta'] as const
type FormatoCampana = (typeof FORMATOS_CAMPANA)[number]

const ESQUEMA_CAMPANA = objeto({ escenas: lista(objeto({ clave: T, producto_id: T, indicacion: T })) })

const SISTEMA_CAMPANA = `Sos director de arte de campañas de marcas premium (como las mejores marcas de running y outdoor). Para una tienda online escribís las fotos de campaña que van a pantalla completa en la portada y en los bloques de cada categoría: no son fotos de producto, son fotos editoriales con una persona usando el producto en un lugar real.

Para cada escena que te piden devolvés:
- clave: la misma que te pasaron ("portada" o la categoría).
- producto_id: el id del producto que la persona usa en la foto (de la lista; para una categoría, uno de esa categoría).
- indicacion: la foto EN INGLÉS para un modelo de imágenes, en una sola línea, con esta estructura:
  editorial campaign photograph for a premium <rubro> brand, <quién: un adulto creíble y variado, de qué edad y aspecto> wearing/using <el producto descripto con color, material y forma> with plain neutral clothing, <qué hace: correr, caminar, descansar, prepararse; en movimiento si el rubro es deportivo>, <dónde: un lugar concreto y con carácter que vaya con el producto: cresta de montaña con niebla, médanos con nieve, sendero costero, ruta vacía en el desierto, calle de ciudad al amanecer, bosque húmedo; si no es deporte, un interior o lugar acorde al rubro>, <luz: nublado suave, hora dorada, hora azul>, the person small in the frame or seen from the side or behind (no face close-up), cinematic, natural film grain, muted realistic colors, shot on 35mm film, no text, no logos, no brand marks, no watermark.
- Cada escena en un lugar y con una luz distintos, que se sientan parte de la misma campaña.
- La portada es la más fuerte: el lugar más épico.
- Si te pasan un pedido del socio, seguilo.`

/** Lo que se suma a la indicación según el formato: dónde va el sujeto y dónde queda lugar para el texto */
const COMPOSICION: Record<FormatoCampana, string> = {
  ancha: 'Wide horizontal composition, the subject on the right third, calm empty space on the left and bottom for text.',
  alta: 'Vertical composition, the subject in the upper half, calm empty space in the lower third for text.',
}
/** Con Runway: la referencia es la foto del producto */
const PREFIJO_CAMPANA = 'The person wears or uses exactly the product shown in @plato (same color, shape and details), without any logo or text on it.'

/** Las escenas de una tienda: la portada y las primeras 2 categorías */
function clavesCampana(platos: Plato[]) {
  return ['portada', ...[...new Set(platos.map((p) => p.categoria))].slice(0, 2)]
}

async function leerCampana(db: SupabaseClient, id: string) {
  const { data: c } = await db.from('cartas').select('campana').eq('id', id).single()
  return ((c?.campana ?? []) as EscenaCampana[]).map((e) => ({ ...e }))
}

/** Guarda escenas (por clave) releyendo antes; borra del bucket las fotos que quedaron reemplazadas */
async function guardarEscenas(db: SupabaseClient, id: string, nuevas: EscenaCampana[], soloEstas?: string[]) {
  const antes = await leerCampana(db, id)
  const porClave = new Map(nuevas.map((e) => [e.clave, e]))
  const base = soloEstas ? antes : antes.filter((e) => porClave.has(e.clave))
  const juntas = base.map((e) => porClave.get(e.clave) ?? e)
  for (const e of nuevas) if (!juntas.some((x) => x.clave === e.clave)) juntas.push(e)
  const usadas = new Set(juntas.flatMap((e) => [e.ancha?.path, e.alta?.path]).filter(Boolean))
  const sobran = antes.flatMap((e) => [e.ancha?.path, e.alta?.path]).filter((x): x is string => !!x && !usadas.has(x))
  await db.from('cartas').update({ campana: juntas }).eq('id', id)
  if (sobran.length) await db.storage.from('cartas').remove(sobran.filter((x) => !x.startsWith('/')))
  return juntas
}

/**
 * Arma las fotos de campaña de la tienda (todas o la escena `clave`). Corre en segundo plano: primero deja las escenas
 * "generando" (así el hub muestra que está trabajando), Claude escribe las indicaciones y se piden las fotos.
 */
export async function armarCampana(ctx: Contexto, id: string, o: { clave?: string; pedido?: string }) {
  const db = ctx.db
  const creado = new Date().toISOString()
  const { data: c } = await db.from('cartas').select('titulo, subtitulo, tipo, platos, campana').eq('id', id).single()
  if (!c) return
  const platos = (c.platos ?? []) as Plato[]
  const anteriores = (c.campana ?? []) as EscenaCampana[]
  const claves = o.clave ? [o.clave] : clavesCampana(platos)
  const enCamino = (e: EscenaCampana): EscenaCampana => ({
    ...e,
    ancha: { ...(e.ancha ?? {}), estado: 'generando', tarea: null, error: null, creado },
    alta: { ...(e.alta ?? {}), estado: 'generando', tarea: null, error: null, creado },
  })
  const previas = claves.map((k) => anteriores.find((e) => e.clave === k) ?? { clave: k, indicacion: '' })
  await guardarEscenas(db, id, previas.map(enCamino), o.clave ? [o.clave] : undefined)

  const fallar = async (error: string) => {
    const ahora = await leerCampana(db, id)
    const marcar = (p?: Pieza | null): Pieza => ({ ...(p ?? {}), estado: p?.path ? 'listo' : 'error', tarea: null, error })
    await guardarEscenas(
      db,
      id,
      ahora.filter((e) => claves.includes(e.clave)).map((e) => ({ ...e, ancha: marcar(e.ancha), alta: marcar(e.alta) })),
      claves,
    )
  }

  try {
    if (!proveedoresImagen().minimax && !proveedoresImagen().runway)
      throw new Error('Falta cargar la clave de Hailuo (MINIMAX_API_KEY) o de Runway (RUNWAY_API_KEY) en Supabase para hacer las fotos.')
    const conFoto = platos.filter((p) => p.foto?.estado === 'listo' && p.foto.path)
    const lista = platos.map((p) => `- ${p.id} · ${p.categoria} · ${p.nombre}${p.descripcion ? `: ${p.descripcion}` : ''}`).join('\n')
    const r = await pensarJSON<{ escenas: { clave: string; producto_id: string; indicacion: string }[] }>(ctx, {
      sistema: SISTEMA_CAMPANA,
      pedido: `Tienda: ${c.titulo ?? ''} — ${c.subtitulo ?? ''}\n<productos>\n${lista}\n</productos>\nEscenas: ${claves.join(', ')}${
        o.pedido?.trim() ? `\n<pedido_del_socio>\n${o.pedido.trim().slice(0, 800)}\n</pedido_del_socio>` : ''
      }`,
      esquema: ESQUEMA_CAMPANA,
      maxTokens: 3000,
    })
    const escenas: EscenaCampana[] = claves.map((clave) => {
      const x = r.escenas.find((e) => e.clave === clave) ?? r.escenas[claves.indexOf(clave)]
      const deLaCategoria = (p: Plato) => clave === 'portada' || p.categoria === clave
      const producto = conFoto.find((p) => p.id === x?.producto_id && deLaCategoria(p)) ?? conFoto.find(deLaCategoria) ?? platos.find(deLaCategoria) ?? null
      return { clave, producto: producto?.id ?? null, indicacion: (x?.indicacion ?? '').trim().slice(0, 1200) }
    })
    // Todas las fotos a la vez y una sola escritura al final
    const piezas = await Promise.all(
      escenas.flatMap((e) =>
        FORMATOS_CAMPANA.map(async (formato): Promise<[string, FormatoCampana, Pieza]> => {
          const p = platos.find((x) => x.id === e.producto)
          const referencia = p?.foto?.estado === 'listo' && p.foto.path ? urlCartas(p.foto.path) : null
          try {
            const { proveedor, pedido } = await pedirImagen(`${e.indicacion} ${COMPOSICION[formato]}`, referencia, formato, PREFIJO_CAMPANA)
            if ('listo' in pedido) {
              const path = await copiar(
                db,
                pedido.listo,
                `${id}/campana-${formato}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}.jpg`,
                'image/jpeg',
              )
              return [e.clave, formato, { estado: 'listo', path, proveedor, creado }]
            }
            return [e.clave, formato, { estado: 'generando', tarea: pedido.tarea, proveedor, creado }]
          } catch (err) {
            return [e.clave, formato, { estado: 'error', error: textoError(err), creado }]
          }
        }),
      ),
    )
    const ahora = await leerCampana(db, id)
    await guardarEscenas(
      db,
      id,
      escenas.map((e) => {
        const vieja = ahora.find((x) => x.clave === e.clave)
        const de = (f: FormatoCampana) => {
          const n = piezas.find(([k, ff]) => k === e.clave && ff === f)![2]
          // Si falló pero había una foto anterior, queda esa (con el aviso)
          return n.estado === 'error' && vieja?.[f]?.path ? { ...vieja[f]!, estado: 'listo' as const, tarea: null, error: n.error } : n
        }
        return { ...e, ancha: de('ancha'), alta: de('alta') }
      }),
      claves,
    )
  } catch (e) {
    console.error('armarCampana', e)
    await fallar(textoError(e))
  }
}

/** Cómo van las fotos de campaña que quedaron en camino (Runway); lo listo se copia al bucket */
export async function actualizarCampana(db: SupabaseClient, id: string) {
  const campana = await leerCampana(db, id)
  const cambiadas: EscenaCampana[] = []
  for (const e of campana) {
    let cambio = false
    for (const f of FORMATOS_CAMPANA) {
      const p = e[f]
      if (p?.estado !== 'generando') continue
      // Sin tarea: todavía la está armando la función; si pasó mucho, se cortó
      if (!p.tarea) {
        if (p.creado && Date.now() - new Date(p.creado).getTime() > 10 * 60_000) {
          e[f] = { ...p, estado: p.path ? 'listo' : 'error', error: 'Se cortó. Probá de nuevo.' }
          cambio = true
        }
        continue
      }
      try {
        const r = await consultarVideo(p.tarea)
        if (r.estado === 'listo') {
          const path = await copiar(db, r.url, `${id}/campana-${f}-${Date.now().toString(36)}.jpg`, 'image/jpeg')
          e[f] = { estado: 'listo', path, proveedor: p.proveedor, creado: p.creado }
          cambio = true
        } else if (r.estado === 'error') {
          e[f] = { ...p, estado: p.path ? 'listo' : 'error', tarea: null, error: r.error }
          cambio = true
        }
      } catch (err) {
        console.error('campaña', err)
      }
    }
    if (cambio) cambiadas.push(e)
  }
  if (cambiadas.length)
    return guardarEscenas(
      db,
      id,
      cambiadas,
      cambiadas.map((e) => e.clave),
    )
  return campana
}

/**
 * Foto de campaña propia (por ejemplo, la que hizo el socio con ChatGPT): reemplaza la ancha o la alta de una escena
 * (la portada o una categoría de la tienda). Si la escena no existía, la crea.
 */
export async function fotoRealCampana(db: SupabaseClient, id: string, clave: string, formato: string, path: string) {
  if (!path.startsWith(`${id}/real-campana-`)) throw new Error('Esa foto no es de esta tienda.')
  if (formato !== 'ancha' && formato !== 'alta') throw new Error('Falta decir si la foto es para la compu o el celular.')
  const { data: c } = await db.from('cartas').select('platos').eq('id', id).single()
  const categorias = new Set(((c?.platos ?? []) as Plato[]).map((p) => p.categoria))
  if (clave !== 'portada' && !categorias.has(clave)) throw new Error('Esa categoría no está en la tienda.')
  const antes = (await leerCampana(db, id)).find((e) => e.clave === clave)
  const escena: EscenaCampana = {
    ...(antes ?? { clave, indicacion: '' }),
    [formato]: { estado: 'listo', path, real: true, creado: new Date().toISOString() },
  }
  return guardarEscenas(db, id, [escena], [clave])
}

// ---------------------------------------------------------------------------------------------------------------
// Looks de la tienda urbana: una foto de cuerpo entero (la sube el socio, por ejemplo hecha con ChatGPT) y las
// prendas que tiene puestas. Se ven en "Probate el look" de la tienda pública.
// ---------------------------------------------------------------------------------------------------------------

export interface Look {
  id: string
  nombre: string
  foto: string
  productos: string[]
}

const MAX_LOOKS = 12

/** Guarda la lista entera de looks (en el orden en que viene) y borra del bucket las fotos que quedaron afuera */
export async function guardarLooks(db: SupabaseClient, id: string, lista: unknown): Promise<Look[]> {
  const { data: c } = await db.from('cartas').select('platos, looks').eq('id', id).single()
  if (!c) throw new Error('No encontré esa tienda.')
  const ids = new Set(((c.platos ?? []) as Plato[]).map((p) => p.id))
  const looks: Look[] = (Array.isArray(lista) ? lista : []).slice(0, MAX_LOOKS).flatMap((x) => {
    const l = (x ?? {}) as Record<string, unknown>
    const foto = String(l.foto ?? '')
    // la foto la subió el socio al bucket o es material del sitio cargado con una migración (/material/…)
    if (!foto.startsWith(`${id}/real-look-`) && !/^\/material\/[0-9a-z/_.-]+$/i.test(foto)) return []
    const productos = (Array.isArray(l.productos) ? l.productos : []).map(String).filter((p) => ids.has(p))
    return [
      {
        id: /^[0-9a-z-]{1,40}$/i.test(String(l.id ?? '')) ? String(l.id) : nuevoId(),
        nombre: String(l.nombre ?? '')
          .trim()
          .slice(0, 60),
        foto,
        productos: [...new Set(productos)].slice(0, 8),
      },
    ]
  })
  const quedan = new Set(looks.map((l) => l.foto))
  const sobran = ((c.looks ?? []) as Look[]).map((l) => l.foto).filter((f) => f && !f.startsWith('/') && !quedan.has(f))
  const { error } = await db.from('cartas').update({ looks }).eq('id', id)
  if (error) throw new Error(error.message)
  if (sobran.length) await db.storage.from('cartas').remove(sobran.filter((x) => !x.startsWith('/')))
  return looks
}
