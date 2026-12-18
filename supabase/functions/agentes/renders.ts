// Renders con IA para las demos (0077): del plano, boceto o foto de obra a una foto hiperrealista de cada ambiente.
//
// - ambientesRender: Claude mira la base y dice qué ambientes hay y desde dónde conviene la foto.
// - pedidoRender: el texto del pedido (en código, siempre igual): estilo, luz, gente, cámara. Es el mismo que el socio
//   copia para hacerlo a mano en ChatGPT y subir el resultado.
// - renderizar: con Gemini (GEMINI_API_KEY, "Nano Banana") u OpenAI (OPENAI_API_KEY, gpt-image) manda la base (más las
//   referencias de estilo y, si hay, un render ya hecho del mismo proyecto para que todo parezca el mismo depto) y guarda la foto
//   en el bucket "demos" ({demo}/r-<id>.png). Cada render es un ítem de demos_armadas.renders; se cambian de a uno con
//   demo_render_cambiar (un solo UPDATE: dos renders que terminan a la vez no se pisan).
// Sin ninguna clave, el hub igual sirve: copiar el pedido, hacerlo en ChatGPT y subir la foto.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { MODELO_RAPIDO, pensarJSON, type Contexto } from './comun.ts'
import { urlDemos } from './demo.ts'

export type ProveedorRender = 'gemini' | 'openai'
export const PROVEEDORES_RENDER: ProveedorRender[] = ['gemini', 'openai']
const NOMBRE: Record<ProveedorRender, string> = { gemini: 'Gemini', openai: 'OpenAI' }

export interface Render {
  id: string
  ambiente: string
  vista: string
  pedido: string
  base: string
  estado: 'generando' | 'listo' | 'error'
  proveedor: ProveedorRender | 'manual'
  path?: string
  error?: string
  creado: string
}

export interface OpcionesRender {
  estilo: string
  luz: string
  gente: 'no' | 'algunas' | 'todas'
  /** Lo que el socio quiere distinto en esta foto ("más luz", "piso de madera") */
  cambio?: string
}

export const clave = (p: ProveedorRender) => Deno.env.get(p === 'gemini' ? 'GEMINI_API_KEY' : 'OPENAI_API_KEY')?.trim() || ''
export const proveedoresRender = () => Object.fromEntries(PROVEEDORES_RENDER.map((p) => [p, { configurado: !!clave(p) }])) as Record<ProveedorRender, { configurado: boolean }>

const ESTILOS: Record<string, string> = {
  japandi: 'japandi cálido: roble claro, lino crudo, yute, ratán, paredes blanco roto, porcelanato gris claro, rieles de luz negros',
  moderno: 'moderno sobrio: carpinterías negras, mármol claro, madera nogal, paredes blancas, iluminación lineal empotrada',
  nordico: 'nórdico: madera de pino clara, blanco, gris suave, textiles de lana, plantas, mucha luz',
  industrial: 'industrial cálido: ladrillo visto, hormigón, hierro negro, cuero, madera recuperada',
  mediterraneo: 'mediterráneo: paredes de cal blanca, piso de terracota, madera natural, lino, cerámica artesanal, verdes de olivo',
}
const LUCES: Record<string, string> = {
  manana: 'luz de mañana suave y fresca entrando por las ventanas, sombras cortas',
  tarde: 'sol de tarde bajo entrando de costado, sombras largas y suaves, contraluz cálido',
  atardecer: 'atardecer dorado, luz rasante cálida por las ventanas y algunas lámparas prendidas',
  noche: 'de noche: lámparas cálidas prendidas, ventanas con la ciudad o el jardín iluminado afuera',
}
export const esEstilo = (x: unknown): x is string => typeof x === 'string' && x in ESTILOS
export const esLuz = (x: unknown): x is string => typeof x === 'string' && x in LUCES

/** El pedido para la IA de imágenes (también es lo que se copia para ChatGPT) */
export function pedidoRender(ambiente: string, vista: string, o: OpcionesRender, conjunto: boolean): string {
  const gente =
    o.gente === 'no' || (o.gente === 'algunas' && !/living|estar|comedor|cocina|balc|terraza|quincho|jard/i.test(ambiente))
      ? 'Sin gente.'
      : 'Una o dos personas haciendo algo natural (cocinando, leyendo, conversando), sin mirar a cámara, chicas en el cuadro.'
  return [
    `Convertí la imagen base (plano, boceto o foto de obra) en una fotografía de arquitectura de interiores hiperrealista del ambiente "${ambiente}", vista ${vista || 'desde la puerta, a la altura de los ojos'}.`,
    'Respetá exactamente la planta: paredes, ventanas, puertas, proporciones y la posición de los muebles. No agregues ambientes ni aberturas que no estén.',
    `Estilo ${ESTILOS[o.estilo] ?? ESTILOS.japandi}.`,
    `Luz: ${LUCES[o.luz] ?? LUCES.tarde}; afuera, vegetación apenas desenfocada.`,
    'Detalles reales: almohadones arrugados, una manta tirada, libros, plantas, cerámica artesanal; nada perfecto ni de catálogo.',
    gente,
    conjunto ? 'Es el mismo departamento que la otra foto de referencia: mismos materiales, misma luz y la misma vista afuera.' : '',
    o.cambio?.trim() ? `Además: ${o.cambio.trim().slice(0, 400)}.` : '',
    'Cámara a la altura de los ojos, lente de 24 mm, verticales derechas, fotografía editorial de revista de arquitectura. Sin texto, sin marcas de agua, sin logos. Horizontal 16:9.',
  ]
    .filter(Boolean)
    .join('\n')
}

