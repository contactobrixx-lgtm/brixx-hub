// Media de la carpeta del cliente (0084/0085): la carta física, el logo, fotos de la marca o del local, PDFs.
// La suben los socios desde "Datos"; si la carpeta no tiene ninguna, el hub la busca solo en las redes del cliente:
// Instagram (API de Meta: foto de perfil y últimas publicaciones), su web (logo, og:image y fotos) y Google Maps
// (fotos del lugar, si hay clave). Se guarda en el bucket privado "clientes" y en prospectos.media, igual que la
// subida a mano, y la usan los agentes: la demo la toma como material y la carta lee la carta física actual.

import type Anthropic from 'npm:@anthropic-ai/sdk@1.8.0'
import { nombreCliente, type Contexto, type Fila } from './comun.ts'
import { fotosInstagram, metaConfigurado, usuarioInstagram } from '../asistente/meta.ts'
import { bajar, fotosDe, metas, urlSegura } from '../asistente/propiedades.ts'
import { claveGoogle } from '../asistente/lugares.ts'
import { textoError } from '../asistente/errores.ts'

export interface MediaCliente {
  path: string
  nombre: string
  tipo: 'imagen' | 'pdf'
  fecha: string
  /** De dónde salió: subida por un socio (sin origen) o encontrada por el hub */
  origen?: 'instagram' | 'web' | 'google'
}

const BUCKET = 'clientes'
const MAX_AUTOMATICA = 10
const TIPOS: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }

interface Candidata {
  url: string
  nombre: string
  origen: MediaCliente['origen']
}

/** Baja una imagen (jpeg/png/webp, de 6 KB a 6 MB) y la guarda en el bucket del cliente */
async function guardar(ctx: Contexto, prospectoId: string, c: Candidata, n: number): Promise<MediaCliente | null> {
  try {
    const r = await fetch(c.url, { signal: AbortSignal.timeout(12_000), headers: { 'user-agent': 'Mozilla/5.0 (compatible; brixx-hub/1.0)' } })
    const tipo = (r.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase()
    if (!r.ok || !TIPOS[tipo]) return null
    const datos = new Uint8Array(await r.arrayBuffer())
    if (datos.byteLength < 6_000 || datos.byteLength > 6_000_000) return null
    const path = `${prospectoId}/auto-${c.origen}-${Date.now()}-${n}.${TIPOS[tipo]}`
    const { error } = await ctx.db.storage.from(BUCKET).upload(path, datos, { contentType: tipo })
    if (error) return null
    return { path, nombre: c.nombre, tipo: 'imagen', fecha: new Date().toISOString(), origen: c.origen }
  } catch {
    return null
  }
}

/** Instagram: la foto de perfil (logo) y las últimas publicaciones */
async function deInstagram(p: Fila): Promise<Candidata[]> {
  const usuario = p.instagram ? usuarioInstagram(String(p.instagram)) : null
  if (!usuario || !metaConfigurado()) return []
  const f = await fotosInstagram(usuario, 6)
  return [
    ...(f.perfil ? [{ url: f.perfil, nombre: `Instagram · foto de perfil (@${usuario})`, origen: 'instagram' as const }] : []),
    ...f.publicaciones.map((x) => ({ url: x.url, nombre: `Instagram · publicación del ${x.fecha}`, origen: 'instagram' as const })),
  ]
}

/** La web: el logo (íconos de la página o una imagen "logo"), la imagen para compartir y algunas fotos */
async function deWeb(p: Fila): Promise<Candidata[]> {
  const base = p.web ? urlSegura(/^https?:\/\//i.test(String(p.web)) ? String(p.web) : `https://${p.web}`) : null
  if (!base) return []
  const pagina = await bajar(base.toString())
  if (!pagina) return []
  const { html, url } = pagina
  const absoluta = (u?: string | null) => (u ? (urlSegura(u, url)?.toString() ?? null) : null)
  const icono = absoluta(
    /<link[^>]+rel=["'](?:apple-touch-icon(?:-precomposed)?|icon)["'][^>]*href=["']([^"']+\.(?:png|jpe?g|webp)[^"']*)["']/i.exec(html)?.[1],
  )
  const logo = absoluta(/<img[^>]+(?:src|data-src)=["']([^"']*logo[^"']*\.(?:png|jpe?g|webp)[^"']*)["']/i.exec(html)?.[1])
  const og = absoluta(metas(html, 'og:image')[0])
  const fotos = fotosDe(html, url)
    .filter((f) => f !== og)
    .slice(0, 3)
  const salida: Candidata[] = []
  const sumar = (u: string | null, nombre: string) => u && !salida.some((x) => x.url === u) && salida.push({ url: u, nombre, origen: 'web' })
  sumar(logo ?? icono, 'Web · logo')
  sumar(og, 'Web · imagen principal')
  fotos.forEach((f, i) => sumar(f, `Web · foto ${i + 1}`))
  return salida
}

const comparable = (t: string) =>
  t
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]/g, '')

/** Google Maps: las fotos del lugar (solo si el nombre del resultado coincide con el del cliente) */
async function deGoogle(p: Fila): Promise<Candidata[]> {
  const clave = claveGoogle()
  const nombre = nombreCliente(p)
  if (!clave || !nombre || nombre === 'Sin nombre') return []
  const r = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'X-Goog-Api-Key': clave, 'X-Goog-FieldMask': 'places.displayName,places.photos' },
    body: JSON.stringify({ textQuery: [nombre, p.rubro].filter(Boolean).join(' '), languageCode: 'es', maxResultCount: 3 }),
    signal: AbortSignal.timeout(10_000),
  })
  const j = await r.json().catch(() => null)
  const buscado = comparable(nombre)
  const lugar = ((j?.places ?? []) as { displayName?: { text?: string }; photos?: { name: string }[] }[]).find((l) => {
    const n = comparable(l.displayName?.text ?? '')
    return n && (n.includes(buscado) || buscado.includes(n))
  })
  const fotos = (lugar?.photos ?? []).slice(0, 3)
  const urls = await Promise.all(
    fotos.map(async (f) => {
      const m = await fetch(`https://places.googleapis.com/v1/${f.name}/media?maxWidthPx=1600&skipHttpRedirect=true&key=${clave}`, {
        signal: AbortSignal.timeout(10_000),
      })
        .then((x) => x.json())
        .catch(() => null)
      return (m?.photoUri as string | undefined) ?? null
    }),
  )
  return urls.filter((u): u is string => !!u).map((url, i) => ({ url, nombre: `Google Maps · foto ${i + 1}`, origen: 'google' as const }))
}

