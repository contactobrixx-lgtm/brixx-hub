// Publicaciones automáticas en el Instagram de brixx (sección "Redes" del hub, tabla redes_publicaciones, 0103).
// Un socio arma la publicación (una foto, un carrusel de hasta 10 o un reel, con su texto) o aprueba un post propuesto
// del panel, y la programa; cuando llega la hora,
// el "tic" (programador de la base cada 15 min y el hub al abrirse) la sube con la API de publicación de contenido de
// Instagram: crea el contenedor (o uno por foto + el carrusel), espera que Meta lo procese y lo publica.
// Nunca publica algo que un socio no programó. Necesita el permiso instagram_content_publish en META_ACCESS_TOKEN.

import { cuentaPropia, metaConfigurado, usuarioInstagram, VERSION } from '../asistente/meta.ts'
import { textoError } from '../asistente/errores.ts'
import { type Contexto, MODELO_RAPIDO, pensarJSON } from './comun.ts'

const BASE = () => `https://graph.facebook.com/${VERSION()}`
const TOKEN = () => Deno.env.get('META_ACCESS_TOKEN') ?? ''
const URL_SUPABASE = Deno.env.get('SUPABASE_URL') ?? ''
const HUB_URL = (Deno.env.get('HUB_URL') ?? 'https://brixx-hub.vercel.app').replace(/\/$/, '')
/** Una ruta del bucket público "redes" o, si empieza con "/", un archivo del sitio (los posts propuestos del panel) */
export const urlRedes = (path: string) =>
  path.startsWith('/')
    ? `${HUB_URL}${path.split('/').map(encodeURIComponent).join('/')}`
    : `${URL_SUPABASE}/storage/v1/object/public/redes/${path.split('/').map(encodeURIComponent).join('/')}`
const esVideo = (path: string) => /\.(mp4|mov)$/i.test(path)

/** Una pieza de un cliente, en el bucket público "contenido" */
const urlContenido = (path: string) => `${URL_SUPABASE}/storage/v1/object/public/contenido/${path.split('/').map(encodeURIComponent).join('/')}`

interface Publicacion {
  id: string
  imagenes: { path: string }[]
  caption: string
  estado: string
  programada_para: string | null
}

