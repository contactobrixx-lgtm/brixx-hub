// Identidad de una tienda personalizada (0101):
//   · identidadInstagram: el logo (la foto de perfil de su Instagram) y una foto del local para el fondo del perchero
//     (Claude mira sus últimas publicaciones y elige la que muestra el interior de la tienda; si ninguna, sin fondo).
//   · Prendas sin fondo: las fotos que vienen de su web (fondos de cemento, de pared, de piso) se pasan a fondo blanco
//     puro con IA de imágenes (Gemini u OpenAI), sin cambiar la prenda; en la página, el blanco que toca los bordes se
//     vuelve transparente (FotoColgada en TiendaUrbana). El estado va en cada plato: recorte = pendiente | procesando |
//     listo | error, y foto_original guarda la foto de antes.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import type Anthropic from 'npm:@anthropic-ai/sdk@1.8.0'
import { MODELO_RAPIDO, pensarJSON, type Contexto } from './comun.ts'
import { metaConfigurado, publicacionesInstagram, usuarioInstagram } from '../asistente/meta.ts'
import { clave, conGemini, conOpenAI } from './renders.ts'
import { urlCartas, type Plato } from './cartas.ts'

const TIPOS: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }

async function copiarImagen(db: SupabaseClient, url: string, base: string): Promise<string | null> {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(15_000) })
    const tipo = (r.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase()
    if (!r.ok || !TIPOS[tipo]) return null
    const datos = await r.blob()
    if (datos.size < 2000 || datos.size > 9_000_000) return null
    const path = `${base}.${TIPOS[tipo]}`
    const { error } = await db.storage.from('cartas').upload(path, datos, { contentType: tipo, upsert: true })
    return error ? null : path
  } catch {
    return null
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Logo y foto del local desde su Instagram
// ---------------------------------------------------------------------------------------------------------------

/** Lee su Instagram y guarda el logo y, si hay una foto del local, el fondo del perchero. No pisa lo subido a mano. */
export async function identidadInstagram(ctx: Contexto, id: string, o: { pisar?: boolean } = {}): Promise<{ logo: string | null; fondo: string | null; aviso?: string }> {
  const db = ctx.db
  const { data: c } = await db.from('cartas').select('instagram, logo, fondo').eq('id', id).single()
  const usuario = c?.instagram ? usuarioInstagram(String(c.instagram)) : null
  if (!usuario) return { logo: c?.logo ?? null, fondo: c?.fondo ?? null, aviso: 'La tienda no tiene Instagram cargado.' }
  if (!metaConfigurado()) return { logo: c?.logo ?? null, fondo: c?.fondo ?? null, aviso: 'La lectura de Instagram no está disponible (falta la API de Meta).' }
  const ig = await publicacionesInstagram(usuario, 12)
  const sello = Date.now().toString(36)
  const manual = (p: unknown) => typeof p === 'string' && p.includes('/real-')

  let logo = (c?.logo as string | null) ?? null
  if (ig.perfil && (o.pisar || !logo || !manual(logo))) logo = (await copiarImagen(db, ig.perfil, `${id}/logo-${sello}`)) ?? logo

  let fondo = (c?.fondo as string | null) ?? null
  if (o.pisar || !fondo || !manual(fondo)) {
    // Sus publicaciones (hasta 9) y Claude elige la que muestra el local por dentro
    const copias = (
      await Promise.all(ig.publicaciones.slice(0, 9).map((x, i) => (x.imagen ? copiarImagen(db, x.imagen, `${id}/igf-${sello}-${i}`) : Promise.resolve(null))))
    ).filter((x): x is string => !!x)
    if (copias.length) {
      const bloques: Anthropic.Beta.BetaContentBlockParam[] = copias.flatMap((path, i) => [
        { type: 'text' as const, text: `Foto ${i}` },
        { type: 'image' as const, source: { type: 'url' as const, url: urlCartas(path) } },
      ])
      const r = await pensarJSON<{ foto: number; por_que: string }>(ctx, {
        modelo: MODELO_RAPIDO,
        sistema:
          'Elegís el fondo para el perchero de la tienda online de una marca de ropa: una foto de SU LOCAL por dentro (percheros, estantes, ' +
          'probadores, mostrador, el salón), amplia y sin personas en primer plano. No sirven: fotos de un producto solo, de una persona posando, ' +
          'flyers con texto, exteriores o la calle. Si ninguna sirve, devolvé -1.',
        pedido: [...bloques, { type: 'text', text: 'Devolvé el número de la foto (o -1) y por qué, en pocas palabras.' }],
        esquema: {
          type: 'object',
          additionalProperties: false,
          required: ['foto', 'por_que'],
          properties: { foto: { type: 'integer' }, por_que: { type: 'string' } },
        },
        maxTokens: 300,
        timeoutMs: 60_000,
      })
      const elegida = Number.isInteger(r.foto) && r.foto >= 0 && r.foto < copias.length ? copias[r.foto] : null
      // Las que no se usan se borran
      const sobran = copias.filter((x) => x !== elegida)
      if (sobran.length) await db.storage.from('cartas').remove(sobran)
      if (elegida) fondo = elegida
    }
  }
  await db.from('cartas').update({ logo, fondo }).eq('id', id)
  return { logo, fondo }
}

// ---------------------------------------------------------------------------------------------------------------
// Prendas sin fondo
// ---------------------------------------------------------------------------------------------------------------

export const recorteDisponible = () => Boolean(clave('gemini') || clave('openai'))

const PEDIDO_TRANSPARENTE =
  'Product cutout for an online store. Keep the product EXACTLY as it is in the photo: the same shape, proportions, colors, fabric, ' +
  'texture, prints, logos, text and the same angle. Do not redraw, improve, rotate or complete it. Remove everything that is not the product ' +
  '(background, wall, floor, hanger, hands, mannequin, props, other items) and leave the product alone, whole and centered, on a fully ' +
  'transparent background, with clean natural edges, no shadow and no halo. Output only the image.'

const PEDIDO_RECORTE =
  'Product cutout for an online store. Keep the product EXACTLY as it is in the photo: the same shape, proportions, colors, fabric, ' +
  'texture, prints, logos, text and the same angle. Do not redraw, improve, rotate or complete it. Remove everything that is not the product ' +
  '(background, wall, floor, hanger, hands, mannequin, props, other items) and place the product alone, whole and centered, with some margin ' +
  'around it, on a pure flat white background (#FFFFFF), with no shadow, no reflection and no gradient. Output only the image.'

/** Los que se pueden pasar a fondo blanco: los de su web (o fotos subidas) que no son muestras ni están hechos */
const candidato = (p: Plato) => p.foto?.estado === 'listo' && !!p.foto.path && p.foto.real === true && p.origen !== 'muestra' && p.recorte !== 'listo'

/** Marca para recortar (todos los que faltan, o los que se pidan) y devuelve cuántos quedaron en cola */
export async function pedirRecortes(db: SupabaseClient, id: string, ids?: string[]): Promise<number> {
  const { data: c } = await db.from('cartas').select('platos, tipo').eq('id', id).single()
  if (c?.tipo !== 'tienda') throw new Error('Sacar el fondo es para las tiendas.')
  let n = 0
  const platos = ((c.platos ?? []) as Plato[]).map((p) => {
    if (candidato(p) && (!ids || ids.includes(p.id)) && p.recorte !== 'procesando') {
      n++
      return { ...p, recorte: 'pendiente' as const, recorte_error: null }
    }
    return p
  })
  await db.from('cartas').update({ platos }).eq('id', id)
  return n
}

const VENCE_MS = 4 * 60_000

/**
 * Procesa la cola de una tienda (de a 4 en paralelo), guardando cada resultado apenas está (de a uno, para no pisar
 * cambios). Lo procesando hace más de 4 minutos se toma de nuevo (se cortó).
 */
export async function procesarRecortes(db: SupabaseClient, id: string, hasta = Date.now() + 330_000) {
  const { data: c } = await db.from('cartas').select('platos').eq('id', id).single()
  const ahora = Date.now()
  const cola = ((c?.platos ?? []) as Plato[]).filter(
    (p) => p.recorte === 'pendiente' || (p.recorte === 'procesando' && ahora - new Date(p.recorte_desde ?? 0).getTime() > VENCE_MS),
  )
  if (!cola.length) return
  // OpenAI primero: devuelve el PNG con fondo transparente de verdad (las prendas claras no pierden bordes); Gemini
  // lo deja en blanco puro y la tienda lo vuelve transparente
  const usar = clave('openai') ? 'openai' : clave('gemini') ? 'gemini' : null
  if (!usar) throw new Error('Falta cargar la clave de Gemini (GEMINI_API_KEY) o de OpenAI (OPENAI_API_KEY) en Supabase para sacar los fondos.')

  // Un solo guardado a la vez: cada uno relee la carta y cambia solo su plato
  let fila = Promise.resolve()
  const guardar = (platoId: string, cambio: (p: Plato) => Partial<Plato>) =>
    (fila = fila.then(async () => {
      const { data: x } = await db.from('cartas').select('platos').eq('id', id).single()
      const platos = ((x?.platos ?? []) as Plato[]).map((p) => (p.id === platoId ? { ...p, ...cambio(p) } : p))
      await db.from('cartas').update({ platos }).eq('id', id)
    }))

  const marca = new Date().toISOString()
  for (const p of cola) await guardar(p.id, () => ({ recorte: 'procesando', recorte_desde: marca }))

  let i = 0
  await Promise.all(
    Array.from({ length: Math.min(4, cola.length) }, async () => {
      while (i < cola.length && Date.now() < hasta) {
        const p = cola[i++]
        try {
          const r = await fetch(urlCartas(p.foto!.path!), { signal: AbortSignal.timeout(20_000) })
          if (!r.ok) throw new Error(`no se pudo leer la foto (${r.status})`)
          const imagen = { datos: new Uint8Array(await r.arrayBuffer()), tipo: (r.headers.get('content-type') ?? 'image/jpeg').split(';')[0] }
          const sale =
            usar === 'gemini'
              ? await conGemini(PEDIDO_RECORTE, [imagen], {
                  modelo: Deno.env.get('GEMINI_MODELO_RECORTE')?.trim() || 'gemini-2.5-flash-image',
                  aspecto: '3:4',
                  tamano: null,
                })
              : await conOpenAI(PEDIDO_TRANSPARENTE, [imagen], { medida: '1024x1536', transparente: true, calidad: 'medium' }).catch(() =>
                  // si el modelo no acepta fondo transparente, en blanco puro
                  conOpenAI(PEDIDO_RECORTE, [imagen], { medida: '1024x1536', calidad: 'medium' }),
                )
          const ext = TIPOS[sale.tipo] ?? 'png'
          const path = `${id}/sinfondo-${p.id}-${Date.now().toString(36)}.${ext}`
          const sube = await db.storage.from('cartas').upload(path, sale.datos, {
            contentType: sale.tipo,
            upsert: true,
          })
          if (sube.error) throw new Error(sube.error.message)
          await guardar(p.id, (q) => ({
            recorte: 'listo',
            recorte_error: null,
            foto_original: q.foto_original ?? q.foto?.path ?? null,
            foto: { ...(q.foto ?? { estado: 'listo' }), estado: 'listo', path, real: true, creado: new Date().toISOString() },
          }))
        } catch (e) {
          await guardar(p.id, () => ({ recorte: 'error', recorte_error: (e instanceof Error ? e.message : String(e)).slice(0, 300) }))
        }
      }
    }),
  )
  // Lo que no llegó a hacerse por tiempo vuelve a la cola
  const faltan = cola.slice(i)
  for (const p of faltan) await guardar(p.id, () => ({ recorte: 'pendiente' }))
  await fila
}

/** Volver a la foto de antes de sacarle el fondo */
export async function deshacerRecorte(db: SupabaseClient, id: string, platoId: string) {
  const { data: c } = await db.from('cartas').select('platos').eq('id', id).single()
  let borrar: string | null = null
  const platos = ((c?.platos ?? []) as Plato[]).map((p) => {
    if (p.id !== platoId || !p.foto_original) return p
    borrar = p.foto?.path ?? null
    return { ...p, foto: { ...(p.foto ?? { estado: 'listo' }), estado: 'listo' as const, path: p.foto_original }, foto_original: null, recorte: null, recorte_error: null }
  })
  await db.from('cartas').update({ platos }).eq('id', id)
  if (borrar && String(borrar).startsWith(`${id}/sinfondo-`)) await db.storage.from('cartas').remove([borrar])
  return platos
}