/**
 * Busca media del cliente en sus redes y la suma a la carpeta. Si ya tiene media subida, no hace nada (salvo `forzar`).
 * Marca `media_buscada` al empezar, así no se busca dos veces a la vez ni cada vez que se abre la carpeta.
 * Devuelve la media de la carpeta como queda y los avisos de lo que no se pudo leer.
 */
export async function buscarMedia(ctx: Contexto, prospectoId: string, o: { forzar?: boolean } = {}): Promise<{ media: MediaCliente[]; avisos: string[] }> {
  const { data: p } = await ctx.db.from('prospectos').select('id, nombre, empresa, rubro, instagram, web, media').eq('id', prospectoId).maybeSingle()
  if (!p) return { media: [], avisos: ['No encontré la carpeta.'] }
  const previa = ((p.media ?? []) as MediaCliente[]).filter((m) => m && m.path)
  if (previa.length && !o.forzar) return { media: previa, avisos: [] }
  await ctx.db.from('prospectos').update({ media_buscada: new Date().toISOString() }).eq('id', prospectoId)

  const avisos: string[] = []
  const fuente = async (nombre: string, f: () => Promise<Candidata[]>) => {
    try {
      return await f()
    } catch (e) {
      avisos.push(`${nombre}: ${textoError(e)}`)
      return []
    }
  }
  const [ig, web, google] = await Promise.all([
    fuente('Instagram', () => deInstagram(p)),
    fuente('Web', () => deWeb(p)),
    fuente('Google Maps', () => deGoogle(p)),
  ])
  // Una de cada fuente primero (logo de Instagram, logo de la web, foto del lugar…), después el resto
  const orden: Candidata[] = []
  for (let i = 0; orden.length < 30 && (i < ig.length || i < web.length || i < google.length); i++)
    for (const lista of [ig, web, google]) if (lista[i]) orden.push(lista[i])
  const yaEstan = new Set(previa.map((m) => m.nombre))
  const candidatas = orden.filter((c) => !yaEstan.has(c.nombre)).slice(0, MAX_AUTOMATICA + 4)

  const nuevas: MediaCliente[] = []
  for (const [n, c] of candidatas.entries()) {
    if (nuevas.length >= MAX_AUTOMATICA) break
    const m = await guardar(ctx, prospectoId, c, n)
    if (m) nuevas.push(m)
  }
  if (!nuevas.length) return { media: previa, avisos }
  // Se relee antes de guardar: un socio pudo subir algo mientras tanto
  const { data: ahora } = await ctx.db.from('prospectos').select('media').eq('id', prospectoId).maybeSingle()
  const media = [...((ahora?.media ?? []) as MediaCliente[]), ...nuevas]
  await ctx.db.from('prospectos').update({ media }).eq('id', prospectoId)
  return { media, avisos }
}

