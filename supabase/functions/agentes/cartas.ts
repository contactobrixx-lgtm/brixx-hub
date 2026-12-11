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
// Los proveedores devuelven links que vencen: todo lo listo se copia al bucket. Nada de esto le escribe a nadie.

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { nombreCliente, pensarJSON, type Contexto, type Fila } from './comun.ts'
import { consultarVideo, runwayConfigurado, SinCreditoRunway } from './runway.ts'
import { minimaxConfigurado, SinCreditoMinimax } from './minimax.ts'
import { consultarEn, NOMBRE, pedirVideos, PROVEEDORES, proveedores as proveedoresVideo, type Proveedor } from './video3d.ts'
import { textoError } from '../asistente/errores.ts'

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
}

export const MAX_PLATOS = 16

export const urlCartas = (path: string) => `${Deno.env.get('SUPABASE_URL')}/storage/v1/object/public/cartas/${path}`

const T = { type: 'string' } as const
const objeto = (properties: Record<string, unknown>) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false })
const lista = (items: unknown) => ({ type: 'array', items })

export type TipoCarta = 'bar' | 'tienda'

const ESQUEMA_CARTA = objeto({
  titulo: T,
  subtitulo: T,
  moneda: { type: 'string', enum: ['ARS', 'USD', 'EUR'] },
  paleta: objeto({ fondo: T, superficie: T, acento: T, texto: T }),
  platos: lista(objeto({ categoria: T, nombre: T, descripcion: T, precio: { type: 'number' }, medida: { type: 'number' }, indicacion: T })),
})

