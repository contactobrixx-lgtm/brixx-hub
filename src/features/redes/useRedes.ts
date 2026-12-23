import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useTabla } from '../../lib/useTabla'
import { llamar } from '../agentes/useAgentes'
import type { ConfigPanelRedes, CorreccionRedes, PublicacionRedes } from '../../types/db'

/** El panel de redes de brixx (fila `propio` de paneles_redes): token fijo, el mismo de la demo de la herramienta */
export const TOKEN_PANEL_BRIXX = '3f1c9a7e-2b64-4d8e-9a51-6c0e2f7b8d43'

const URL_SUPABASE = import.meta.env.VITE_SUPABASE_URL as string
/** Una ruta del bucket público "redes" o, si empieza con "/", un archivo del sitio (los posts propuestos del panel de brixx) */
export const urlRedes = (path: string) => (path.startsWith('/') ? path : `${URL_SUPABASE}/storage/v1/object/public/redes/${path}`)
export const esVideoRedes = (path: string) => /\.(mp4|mov)$/i.test(path)

export interface EstadoRedes {
  meta: boolean
  usuario: string | null
  puede: boolean
  usadas: number | null
  tope: number | null
  error: string | null
}

/** Las publicaciones del Instagram de brixx: se releen cada 20 s mientras hay alguna programada o publicándose */
export function usePublicacionesRedes() {
  const t = useTabla<PublicacionRedes>('redes_publicaciones', { orden: [{ columna: 'created_at', asc: false }] })
  const activas = t.filas.some((p) => p.estado === 'publicando' || (p.estado === 'programada' && p.programada_para && new Date(p.programada_para).getTime() < Date.now() + 30 * 60_000))
  const { recargar } = t
  useEffect(() => {
    if (!activas) return
    const i = setInterval(() => void recargar(), 20_000)
    return () => clearInterval(i)
  }, [activas, recargar])
  return t
}

/** Las mejoras que los socios escribieron con "Editar" en los posts del panel (pendientes y las hechas de los últimos 30 días) */
export function useCorreccionesRedes() {
  const t = useTabla<CorreccionRedes>('redes_correcciones', { orden: [{ columna: 'created_at', asc: false }] })
  const desde = Date.now() - 30 * 864e5
  const filas = t.filas.filter((c) => c.estado === 'pendiente' || new Date(c.hecha_at ?? c.created_at).getTime() > desde)
  return { ...t, filas }
}

/** Conexión con Instagram (si el token puede publicar) y la llave general de publicar solo */
export function useEstadoRedes() {
  const [estado, setEstado] = useState<EstadoRedes | null>(null)
  const [auto, setAuto] = useState<boolean | null>(null)
  const leer = useCallback(async () => {
    const [e, a] = await Promise.all([
      (llamar({ accion: 'redes_estado' }) as unknown as Promise<EstadoRedes>).catch((err) => ({
        meta: false,
        usuario: null,
        puede: false,
        usadas: null,
        tope: null,
        error: err instanceof Error ? err.message : 'No se pudo consultar Instagram.',
      })),
      supabase.from('ajustes').select('id, redes_autopublicar').limit(1).maybeSingle(),
    ])
    setEstado(e)
    setAuto(a.data ? a.data.redes_autopublicar !== false : null)
  }, [])
  useEffect(() => {
    void leer()
  }, [leer])
  const cambiarAuto = async (v: boolean) => {
    setAuto(v)
    const { data } = await supabase.from('ajustes').select('id').limit(1).maybeSingle()
    if (data) await supabase.from('ajustes').update({ redes_autopublicar: v }).eq('id', data.id)
  }
  return { estado, auto, cambiarAuto, releer: leer }
}

/**
 * Deja la foto lista para Instagram: JPEG (no acepta PNG), proporción entre 4:5 y 1,91:1 (si es más alta o más ancha
 * se recorta al centro) y hasta 1440 px de ancho.
 */
export async function prepararFotoInstagram(archivo: File): Promise<Blob> {
  const bmp = await createImageBitmap(archivo)
  let { width: w, height: h } = bmp
  let sx = 0
  let sy = 0
  const r = w / h
  if (r < 0.8) {
    const nh = Math.round(w / 0.8)
    sy = Math.round((h - nh) / 2)
    h = nh
  } else if (r > 1.91) {
    const nw = Math.round(h * 1.91)
    sx = Math.round((w - nw) / 2)
    w = nw
  }
  const escala = Math.min(1, 1440 / w)
  const lienzo = document.createElement('canvas')
  lienzo.width = Math.round(w * escala)
  lienzo.height = Math.round(h * escala)
  const c = lienzo.getContext('2d')!
  c.fillStyle = '#fff'
  c.fillRect(0, 0, lienzo.width, lienzo.height)
  c.drawImage(bmp, sx, sy, w, h, 0, 0, lienzo.width, lienzo.height)
  bmp.close()
  return new Promise<Blob>((ok, mal) => lienzo.toBlob((b) => (b ? ok(b) : mal(new Error('No se pudo preparar la imagen.'))), 'image/jpeg', 0.9))
}

/** Sube una foto al bucket público "redes" y devuelve su ruta */
export async function subirImagenRedes(archivo: File): Promise<string> {
  const blob = await prepararFotoInstagram(archivo)
  const path = `pub/${crypto.randomUUID()}.jpg`
  const { error } = await supabase.storage.from('redes').upload(path, blob, { contentType: 'image/jpeg' })
  if (error) throw new Error(error.message)
  return path
}

export const borrarImagenesRedes = (paths: string[]) => {
  const delBucket = paths.filter((p) => !p.startsWith('/'))
  return delBucket.length ? supabase.storage.from('redes').remove(delBucket) : Promise.resolve()
}

export const publicarYa = (id: string) => llamar({ accion: 'redes_publicar', id }) as unknown as Promise<{ estado: string; permalink?: string | null; error?: string }>

export const escribirTexto = (idea: string, imagen: string | null) =>
  (llamar({ accion: 'redes_texto', idea, imagen }) as unknown as Promise<{ caption: string }>).then((r) => r.caption)

/**
 * El panel de redes de brixx: un config fijo con sus posts-catálogo (public/material/panel-redes/brixx), así se ve
 * igual que el de los clientes aunque Instagram no se pueda leer. Se usa en /redes y en el link /redes/<token de brixx>.
 */
let configBrixx: Promise<ConfigPanelRedes> | null = null
export const leerConfigBrixx = () =>
  (configBrixx ??= fetch('/material/panel-redes/brixx/config.json').then((r) => {
    if (!r.ok) throw new Error('No se encontró el panel de brixx.')
    return r.json() as Promise<ConfigPanelRedes>
  }))

export function usePanelBrixx(activo = true) {
  const [config, setConfig] = useState<ConfigPanelRedes | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (!activo) return
    leerConfigBrixx()
      .then(setConfig)
      .catch((e) => setError(e instanceof Error ? e.message : 'No se pudo abrir el panel de brixx.'))
  }, [activo])
  return { config, error }
}