async function graph(ruta: string, params?: Record<string, string>): Promise<Record<string, unknown>> {
  const r = await fetch(`${BASE()}/${ruta}`, {
    method: params ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${TOKEN()}`, ...(params ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) },
    body: params ? new URLSearchParams(params) : undefined,
    signal: AbortSignal.timeout(30_000),
  })
  const j = (await r.json().catch(() => null)) as Record<string, unknown> | null
  if (!r.ok || !j) {
    const err = (j?.error ?? {}) as { message?: string; error_user_msg?: string; code?: number }
    const msg = err.error_user_msg || err.message || `error ${r.status}`
    if (err.code === 10 || err.code === 200 || /permission/i.test(msg))
      throw new Error(`Meta no deja publicar con este token: falta el permiso instagram_content_publish (${msg}).`)
    throw new Error(`Instagram respondió: ${msg}`)
  }
  return j
}

/** Espera a que Meta termine de procesar un contenedor (las fotos suelen estar al instante) */
async function esperarListo(id: string, video = false) {
  const que = video ? 'el video' : 'la imagen'
  for (let i = 0; i < (video ? 40 : 15); i++) {
    const s = await graph(`${id}?fields=status_code,status`)
    if (s.status_code === 'FINISHED') return
    if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') throw new Error(`Instagram no pudo procesar ${que} (${s.status ?? s.status_code}).`)
    await new Promise((r) => setTimeout(r, video ? 3000 : 2000))
  }
  throw new Error(`Instagram tardó demasiado en procesar ${que}.`)
}

/** Sube a Instagram y devuelve el id y el link de la publicación */
async function subir(p: Pick<Publicacion, 'imagenes' | 'caption'>, ig: string, url = urlRedes): Promise<{ id: string; permalink: string | null }> {
  const fotos = p.imagenes.slice(0, 10)
  if (!fotos.length) throw new Error('La publicación no tiene imagen.')
  const caption = p.caption.slice(0, 2200)
  let contenedor: string
  const reel = fotos.find((f) => esVideo(f.path))
  if (reel) {
    // Reel: el video y, si hay, la primera imagen como portada
    const portada = fotos.find((f) => !esVideo(f.path))
    contenedor = String(
      (await graph(`${ig}/media`, {
        media_type: 'REELS',
        video_url: url(reel.path),
        caption,
        share_to_feed: 'true',
        ...(portada ? { cover_url: url(portada.path) } : {}),
      })).id,
    )
    await esperarListo(contenedor, true)
  } else if (fotos.length === 1) {
    contenedor = String((await graph(`${ig}/media`, { image_url: url(fotos[0].path), caption })).id)
  } else {
    const hijos: string[] = []
    for (const f of fotos) hijos.push(String((await graph(`${ig}/media`, { image_url: url(f.path), is_carousel_item: 'true' })).id))
    for (const h of hijos) await esperarListo(h)
    contenedor = String((await graph(`${ig}/media`, { media_type: 'CAROUSEL', children: hijos.join(','), caption })).id)
  }
  if (!reel) await esperarListo(contenedor)
  const id = String((await graph(`${ig}/media_publish`, { creation_id: contenedor })).id)
  const permalink = await graph(`${id}?fields=permalink`)
    .then((j) => (typeof j.permalink === 'string' ? j.permalink : null))
    .catch(() => null)
  return { id, permalink }
}

interface CuentaIg {
  id: string
  username: string
}

/** Las cuentas de Instagram que maneja el token: la de brixx y las que compartieron los clientes */
async function cuentasIg(): Promise<CuentaIg[]> {
  const r: CuentaIg[] = []
  let desde = ''
  for (let i = 0; i < 10; i++) {
    const j = await graph(`me/accounts?fields=instagram_business_account{id,username}&limit=100${desde}`)
    for (const p of (j.data ?? []) as { instagram_business_account?: CuentaIg }[]) if (p.instagram_business_account) r.push(p.instagram_business_account)
    const sigue = (j.paging as { next?: string; cursors?: { after?: string } } | undefined) ?? {}
    if (!sigue.next || !sigue.cursors?.after) break
    desde = `&after=${encodeURIComponent(sigue.cursors.after)}`
  }
  return r
}

/**
 * La cuenta de brixx para publicar. `cuentaPropia` toma la primera que ve el token: cuando también están las de los
 * clientes podría ser la de otro, así que ahí hace falta decir cuál es la de brixx.
 */
async function cuentaBrixx(): Promise<string> {
  if (Deno.env.get('META_IG_USER_ID')) return await cuentaPropia()
  const todas = await cuentasIg()
  if (todas.length > 1)
    throw new Error(
      `Hay varias cuentas de Instagram conectadas. Para no publicar en la equivocada, cargá en Supabase el secret META_IG_USER_ID con el número de la de brixx: ${todas.map((c) => `@${c.username} = ${c.id}`).join(', ')}.`,
    )
  return await cuentaPropia()
}

/** Publica una (si sigue en un estado que se puede publicar). `ahora`: a pedido de un socio, sin esperar la hora. */
export async function publicarUna(ctx: Contexto, id: string, ahora: boolean): Promise<{ estado: string; permalink?: string | null; error?: string }> {
  if (!metaConfigurado()) throw new Error('Falta conectar la API de Meta (secret META_ACCESS_TOKEN).')
  // Se la queda antes de publicar, así dos avisos juntos no la suben dos veces
  let q = ctx.db
    .from('redes_publicaciones')
    .update({ estado: 'publicando', error: null })
    .eq('id', id)
  q = ahora ? q.in('estado', ['borrador', 'programada', 'error']) : q.eq('estado', 'programada').lte('programada_para', new Date().toISOString())
  const { data } = await q.select('id, imagenes, caption, estado, programada_para')
  const p = data?.[0] as Publicacion | undefined
  if (!p) return { estado: 'sin_cambios' }
  try {
    const r = await subir(p, await cuentaBrixx())
    await ctx.db
      .from('redes_publicaciones')
      .update({ estado: 'publicada', ig_media_id: r.id, permalink: r.permalink, publicada_at: new Date().toISOString(), error: null })
      .eq('id', id)
    return { estado: 'publicada', permalink: r.permalink }
  } catch (e) {
    const error = textoError(e)
    await ctx.db.from('redes_publicaciones').update({ estado: 'error', error }).eq('id', id)
    return { estado: 'error', error }
  }
}

/** Las programadas que ya llegaron a su hora (si la llave general está prendida) */
export async function publicacionesVencidas(ctx: Contexto): Promise<string[]> {
  if (!metaConfigurado()) return []
  const { data: aj } = await ctx.db.from('ajustes').select('redes_autopublicar').limit(1).maybeSingle()
  if (aj && aj.redes_autopublicar === false) return []
  // Una que quedó "publicando" más de 15 min se cortó: no se reintenta sola, para no publicarla dos veces
  await ctx.db
    .from('redes_publicaciones')
    .update({ estado: 'error', error: 'Se cortó mientras se publicaba. Fijate en Instagram si salió antes de volver a intentar.' })
    .eq('estado', 'publicando')
    .lt('updated_at', new Date(Date.now() - 15 * 60_000).toISOString())
  const { data } = await ctx.db
    .from('redes_publicaciones')
    .select('id')
    .eq('estado', 'programada')
    .lte('programada_para', new Date().toISOString())
    .order('programada_para')
    .limit(5)
  return (data ?? []).map((d) => String(d.id))
}

export async function publicarVencidas(ctx: Contexto, ids: string[]) {
  for (const id of ids) await publicarUna(ctx, id, false)
}

/** Si la cuenta de brixx está conectada y el token puede publicar (y cuánto le queda del tope de 24 h) */
export async function estadoRedes(): Promise<{ meta: boolean; usuario: string | null; puede: boolean; usadas: number | null; tope: number | null; error: string | null }> {
  if (!metaConfigurado()) return { meta: false, usuario: null, puede: false, usadas: null, tope: null, error: 'Falta conectar la API de Meta.' }
  try {
    const ig = await cuentaBrixx()
    const yo = await graph(`${ig}?fields=username`)
    try {
      const lim = await graph(`${ig}/content_publishing_limit?fields=quota_usage,config`)
      const d = ((lim.data as Record<string, unknown>[] | undefined) ?? [])[0] ?? {}
      const cfg = (d.config ?? {}) as { quota_total?: number }
      return { meta: true, usuario: String(yo.username ?? ''), puede: true, usadas: Number(d.quota_usage ?? 0), tope: cfg.quota_total ?? 50, error: null }
    } catch (e) {
      return { meta: true, usuario: String(yo.username ?? ''), puede: false, usadas: null, tope: null, error: textoError(e) }
    }
  } catch (e) {
    return { meta: true, usuario: null, puede: false, usadas: null, tope: null, error: textoError(e) }
  }
}

// ---- Contenido de clientes (0105, contenido_publicaciones) ----

/** Busca el Instagram del cliente entre las cuentas que compartió con brixx y lo deja conectado */
export async function conectarPanel(ctx: Contexto, panelId: string): Promise<{ usuario: string }> {
  if (!metaConfigurado()) throw new Error('Falta conectar la API de Meta (secret META_ACCESS_TOKEN).')
  const { data: p } = await ctx.db.from('paneles_redes').select('id, propio, instagram, prospecto_id').eq('id', panelId).maybeSingle()
  if (!p || p.propio) throw new Error('No encontré ese panel.')
  let texto = p.instagram as string | null
  if (!texto && p.prospecto_id) {
    const { data: c } = await ctx.db.from('prospectos').select('instagram').eq('id', p.prospecto_id).maybeSingle()
    texto = (c?.instagram as string | null) ?? null
  }
  const usuario = texto ? usuarioInstagram(texto) : null
  if (!usuario) throw new Error('A la carpeta del cliente le falta su Instagram.')
  const cuenta = (await cuentasIg()).find((c) => c.username?.toLowerCase() === usuario)
  if (!cuenta) {
    await ctx.db.from('paneles_redes').update({ ig_user_id: null, publicar_solo: false }).eq('id', panelId)
    throw new Error(`@${usuario} todavía no está compartida con brixx en Meta. Tiene que ser una cuenta de empresa o creador, unida a una página de Facebook asignada al usuario del sistema de brixx.`)
  }
  await ctx.db.from('paneles_redes').update({ ig_user_id: cuenta.id }).eq('id', panelId)
  return { usuario }
}

/** Publica una pieza aprobada por el cliente. `ahora`: a pedido de un socio, sin esperar la hora. */
export async function publicarContenido(ctx: Contexto, id: string, ahora: boolean): Promise<{ estado: string; permalink?: string | null; error?: string }> {
  const { data: previa } = await ctx.db.from('contenido_publicaciones').select('panel_id').eq('id', id).maybeSingle()
  if (!previa) throw new Error('No encontré esa publicación.')
  const { data: panel } = await ctx.db.from('paneles_redes').select('ig_user_id').eq('id', previa.panel_id).maybeSingle()
  if (!panel?.ig_user_id) throw new Error('El Instagram de este cliente no está conectado.')
  // Se la queda antes de publicar, así dos avisos juntos no la suben dos veces. Solo lo aprobado por el cliente.
  let q = ctx.db.from('contenido_publicaciones').update({ estado: 'publicando', error: null }).eq('id', id)
  q = ahora ? q.in('estado', ['aprobada', 'error']) : q.eq('estado', 'aprobada').lte('fecha', new Date().toISOString())
  const { data } = await q.select('medios, caption')
  const x = data?.[0] as { medios: { path: string }[]; caption: string } | undefined
  if (!x) return { estado: 'sin_cambios' }
  try {
    const r = await subir({ imagenes: x.medios, caption: x.caption }, String(panel.ig_user_id), urlContenido)
    await ctx.db
      .from('contenido_publicaciones')
      .update({ estado: 'publicada', ig_media_id: r.id, permalink: r.permalink, publicada_at: new Date().toISOString() })
      .eq('id', id)
    return { estado: 'publicada', permalink: r.permalink }
  } catch (e) {
    const error = textoError(e)
    await ctx.db.from('contenido_publicaciones').update({ estado: 'error', error }).eq('id', id)
    return { estado: 'error', error }
  }
}

/**
 * Las aprobadas que llegaron a su hora, de los clientes con la cuenta conectada y "Publicar solo" prendido. Las que se
 * pasaron más de 6 h no salen solas: si se prende la llave tarde, no se publica todo lo atrasado junto.
 */
export async function contenidoVencido(ctx: Contexto): Promise<string[]> {
  if (!metaConfigurado()) return []
  await ctx.db
    .from('contenido_publicaciones')
    .update({ estado: 'error', error: 'Se cortó mientras se publicaba. Fijate en Instagram si salió antes de volver a intentar.' })
    .eq('estado', 'publicando')
    .lt('updated_at', new Date(Date.now() - 15 * 60_000).toISOString())
  const { data } = await ctx.db
    .from('contenido_publicaciones')
    .select('id, paneles_redes!inner(publicar_solo, ig_user_id)')
    .eq('estado', 'aprobada')
    .eq('paneles_redes.publicar_solo', true)
    .not('paneles_redes.ig_user_id', 'is', null)
    .lte('fecha', new Date().toISOString())
    .gte('fecha', new Date(Date.now() - 6 * 3600_000).toISOString())
    .order('fecha')
    .limit(5)
  return (data ?? []).map((d) => String(d.id))
}

export async function publicarContenidos(ctx: Contexto, ids: string[]) {
  for (const id of ids) await publicarContenido(ctx, id, false).catch((e) => console.error('contenido', id, e))
}

const ESQUEMA_TEXTO = {
  type: 'object',
  additionalProperties: false,
  required: ['caption', 'hashtags'],
  properties: { caption: { type: 'string' }, hashtags: { type: 'array', items: { type: 'string' } } },
}

/** Claude escribe el texto de la publicación con la voz de brixx (mirando la foto si hay) */
export async function textoPublicacion(ctx: Contexto, idea: string, imagen: string | null, cliente?: { nombre: string; sobre: string }): Promise<string> {
  const pedido = [
    ...(imagen ? [{ type: 'image' as const, source: { type: 'url' as const, url: (cliente ? urlContenido : urlRedes)(imagen) } }] : []),
    {
      type: 'text' as const,
      text: `${cliente ? `<marca>${cliente.nombre}\n${cliente.sobre.slice(0, 1500)}</marca>\n` : ''}<idea>${idea.slice(0, 1500)}</idea>\nEscribí el texto de esta publicación para el Instagram de ${cliente?.nombre ?? 'brixx'}${imagen ? ', mirando la imagen' : ''}.`,
    },
  ]
  const r = await pensarJSON<{ caption: string; hashtags: string[] }>(ctx, {
    modelo: MODELO_RAPIDO,
    sistema: cliente
      ? `Sos quien maneja el Instagram de ${cliente.nombre}. Escribís en español rioplatense, con voseo, con la voz de esa marca \
y para sus clientes, claro y cercano. Estructura: una primera línea gancho que frene el scroll (pregunta o dato), 2 a 4 líneas \
cortas con lo que gana quien lee, y un llamado a la acción. Máximo 900 caracteres, emojis con moderación (0 a 3). Usá solo lo \
que dicen la marca, la idea y la imagen: no inventes precios, promociones, datos ni resultados. hashtags: 5 a 8, sin el #, en \
minúscula, del rubro y de su zona si la sabés.`
      : `Sos quien maneja el Instagram de brixx, agencia de IA de Tucumán, Argentina. Escribís en español rioplatense, \
con voseo, cercano y claro, sin jerga técnica (los dueños de negocios no saben de IA). Estructura: una primera línea gancho \
que frene el scroll (pregunta o dato), 2 a 4 líneas cortas con el valor concreto para el dueño del negocio, y un llamado a la \
acción ("Escribinos por DM", "Link en la bio"). Máximo 900 caracteres, emojis con moderación (0 a 3), sin precios. \
hashtags: 5 a 8, sin el #, en minúscula, mezcla de nicho (automatización, ia para negocios) y local (tucumán).`,
    pedido,
    esquema: ESQUEMA_TEXTO,
    maxTokens: 1500,
    timeoutMs: 60_000,
  })
  const tags = (r.hashtags ?? [])
    .map((h) => String(h).replace(/[^\p{L}\p{N}_]/gu, '').toLowerCase())
    .filter(Boolean)
    .slice(0, 10)
    .map((h) => `#${h}`)
  return `${r.caption.trim()}${tags.length ? `\n\n${tags.join(' ')}` : ''}`
}
