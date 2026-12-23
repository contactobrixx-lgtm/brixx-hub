import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useTabla } from '../../lib/useTabla'
import { llamar } from '../agentes/useAgentes'
import type { ConfigPanelRedes, EstadoContenido, PanelContenido, PiezaContenido } from '../../types/db'
import { prepararArchivo } from '../demos/archivos'
import { prepararFotoInstagram } from './useRedes'

/**
 * Contenido de clientes (0106, herramienta "Estudio de contenido con IA"): brixx carga las piezas de cada cliente y él
 * las aprueba, pide un cambio o propone una idea desde su link (/redes/:token), sin iniciar sesión.
 */
const BUCKET = 'contenido'
const TZ = 'America/Argentina/Buenos_Aires'
const TOPE_VIDEO = 50 * 1024 * 1024

export const esVideo = (path: string) => /\.mp4$/i.test(path)
export const urlContenido = (path: string) => (path.startsWith('/') ? path : supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl)
export const tapaDe = (p: Pick<PiezaContenido, 'medios'>) => p.medios.find((m) => !esVideo(m.path))?.path ?? null
export const formatoDe = (p: Pick<PiezaContenido, 'medios'>) => (p.medios.some((m) => esVideo(m.path)) ? 'Reel' : p.medios.length > 1 ? 'Carrusel' : 'Post')