interface CartaClaude {
  titulo: string
  subtitulo: string
  moneda: 'ARS' | 'USD' | 'EUR'
  paleta: { fondo: string; superficie: string; acento: string; texto: string }
  platos: { categoria: string; nombre: string; descripcion: string; precio: number; medida: number; indicacion: string }[]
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

/** La indicación de la foto de un plato o producto nuevo que no la trae */
function indicacionSimple(tipo: TipoCarta, nombre: string, descripcion: string) {
  const que = `${sinTildes(nombre)}${descripcion ? ` (${sinTildes(descripcion)})` : ''}`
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

async function imagenMinimax(prompt: string): Promise<PedidoImagen> {
  const r = await fetch('https://api.minimax.io/v1/image_generation', {
    method: 'POST',
    headers: { Authorization: `Bearer ${Deno.env.get('MINIMAX_API_KEY')?.trim()}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      model: Deno.env.get('MINIMAX_MODELO_IMAGEN')?.trim() || 'image-01',
      prompt: prompt.slice(0, 1400),
      aspect_ratio: '1:1',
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

async function imagenRunway(prompt: string, referencia: string | null): Promise<PedidoImagen> {
  const cuerpo: Record<string, unknown> = {
    model: Deno.env.get('RUNWAY_MODELO_IMAGEN')?.trim() || 'gen4_image',
    promptText: (referencia ? `Studio product photo of the dish in @plato, same food and plating. ${prompt}` : prompt).slice(0, 900),
    ratio: '1024:1024',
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
  if (!r.ok && (r.status === 402 || /credit|balance|insufficient/i.test(detalle))) throw new SinCreditoRunway(`Runway no tiene crédito (${r.status}): ${detalle}`)
  if (!r.ok || !j.id) throw new Error(`Runway no tomó el pedido de la foto (${r.status}): ${detalle}`)
  return { tarea: String(j.id) }
}

/** Pide la foto: con una foto real de referencia, Runway; si no, Hailuo y, si no tiene saldo o clave, Runway. */
async function pedirImagen(prompt: string, referencia: string | null): Promise<{ proveedor: ProveedorImagen; pedido: PedidoImagen }> {
  const hay = proveedoresImagen()
  const orden: ProveedorImagen[] = referencia ? ['runway', 'minimax'] : ['minimax', 'runway']
  const usables = orden.filter((p) => hay[p])
  if (!usables.length) throw new Error('Falta cargar la clave de Hailuo (MINIMAX_API_KEY) o de Runway (RUNWAY_API_KEY) en Supabase para hacer las fotos.')
  const errores: string[] = []
  for (const p of usables) {
    try {
      return { proveedor: p, pedido: p === 'runway' ? await imagenRunway(prompt, referencia) : await imagenMinimax(prompt) }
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

async function pedirMeshy(imagen: string): Promise<string> {
  const r = await fetch('https://api.meshy.ai/openapi/v1/image-to-3d', {
    method: 'POST',
    headers: { Authorization: `Bearer ${Deno.env.get('MESHY_API_KEY')?.trim()}`, 'content-type': 'application/json' },
    body: JSON.stringify({ image_url: imagen, enable_pbr: true, should_remesh: false, should_texture: true }),
    signal: AbortSignal.timeout(20_000),
  })
  const j = await r.json().catch(() => ({}))
  const detalle = String(j.message ?? j.error ?? 'sin detalle')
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
  if (j.status === 'SUCCEEDED' && j.model_urls?.glb) return { estado: 'listo', glb: String(j.model_urls.glb), usdz: j.model_urls.usdz ? String(j.model_urls.usdz) : null }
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
  if (['failed', 'cancelled', 'banned', 'expired', 'unknown'].includes(d.status)) return { estado: 'error', error: `Tripo no pudo hacer el modelo (${d.status}).` }
  return { estado: 'generando', progreso: typeof d.progress === 'number' ? d.progress : null }
}

async function pedirModelo(imagen: string): Promise<{ proveedor: Proveedor3D; tarea: string }> {
  const hay = proveedores3D()
  const usables = (['meshy', 'tripo'] as Proveedor3D[]).filter((p) => hay[p])
  if (!usables.length)
    throw new Error('Para el modelo 3D falta cargar la clave de Meshy (MESHY_API_KEY) o de Tripo (TRIPO_API_KEY) en Supabase.')
  const errores: string[] = []
  for (const p of usables) {
    try {
      return { proveedor: p, tarea: p === 'meshy' ? await pedirMeshy(imagen) : await pedirTripo(imagen) }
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

async function copiar(db: SupabaseClient, url: string, path: string, tipo: string): Promise<string> {
  const r = await fetch(url, { signal: AbortSignal.timeout(90_000) })
  if (!r.ok) throw new Error(`No se pudo bajar el archivo (${r.status}).`)
  const sube = await db.storage.from('cartas').upload(path, await r.blob(), { contentType: tipo, upsert: true })
  if (sube.error) throw new Error(sube.error.message)
  return path
}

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
      const { data: p } = await db.from('prospectos').select('nombre, empresa, rubro, industria, instagram, web, notas, sintesis').eq('id', c.prospecto_id).maybeSingle()
      if (p) {
        const s = (p.sintesis ?? {}) as Fila
        cliente = `<carpeta_del_cliente>\nNombre: ${nombreCliente(p)}\nRubro: ${p.rubro ?? ''} ${p.industria ?? ''}\nInstagram: ${p.instagram ?? ''}\nWeb: ${p.web ?? ''}\nSituación: ${String(s.situacion ?? '').slice(0, 1200)}\nNotas: ${String(p.notas ?? '').slice(0, 1200)}\n</carpeta_del_cliente>`
      }
    }
    const tipo = tipoDe(c.tipo)
    const r = await pensarJSON<CartaClaude>(ctx, {
      sistema: SISTEMA[tipo],
      pedido: `${tipo === 'tienda' ? 'Tienda' : 'Lugar'}: ${c.nombre}\n${cliente}\n<pedido_del_socio>\n${c.pedido || (tipo === 'tienda' ? 'Un catálogo de demo típico del rubro.' : 'Una carta de demo típica del rubro.')}\n</pedido_del_socio>`,
      esquema: ESQUEMA_CARTA,
      maxTokens: 8000,
    })
    const platos: Plato[] = r.platos.slice(0, MAX_PLATOS).map((p) => ({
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
    const paleta = [hex(r.paleta.fondo, '#141110'), hex(r.paleta.superficie, '#1f1a17'), hex(r.paleta.acento, '#e8a33d'), hex(r.paleta.texto, '#f4ede4')]
    const titulo = r.titulo.trim().slice(0, 80) || String(c.nombre)
    const { data: p } = c.prospecto_id ? await db.from('prospectos').select('nombre, empresa').eq('id', c.prospecto_id).maybeSingle() : { data: null }
    // La ficha en Demos web (la primera vez)
    let fichaId = c.ficha_id as string | null
    if (!fichaId) {
      const { data: f } = await db
        .from('fichas')
        .insert({
          seccion: 'demo',
          nombre: `${tipo === 'tienda' ? 'Tienda 3D' : 'Carta 3D'} · ${titulo}`,
          cliente: p ? nombreCliente(p) : null,
          categoria: tipo === 'tienda' ? 'Tienda 3D' : 'Carta 3D',
          descripcion: `${r.subtitulo}. ${tipo === 'tienda' ? `Tienda 3D con ${platos.length} productos` : `Carta digital con ${platos.length} platos`} en foto, video y 3D.`.slice(0, 500),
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
      .update({ titulo, subtitulo: r.subtitulo.trim().slice(0, 160), moneda: c.moneda !== 'ARS' ? c.moneda : r.moneda, paleta, platos, estado: 'lista', error: null, ficha_id: fichaId })
      .eq('id', id)
    if (up.error) throw new Error(up.error.message)
    if (o.fotos && (proveedoresImagen().minimax || proveedoresImagen().runway)) {
      for (const pl of platos) {
        await pedirFoto(db, id, pl.id).catch((e) => console.error('foto', e))
      }
    }
  } catch (e) {
    console.error('armarCarta', e)
    await db.from('cartas').update({ estado: 'error', error: textoError(e) }).eq('id', id)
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
  const platos = await cambiarPlato(db, id, platoId, () => ({ video: { estado: 'generando', tarea: t.tarea, proveedor: t.proveedor, creado: new Date().toISOString() } }))
  return { platos, avisos: r.avisos }
}

/** Modelo 3D del plato (necesita la foto) */
export async function pedirModeloPlato(db: SupabaseClient, id: string, platoId: string): Promise<Plato[]> {
  const p = await leerPlato(db, id, platoId)
  if (p.foto?.estado !== 'listo' || !p.foto.path) throw new Error('Primero hace falta la foto del plato.')
  const { proveedor, tarea } = await pedirModelo(urlCartas(p.foto.path))
  return cambiarPlato(db, id, platoId, () => ({ modelo: { estado: 'generando', tarea, proveedor, progreso: 0, creado: new Date().toISOString() } }))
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
        console.error('video', e)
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
        console.error('modelo', e)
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
  const { data: c } = await db.from('cartas').select('platos, tipo').eq('id', id).single()
  const tipo = tipoDe(c?.tipo)
  const viejos = new Map(((c?.platos ?? []) as Plato[]).map((p) => [p.id, p]))
  const platos: Plato[] = lista.slice(0, MAX_PLATOS).flatMap((x) => {
    const nombre = String(x.nombre ?? '').trim().slice(0, 80)
    if (!nombre) return []
    const base = (x.id && viejos.get(x.id)) || null
    const descripcion = String(x.descripcion ?? '').trim().slice(0, 240)
    const precio = x.precio == null || !Number.isFinite(Number(x.precio)) || Number(x.precio) <= 0 ? null : Math.round(Number(x.precio))
    return [
      {
        ...(base ?? { foto: null, video: null, modelo: null }),
        id: base?.id ?? nuevoId(),
        categoria: String(x.categoria ?? '').trim().slice(0, 40) || 'Carta',
        nombre,
        descripcion,
        precio,
        medida: medidaValida(x.medida),
        // Un plato nuevo o renombrado sin indicación propia: se arma una simple a partir del nombre
        indicacion: base && base.nombre === nombre && base.indicacion ? base.indicacion : indicacionSimple(tipo, nombre, descripcion),
      },
    ]
  })
  // Los archivos de los platos que se sacaron se borran del bucket
  const quedan = new Set(platos.map((p) => p.id))
  const borrar = [...viejos.values()]
    .filter((p) => !quedan.has(p.id))
    .flatMap((p) => [p.foto?.path, p.video?.path, p.modelo?.path, p.modelo?.path_ios])
    .filter((x): x is string => !!x)
  if (borrar.length) await db.storage.from('cartas').remove(borrar)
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
  if (viejos.length) await db.storage.from('cartas').remove(viejos)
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
  }
}
