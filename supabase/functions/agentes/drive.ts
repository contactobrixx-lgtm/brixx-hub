// Material de una demo desde Google Drive: el cliente (o el socio) pasa el link de una carpeta o de un archivo
// compartido como "Cualquier persona con el enlace" y la función copia sus fotos y videos al bucket "demos".
// Usa la API de Drive con una clave de Google (secret GOOGLE_DRIVE_API_KEY; si no está, se prueba la de Maps,
// GOOGLE_MAPS_API_KEY, que sirve si en su proyecto de Google está habilitada la API de Drive).
// Sin clave, los links quedan anotados como siempre.
//
// Fotos: se baja la miniatura grande de Drive (1600 px, JPEG): pesa poco y Claude la lee bien.
// Videos (≤50 MB): se copia el archivo y su miniatura queda como primer cuadro (lo que mira Claude y el póster).
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import type { Material } from './demo.ts'

const API = 'https://www.googleapis.com/drive/v3/files'
const MAX_VIDEO = 50 * 1024 * 1024
/** Archivos por importación (cada uno es una bajada y una subida) */
export const MAX_DRIVE = 12

const clave = () => (Deno.env.get('GOOGLE_DRIVE_API_KEY') ?? '').trim() || (Deno.env.get('GOOGLE_MAPS_API_KEY') ?? '').trim() || null
export const driveConfigurado = () => Boolean(clave())

export const esLinkDrive = (url: string) => /^https:\/\/(drive|docs)\.google\.com\//i.test(url.trim())

/** El id de la carpeta o del archivo de un link de Drive */
function idDrive(url: string): { id: string; carpeta: boolean } | null {
  const carpeta = url.match(/\/folders\/([\w-]{10,})/)
  if (carpeta) return { id: carpeta[1], carpeta: true }
  const archivo = url.match(/\/(?:file\/d|d)\/([\w-]{10,})/) ?? url.match(/[?&]id=([\w-]{10,})/)
  return archivo ? { id: archivo[1], carpeta: false } : null
}

interface ArchivoDrive {
  id: string
  name: string
  mimeType: string
  size?: string
  thumbnailLink?: string
  imageMediaMetadata?: { width?: number; height?: number; rotation?: number }
  videoMediaMetadata?: { width?: number; height?: number }
}

const CAMPOS = 'id,name,mimeType,size,thumbnailLink,imageMediaMetadata(width,height,rotation),videoMediaMetadata(width,height)'

async function pedir(url: string): Promise<Response> {
  return await fetch(url, { signal: AbortSignal.timeout(30_000) })
}

/** Error legible de la API de Drive */
async function errorDrive(r: Response, que: string): Promise<Error> {
  const cuerpo = await r.text().catch(() => '')
  if (r.status === 404) return new Error(`No se encontró ${que} en Drive: tiene que estar compartido como "Cualquier persona con el enlace".`)
  if (/has not been used|is disabled|API_KEY_SERVICE_BLOCKED|blocked/i.test(cuerpo))
    return new Error('La clave de Google no tiene habilitada la API de Drive: habilitala en Google Cloud o cargá GOOGLE_DRIVE_API_KEY en Supabase.')
  if (r.status === 403) return new Error(`Drive no deja leer ${que}: revisá que esté compartido como "Cualquier persona con el enlace".`)
  return new Error(`Drive respondió ${r.status} al leer ${que}.`)
}

async function listar(link: string, k: string): Promise<ArchivoDrive[]> {
  const d = idDrive(link)
  if (!d) throw new Error(`No entiendo el link de Drive ${link.slice(0, 80)}: pasá el de la carpeta o el del archivo.`)
  const comun = `key=${k}&supportsAllDrives=true`
  if (!d.carpeta) {
    const r = await pedir(`${API}/${d.id}?fields=${encodeURIComponent(CAMPOS)}&${comun}`)
    if (!r.ok) throw await errorDrive(r, 'ese archivo')
    return [await r.json()]
  }
  const q = encodeURIComponent(`'${d.id}' in parents and trashed = false and (mimeType contains 'image/' or mimeType contains 'video/')`)
  const r = await pedir(`${API}?q=${q}&fields=${encodeURIComponent(`files(${CAMPOS})`)}&orderBy=name&pageSize=100&includeItemsFromAllDrives=true&${comun}`)
  if (!r.ok) throw await errorDrive(r, 'esa carpeta')
  return ((await r.json()).files ?? []) as ArchivoDrive[]
}

/** Miniatura grande (JPEG, lado mayor 1600 px) */
async function miniatura(a: ArchivoDrive): Promise<Blob | null> {
  if (!a.thumbnailLink) return null
  const r = await pedir(a.thumbnailLink.replace(/=s\d+(-[a-z]+)?$/, '=s1600'))
  if (!r.ok) return null
  const b = await r.blob()
  return b.size > 1000 && b.type.startsWith('image/') ? b : null
}