/** Día y hora en Argentina, abra quien abra el link */
export function diaHora(iso: string) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  const p = Object.fromEntries(f.formatToParts(new Date(iso)).map((x) => [x.type, x.value]))
  return { date: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour}:${p.minute}` }
}

// ---- El link del cliente (sin sesión) ----

export type PiezaPublica = Pick<PiezaContenido, 'id' | 'titulo' | 'medios' | 'caption' | 'fecha' | 'estado' | 'pedido' | 'permalink' | 'publicada_at'> & { version: string }
export interface ContenidoPublico {
  marca: string
  instagram: string | null
  piezas: PiezaPublica[]
}
export type RespuestaPieza = { estado?: EstadoContenido; fecha?: string; pedido?: string | null; error?: string }

export async function leerContenidoPublico(token: string): Promise<ContenidoPublico | null> {
  const { data, error } = await supabase.rpc('contenido_publico', { t: token })
  return error ? null : ((data as ContenidoPublico | null) ?? null)
}
const rpc = async <T,>(nombre: string, args: Record<string, unknown>): Promise<T | { error: string }> => {
  const { data, error } = await supabase.rpc(nombre, args)
  return error ? { error: 'No se pudo guardar. Revisá tu conexión y probá de nuevo.' } : (data as T)
}
export const responderPieza = (t: string, pieza: string, respuesta: string, texto: string, version: string | null) =>
  rpc<RespuestaPieza>('contenido_responder', { t, pieza, respuesta, texto, version }) as Promise<RespuestaPieza>
export const pedirIdea = (t: string, texto: string) => rpc<{ error?: string }>('contenido_pedir', { t, texto }) as Promise<{ error?: string }>

export const estadoEnPanel = (e: EstadoContenido) => (e === 'publicada' ? 'publicado' : e === 'aprobada' ? 'programado' : 'pendiente')

type Post = ConfigPanelRedes['posts'][number]
type ConfigCliente = Omit<ConfigPanelRedes, 'posts'> & { posts: (Post & { pieza?: string; pestado?: string; pedido?: string; hora?: string })[] }

/** El panel de una marca que todavía no se leyó de Instagram: lo mínimo para mostrarle su contenido */
const configBase = (c: ContenidoPublico): ConfigPanelRedes => ({
  brand: c.marca,
  handle: (c.instagram ?? '').replace(/^.*instagram\.com\//i, '').replace(/^@/, '').replace(/[/?].*$/, '') || c.marca,
  tagline: 'Tus publicaciones',
  key: 'contenido',
  colors: { ink: '#14161c', cream: '#f4f5f8', gold: '#5b6b8c', gold2: '#c9d1e2', goldd: '#3d4c6e', dark: '#14161c' },
  logo: '',
  hero_photo: '',
  posts: [],
  est: {},
  hooks: {},
})

/** Suma las piezas al panel como publicaciones propuestas (lo ya publicado que el panel leyó de Instagram no se repite) */
export function sumarContenido(config: ConfigPanelRedes | null, c: ContenidoPublico): ConfigCliente {
  const base = config ?? configBase(c)
  const links = new Set(base.posts.map((p) => p.link).filter(Boolean))
  const desde = Math.max(0, ...base.posts.map((p) => p.n))
  const piezas = c.piezas.filter((p) => p.estado !== 'idea' && p.medios.length && !(p.permalink && links.has(p.permalink)))
  const est = { ...base.est }
  const hooks = { ...base.hooks }
  const nuevos = piezas.map((p, i) => {
    const n = desde + i + 1
    est[n] = [0, 0, 0, '', '']
    hooks[n] = []
    const video = p.medios.find((m) => esVideo(m.path))
    const fotos = p.medios.filter((m) => !esVideo(m.path)).map((m) => urlContenido(m.path))
    const cuando = diaHora((p.estado === 'publicada' ? p.publicada_at : p.fecha) ?? p.fecha ?? new Date().toISOString())
    return {
      n,
      name: formatoDe(p),
      file: `publicacion-${cuando.date}.jpg`,
      hook: p.titulo || p.caption.split('\n')[0].slice(0, 120),
      caption: p.caption.replace(/(\s*#[\p{L}\p{N}_]+)+\s*$/u, '').trim(),
      tags: (/((?:\s*#[\p{L}\p{N}_]+)+)\s*$/u.exec(p.caption)?.[1] ?? '').trim(),
      img: fotos[0] ?? '',
      date: cuando.date,
      hora: cuando.hora,
      ...(video ? { video: urlContenido(video.path) } : fotos.length > 1 ? { slides: fotos } : {}),
      ...(p.estado === 'publicada' ? {} : { estado: estadoEnPanel(p.estado) as 'pendiente' | 'programado' }),
      pieza: p.id,
      pestado: p.estado,
      pedido: p.pedido ?? '',
    }
  })
  const tapa = nuevos.find((p) => p.img)?.img ?? ''
  return { ...base, logo: base.logo || tapa, hero_photo: base.hero_photo || tapa, est, hooks, posts: [...base.posts, ...nuevos] }
}

/** El panel de brixx como demostración: sus posts propuestos se aprueban de mentira */
export const comoDemo = (c: ConfigPanelRedes): ConfigCliente => ({
  ...c,
  posts: c.posts.map((p) => (p.estado === 'pendiente' ? { ...p, pieza: `demo-${p.n}`, pestado: 'propuesta', hora: '19:00' } : p)),
})

// ---- La pantalla de los socios ----

/** Los clientes con contenido (o con su panel armado) y cuántas piezas hay en cada estado */
export function usePanelesContenido() {
  const [paneles, setPaneles] = useState<(PanelContenido & { cuenta: Partial<Record<EstadoContenido, number>>; total: number })[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const recargar = useCallback(async () => {
    const [p, c] = await Promise.all([
      supabase
        .from('paneles_redes')
        .select('id, token, estado, instagram, ig_user_id, publicar_solo, prospecto_id, logo:config->>logo, prospectos(nombre, empresa, instagram, telefono)')
        .not('prospecto_id', 'is', null),
      supabase.from('contenido_publicaciones').select('panel_id, estado'),
    ])
    const e = p.error ?? c.error
    if (e) setError(e.message)
    else {
      setError(null)
      const por = new Map<string, Partial<Record<EstadoContenido, number>>>()
      for (const x of (c.data ?? []) as { panel_id: string; estado: EstadoContenido }[]) {
        const m = por.get(x.panel_id) ?? {}
        m[x.estado] = (m[x.estado] ?? 0) + 1
        por.set(x.panel_id, m)
      }
      setPaneles(
        ((p.data ?? []) as unknown as PanelContenido[]).map((x) => {
          const cuenta = por.get(x.id) ?? {}
          return { ...x, cuenta, total: Object.values(cuenta).reduce((a, b) => a + b, 0) }
        }),
      )
    }
    setCargando(false)
  }, [])
  useEffect(() => {
    void recargar()
  }, [recargar])
  return { paneles, cargando, error, recargar }
}

export const nombrePanel = (p: PanelContenido) => p.prospectos?.empresa || p.prospectos?.nombre || 'Cliente'

export const crearPanelContenido = (prospectoId: string) =>
  llamar({ accion: 'contenido_panel', prospecto_id: prospectoId }) as unknown as Promise<{ id: string; token: string }>
export const conectarInstagram = (panelId: string) => llamar({ accion: 'contenido_conectar', panel_id: panelId }) as unknown as Promise<{ usuario: string }>
export const publicarPieza = (id: string) =>
  llamar({ accion: 'contenido_publicar', id }) as unknown as Promise<{ estado: string; error?: string }>
export const escribirTextoCliente = (panelId: string, idea: string, imagen: string | null) =>
  (llamar({ accion: 'contenido_texto', panel_id: panelId, idea, imagen }) as unknown as Promise<{ caption: string }>).then((r) => r.caption)
export async function cambiarPublicarSolo(panelId: string, v: boolean) {
  const { error } = await supabase.from('paneles_redes').update({ publicar_solo: v }).eq('id', panelId)
  if (error) throw new Error(error.message)
}

/** Las piezas de un cliente. Se releen al volver a la pestaña, por si el cliente respondió mientras tanto. */
export function usePiezas(panelId: string) {
  const t = useTabla<PiezaContenido>('contenido_publicaciones', { orden: [{ columna: 'fecha' }, { columna: 'created_at' }], filtro: { panel_id: panelId } })
  const { recargar } = t
  useEffect(() => {
    const ver = () => document.visibilityState === 'visible' && void recargar()
    document.addEventListener('visibilitychange', ver)
    return () => document.removeEventListener('visibilitychange', ver)
  }, [recargar])
  const porEstado = useMemo(() => {
    const m: Partial<Record<EstadoContenido, number>> = {}
    for (const p of t.filas) m[p.estado] = (m[p.estado] ?? 0) + 1
    return m
  }, [t.filas])
  return { ...t, porEstado }
}

/**
 * Sube una foto (pasada al formato de Instagram) o un video MP4 a la carpeta del cliente. `portada`: la tapa de un reel
 * va entera, sin recortar a 4:5 (de un video, su primer cuadro).
 */
export async function subirMedio(panelId: string, archivo: File, portada = false): Promise<{ path: string }> {
  if (portada) return subirBlob(panelId, (await prepararArchivo(archivo)).imagen, 'jpg')
  const video = archivo.type === 'video/mp4' || /\.mp4$/i.test(archivo.name)
  if (!video && !archivo.type.startsWith('image/')) throw new Error(`"${archivo.name}" no es una foto ni un video MP4.`)
  if (video && archivo.size > TOPE_VIDEO) throw new Error(`"${archivo.name}" pesa más de 50 MB. Exportalo más liviano.`)
  return subirBlob(panelId, video ? archivo : await prepararFotoInstagram(archivo), video ? 'mp4' : 'jpg')
}
export async function subirBlob(panelId: string, blob: Blob, ext: 'mp4' | 'jpg'): Promise<{ path: string }> {
  const path = `${panelId}/${crypto.randomUUID()}.${ext}`
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: ext === 'mp4' ? 'video/mp4' : 'image/jpeg' })
  if (error) throw new Error(error.message)
  return { path }
}
export const borrarMedios = (paths: string[]) => (paths.length ? supabase.storage.from(BUCKET).remove(paths) : Promise.resolve())

export interface PiezaFeed {
  titulo: string
  caption: string
  fecha: string | null
  archivos: File[]
}

/** Sube los archivos de una pieza: las fotos en orden o el reel con su portada (si no trae, su primer cuadro) */
export async function subirPieza(panelId: string, archivos: File[]): Promise<{ path: string }[]> {
  const subidos: { path: string }[] = []
  try {
    const video = archivos.find((a) => esVideo(a.name))
    if (video) {
      subidos.push(await subirMedio(panelId, video))
      subidos.push(await subirMedio(panelId, archivos.find((a) => !esVideo(a.name)) ?? video, true))
    } else for (const a of archivos.slice(0, 10)) subidos.push(await subirMedio(panelId, a))
    return subidos
  } catch (e) {
    await borrarMedios(subidos.map((m) => m.path))
    throw e
  }
}

/** Lee la carpeta de un feed (config.json de la skill panel-redes + sus imágenes y videos) y dice qué falta */
export async function leerFeed(archivos: File[]): Promise<{ piezas: PiezaFeed[]; faltan: string[] }> {
  const json = archivos.find((a) => a.name.toLowerCase() === 'config.json')
  if (!json) throw new Error('En esa carpeta no está el config.json del feed.')
  let posts: Post[]
  try {
    posts = (JSON.parse(await json.text()) as ConfigPanelRedes).posts
  } catch {
    throw new Error('El config.json no se puede leer.')
  }
  if (!Array.isArray(posts) || !posts.length) throw new Error('El config.json no tiene publicaciones.')
  const base = (r: string) => decodeURIComponent(r.split('/').pop() ?? '').toLowerCase()
  const porNombre = new Map(archivos.map((a) => [a.name.toLowerCase(), a]))
  const faltan: string[] = []
  const piezas = posts.map((p) => {
    const rutas = p.video ? [p.video, p.img] : p.slides?.length ? p.slides.slice(0, 10) : [p.img]
    const suyos = rutas.flatMap((r) => {
      const a = porNombre.get(base(r))
      if (!a) faltan.push(base(r))
      return a ? [a] : []
    })
    return {
      titulo: p.hook,
      caption: `${p.caption}${p.tags ? `\n\n${p.tags}` : ''}`.slice(0, 2200),
      fecha: p.date ? new Date(`${p.date}T19:00:00-03:00`).toISOString() : null,
      archivos: suyos,
    }
  })
  return { piezas: piezas.sort((a, b) => (a.fecha ?? '').localeCompare(b.fecha ?? '')), faltan }
}