/** Claude mira la base y propone los ambientes (hasta 8) con la vista que mejor los muestra */
export async function ambientesRender(ctx: Contexto, base: string): Promise<{ nombre: string; vista: string }[]> {
  const r = await pensarJSON<{ ambientes: { nombre: string; vista: string }[] }>(ctx, {
    modelo: MODELO_RAPIDO,
    sistema:
      'Sos arquitecto. Te pasan un plano, un boceto o una foto de obra de una vivienda. Decí qué ambientes se pueden mostrar en una foto ' +
      '(juntá los integrados, por ejemplo "Living-comedor-cocina"; dejá afuera pasillos, lavaderos y placares) y, para cada uno, desde dónde ' +
      'conviene la foto para que luzca: corta, en español ("desde la entrada, mirando al balcón"). Ordenalos del que más vende al que menos. Hasta 8.',
    pedido: [
      { type: 'image', source: { type: 'url', url: urlDemos(base) } },
      { type: 'text', text: '¿Qué ambientes hay y desde dónde sacarías cada foto?' },
    ],
    esquema: {
      type: 'object',
      additionalProperties: false,
      required: ['ambientes'],
      properties: {
        ambientes: {
          type: 'array',
          items: { type: 'object', additionalProperties: false, required: ['nombre', 'vista'], properties: { nombre: { type: 'string' }, vista: { type: 'string' } } },
        },
      },
    },
    maxTokens: 1500,
    timeoutMs: 60_000,
  })
  return (r.ambientes ?? [])
    .filter((a) => a.nombre?.trim())
    .slice(0, 8)
    .map((a) => ({ nombre: a.nombre.trim().slice(0, 60), vista: (a.vista ?? '').trim().slice(0, 140) }))
}

async function bajar(path: string): Promise<{ datos: Uint8Array; tipo: string }> {
  const r = await fetch(urlDemos(path), { signal: AbortSignal.timeout(20_000) })
  if (!r.ok) throw new Error(`No se pudo leer la imagen (${r.status}).`)
  const tipo = r.headers.get('content-type')?.split(';')[0] || 'image/jpeg'
  return { datos: new Uint8Array(await r.arrayBuffer()), tipo }
}

const aBase64 = (u: Uint8Array) => {
  let s = ''
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000))
  return btoa(s)
}
const deBase64 = (b: string) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0))

/** Opciones para otros usos (recortar productos, 0101): otro modelo y otra proporción */
export interface OpcionesImagen {
  modelo?: string
  /** Gemini: "16:9", "3:4"… */
  aspecto?: string
  /** Gemini: "2K"; sin él, el del modelo (los modelos flash no lo aceptan) */
  tamano?: string | null
  /** OpenAI: "1536x1024", "1024x1536", "1024x1024" */
  medida?: string
  /** OpenAI: fondo transparente de verdad (PNG con canal alfa) y calidad */
  transparente?: boolean
  calidad?: 'low' | 'medium' | 'high'
}

export async function conGemini(
  pedido: string,
  imagenes: { datos: Uint8Array; tipo: string }[],
  o: OpcionesImagen = {},
): Promise<{ datos: Uint8Array; tipo: string }> {
  const modelo = o.modelo || Deno.env.get('GEMINI_MODELO_IMAGEN')?.trim() || 'gemini-3-pro-image-preview'
  const tamano = o.tamano === undefined ? '2K' : o.tamano
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': clave('gemini') },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [...imagenes.map((i) => ({ inline_data: { mime_type: i.tipo, data: aBase64(i.datos) } })), { text: pedido }] }],
      generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: o.aspecto ?? '16:9', ...(tamano ? { imageSize: tamano } : {}) } },
    }),
    signal: AbortSignal.timeout(130_000),
  })
  const j = await r.json().catch(() => null)
  if (!r.ok) throw new Error(`Gemini: ${j?.error?.message ?? r.status}`)
  const partes = (j?.candidates?.[0]?.content?.parts ?? []) as { inlineData?: { mimeType: string; data: string }; inline_data?: { mime_type: string; data: string } }[]
  for (const p of partes) {
    const d = p.inlineData ?? (p.inline_data && { mimeType: p.inline_data.mime_type, data: p.inline_data.data })
    if (d?.data) return { datos: deBase64(d.data), tipo: d.mimeType || 'image/png' }
  }
  throw new Error(`Gemini no devolvió una imagen${j?.candidates?.[0]?.finishReason ? ` (${j.candidates[0].finishReason})` : ''}.`)
}