/** Tamaño de la miniatura a partir del original (lado mayor 1600) */
function medidas(a: ArchivoDrive): { ancho: number | null; alto: number | null } {
  const m = a.imageMediaMetadata ?? a.videoMediaMetadata
  let w = m?.width ?? 0
  let h = m?.height ?? 0
  if (a.imageMediaMetadata?.rotation && a.imageMediaMetadata.rotation % 2) [w, h] = [h, w]
  if (!w || !h) return { ancho: null, alto: null }
  const e = Math.min(1, 1600 / Math.max(w, h))
  return { ancho: Math.round(w * e), alto: Math.round(h * e) }
}

const extVideo = (a: ArchivoDrive) => (/quicktime/.test(a.mimeType) || /\.mov$/i.test(a.name) ? 'mov' : /webm/.test(a.mimeType) ? 'webm' : 'mp4')
const tipoVideo = (ext: string) => (ext === 'mov' ? 'video/quicktime' : ext === 'webm' ? 'video/webm' : 'video/mp4')

/**
 * Copia las fotos y videos de los links de Drive al bucket de la demo. No repite lo ya importado (la ruta lleva el id
 * de Drive). Devuelve el material nuevo y avisos de lo que no se pudo (sin cortar por un archivo).
 */
export async function importarDrive(
  admin: SupabaseClient,
  demoId: string,
  links: string[],
  o: { prefijo: 'm-' | 'c-'; de: 'socio' | 'cliente'; yaEstan?: string[]; max?: number; bucket?: string; soloFotos?: boolean },
): Promise<{ material: Material[]; avisos: string[] }> {
  const k = clave()
  if (!k) throw new Error('Falta la clave de Google para leer Drive (GOOGLE_DRIVE_API_KEY en los secrets de Supabase).')
  const yaEstan = new Set(o.yaEstan ?? [])
  const max = Math.min(o.max ?? MAX_DRIVE, MAX_DRIVE)
  // El bucket de las demos por defecto; el panel de redes usa el suyo, que acepta solo fotos
  const bucket = o.bucket ?? 'demos'
  const material: Material[] = []
  const avisos: string[] = []
  for (const link of links.filter(esLinkDrive).slice(0, 5)) {
    let archivos: ArchivoDrive[]
    try {
      archivos = await listar(link, k)
    } catch (e) {
      avisos.push(e instanceof Error ? e.message : String(e))
      continue
    }
    const utiles = archivos.filter((a) => (o.soloFotos ? /^image\//.test(a.mimeType) : /^(image|video)\//.test(a.mimeType)))
    if (!utiles.length) avisos.push(o.soloFotos ? 'En ese link de Drive no hay fotos.' : 'En ese link de Drive no hay fotos ni videos.')
    for (const a of utiles) {
      if (material.length >= max) {
        avisos.push(`Se importaron los primeros ${max} archivos de Drive.`)
        break
      }
      const base = `${demoId}/${o.prefijo}drive-${a.id}`
      if (yaEstan.has(`${base}.jpg`)) continue
      try {
        let cuadro = await miniatura(a)
        // Sin vista previa: una foto liviana se copia tal cual (Claude lee hasta ~5 MB)
        if (!cuadro && /^image\/(jpeg|png|webp)$/.test(a.mimeType) && Number(a.size ?? 0) < 4_500_000) {
          const r = await pedir(`${API}/${a.id}?alt=media&key=${k}&supportsAllDrives=true`)
          if (r.ok) cuadro = await r.blob()
        }
        if (!cuadro) throw new Error('Drive no dio una vista previa')
        let video: string | null = null
        if (a.mimeType.startsWith('video/')) {
          if (Number(a.size ?? 0) > MAX_VIDEO) throw new Error('pesa más de 50 MB')
          const r = await fetch(`${API}/${a.id}?alt=media&key=${k}&supportsAllDrives=true`, { signal: AbortSignal.timeout(90_000) })
          if (!r.ok) throw new Error(`no se pudo bajar (${r.status})`)
          const ext = extVideo(a)
          const sube = await admin.storage.from(bucket).upload(`${base}.${ext}`, await r.blob(), { contentType: tipoVideo(ext), upsert: true })
          if (sube.error) throw new Error(sube.error.message)
          video = `${base}.${ext}`
        }
        const sube = await admin.storage.from(bucket).upload(`${base}.jpg`, cuadro, { contentType: cuadro.type, upsert: true })
        if (sube.error) throw new Error(sube.error.message)
        material.push({ path: `${base}.jpg`, video, nombre: a.name.replace(/\.[^.]+$/, '').slice(0, 80), ...medidas(a), de: o.de })
      } catch (e) {
        avisos.push(`"${a.name}": ${e instanceof Error ? e.message : String(e)}.`)
      }
    }
  }
  return { material, avisos }
}