/** La media de la carpeta; si está vacía y nunca se buscó, la busca primero (para los agentes) */
export async function mediaDelCliente(ctx: Contexto, prospectoId: string): Promise<MediaCliente[]> {
  const { data: p } = await ctx.db.from('prospectos').select('media, media_buscada').eq('id', prospectoId).maybeSingle()
  const media = ((p?.media ?? []) as MediaCliente[]).filter((m) => m && m.path)
  if (media.length || p?.media_buscada) return media
  return (await buscarMedia(ctx, prospectoId)).media
}

/** Link firmado (1 h) de un archivo de la media, para que Claude lo vea o para copiarlo */
export async function urlMedia(ctx: Contexto, path: string): Promise<string | null> {
  const { data } = await ctx.db.storage.from(BUCKET).createSignedUrl(path, 3600)
  return data?.signedUrl ?? null
}

/**
 * Los bloques para que Claude vea la media del cliente (imágenes y PDFs), con su nombre. `soloImagenes` para los
 * pedidos que no aceptan documentos. Hasta `max` archivos.
 */
export async function bloquesMedia(
  ctx: Contexto,
  media: MediaCliente[],
  o: { max?: number; soloImagenes?: boolean } = {},
): Promise<Anthropic.Beta.BetaContentBlockParam[]> {
  const elegidos = media.filter((m) => !o.soloImagenes || m.tipo === 'imagen').slice(0, o.max ?? 10)
  const bloques: Anthropic.Beta.BetaContentBlockParam[] = []
  for (const m of elegidos) {
    const url = await urlMedia(ctx, m.path)
    if (!url) continue
    bloques.push({
      type: 'text',
      text: `${m.nombre}${m.origen ? ` (sacada de ${m.origen === 'google' ? 'Google Maps' : m.origen === 'web' ? 'su web' : 'su Instagram'})` : ' (la subió un socio)'}:`,
    })
    bloques.push(m.tipo === 'pdf' ? { type: 'document', source: { type: 'url', url } } : { type: 'image', source: { type: 'url', url } })
  }
  return bloques
}

/**
 * Copia las imágenes de la media del cliente al bucket público "demos" como material de una demo
 * ({demo}/m-cliente-N.ext). Devuelve el material nuevo (sin PDFs).
 */
export async function mediaComoMaterial(ctx: Contexto, demoId: string, media: MediaCliente[], max = 8): Promise<{ path: string; nombre: string }[]> {
  const salida: { path: string; nombre: string }[] = []
  for (const [i, m] of media
    .filter((x) => x.tipo === 'imagen')
    .slice(0, max)
    .entries()) {
    try {
      const { data } = await ctx.db.storage.from(BUCKET).download(m.path)
      if (!data) continue
      const ext = m.path.split('.').pop() ?? 'jpg'
      const path = `${demoId}/m-cliente-${i}-${Date.now()}.${ext}`
      const { error } = await ctx.db.storage.from('demos').upload(path, data, { contentType: data.type || 'image/jpeg' })
      if (!error) salida.push({ path, nombre: m.nombre })
    } catch {
      // sigue con la próxima
    }
  }
  return salida
}