export async function conOpenAI(
  pedido: string,
  imagenes: { datos: Uint8Array; tipo: string }[],
  o: OpcionesImagen = {},
): Promise<{ datos: Uint8Array; tipo: string }> {
  const f = new FormData()
  f.append('model', o.modelo || Deno.env.get('OPENAI_MODELO_IMAGEN')?.trim() || 'gpt-image-2')
  f.append('prompt', pedido)
  f.append('size', o.medida ?? '1536x1024')
  f.append('quality', o.calidad ?? 'high')
  f.append('n', '1')
  if (o.transparente) {
    f.append('background', 'transparent')
    f.append('output_format', 'png')
  }
  imagenes.forEach((i, n) => f.append('image[]', new Blob([i.datos as Uint8Array<ArrayBuffer>], { type: i.tipo }), `imagen-${n}.${i.tipo.split('/')[1] ?? 'jpg'}`))
  const r = await fetch('https://api.openai.com/v1/images/edits', {
    method: 'POST',
    headers: { authorization: `Bearer ${clave('openai')}` },
    body: f,
    signal: AbortSignal.timeout(140_000),
  })
  const j = await r.json().catch(() => null)
  if (!r.ok) throw new Error(`OpenAI: ${j?.error?.message ?? r.status}`)
  const b64 = j?.data?.[0]?.b64_json
  if (!b64) throw new Error('OpenAI no devolvió una imagen.')
  return { datos: deBase64(b64), tipo: 'image/png' }
}

/** Qué proveedor usar: el pedido si tiene clave; si no, el primero con clave */
export function elegirProveedor(pedido: unknown): ProveedorRender {
  if (PROVEEDORES_RENDER.includes(pedido as ProveedorRender) && clave(pedido as ProveedorRender)) return pedido as ProveedorRender
  const p = PROVEEDORES_RENDER.find((x) => clave(x))
  if (!p) throw new Error('Falta cargar la clave de Gemini (GEMINI_API_KEY) o de OpenAI (OPENAI_API_KEY) en los secrets de Supabase. Mientras tanto, copiá el pedido, hacelo en ChatGPT y subí la foto.')
  return p
}

export const sumarRenders = (db: SupabaseClient, demo: string, nuevos: Render[]) => db.rpc('demo_render_sumar', { d: demo, nuevos })
const cambiar = (db: SupabaseClient, demo: string, id: string, datos: Partial<Render>) => db.rpc('demo_render_cambiar', { d: demo, rid: id, datos })

/**
 * Hace los renders pedidos (en paralelo) y guarda cada uno al terminar.
 * `referencias`: fotos de estilo del socio y, si hay, un render ya listo del mismo proyecto (así todo parece el mismo depto).
 */
export async function hacerRenders(db: SupabaseClient, demo: string, renders: Render[], proveedor: ProveedorRender, referencias: string[]) {
  const imagenesBase = new Map<string, Promise<{ datos: Uint8Array; tipo: string }>>()
  const leer = (p: string) => {
    if (!imagenesBase.has(p)) imagenesBase.set(p, bajar(p))
    return imagenesBase.get(p)!
  }
  await Promise.all(
    renders.map(async (r) => {
      try {
        const imagenes = await Promise.all([r.base, ...referencias.filter((x) => x !== r.base)].slice(0, 4).map(leer))
        const hecha = await (proveedor === 'gemini' ? conGemini : conOpenAI)(r.pedido, imagenes)
        const ext = hecha.tipo.includes('jpeg') ? 'jpg' : hecha.tipo.includes('webp') ? 'webp' : 'png'
        const path = `${demo}/r-${r.id}.${ext}`
        const sube = await db.storage.from('demos').upload(path, hecha.datos, { contentType: hecha.tipo, upsert: true })
        if (sube.error) throw new Error(sube.error.message)
        await cambiar(db, demo, r.id, { estado: 'listo', path })
      } catch (e) {
        await cambiar(db, demo, r.id, { estado: 'error', error: e instanceof Error ? e.message : String(e) })
      }
    }),
  )
}

export const nombreProveedorRender = (p: ProveedorRender) => NOMBRE[p]
