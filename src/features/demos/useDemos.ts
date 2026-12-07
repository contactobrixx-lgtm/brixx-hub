import { useCallback, useEffect, useState } from 'react'
import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'
import type { ContenidoDemo, DemoArmada, MaterialDemo, VideoDemo } from '../../types/db'

/** Una demo que sigue "armando" después de 6 minutos se cortó (la función tiene tope de tiempo) */
export const demoColgada = (d: DemoArmada) => d.estado === 'armando' && Date.now() - new Date(d.updated_at).getTime() > 6 * 60_000

/** Link público de la demo (se abre sin iniciar sesión) */
export const linkDemo = (d: Pick<DemoArmada, 'token_publico'>) => `/d/${d.token_publico}`

/** URL pública de un archivo del bucket "demos" (fotos del cliente y videos 3D) */
export const urlDemos = (path: string) => supabase.storage.from('demos').getPublicUrl(path).data.publicUrl

const COLUMNAS = 'id, prospecto_id, solucion, servicio, titulo, estado, error, token_publico, ficha_id, pedido_por, material, videos, instrucciones, created_at, updated_at'

async function agentes(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke('agentes', { body })
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const cuerpo = await error.context.json().catch(() => null)
      throw new Error(cuerpo?.error ?? `La función respondió ${error.context.status}.`)
    }
    throw new Error(error.message)
  }
  return data as Record<string, unknown>
}

/** Achica una imagen a JPEG de hasta 1600 px (así pesa poco y Claude la lee bien) */
async function achicar(archivo: File): Promise<{ blob: Blob; ancho: number; alto: number }> {
  const bitmap = await createImageBitmap(archivo)
  const escala = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height))
  const ancho = Math.round(bitmap.width * escala)
  const alto = Math.round(bitmap.height * escala)
  const lienzo = document.createElement('canvas')
  lienzo.width = ancho
  lienzo.height = alto
  lienzo.getContext('2d')!.drawImage(bitmap, 0, 0, ancho, alto)
  const blob = await new Promise<Blob>((ok, mal) => lienzo.toBlob((b) => (b ? ok(b) : mal(new Error('No se pudo leer la imagen.'))), 'image/jpeg', 0.86))
  return { blob, ancho, alto }
}

/** Demos armadas de un cliente; mientras alguna se arma (o tiene un video 3D en camino), se relee sola */
export function useDemosCliente(prospectoId: string | undefined) {
  const [demos, setDemos] = useState<DemoArmada[]>([])

  const recargar = useCallback(async () => {
    if (!prospectoId) return
    const { data, error } = await supabase.from('demos_armadas').select(COLUMNAS).eq('prospecto_id', prospectoId).order('created_at', { ascending: false })
    // Sin la tabla o sin las columnas nuevas (migración todavía sin aplicar) no se muestra nada
    if (!error) setDemos((data as DemoArmada[]).map((d) => ({ ...d, material: d.material ?? [], videos: d.videos ?? [] })))
  }, [prospectoId])

  useEffect(() => {
    recargar()
  }, [recargar])

  const armando = demos.some((d) => d.estado === 'armando' && !demoColgada(d))
  useEffect(() => {
    if (!armando) return
    const t = setInterval(recargar, 4000)
    return () => clearInterval(t)
  }, [armando, recargar])

  // Videos 3D en camino: se le pregunta a la función cada 8 s (ella consulta a Runway y guarda los listos)
  const conVideos = demos.filter((d) => d.videos.some((v) => v.estado === 'generando')).map((d) => d.id).join(',')
  useEffect(() => {
    if (!conVideos) return
    const t = setInterval(async () => {
      await Promise.all(conVideos.split(',').map((id) => agentes({ accion: 'videos_demo', id }).catch(() => null)))
      recargar()
    }, 8000)
    return () => clearInterval(t)
  }, [conVideos, recargar])

  /** Le pide a Claude una demo para esa solución (tarda alrededor de un minuto) */
  const armar = async (solucion: string, servicio: string | null) => {
    await agentes({ accion: 'armar_demo', prospecto_id: prospectoId, solucion, servicio })
    await recargar()
  }

  /** Sube imágenes del cliente a la demo (fotos, bocetos, planos, mockups) y devuelve cómo quedaron */
  const subirMaterial = async (demoId: string, archivos: File[]): Promise<MaterialDemo[]> => {
    const subidos: MaterialDemo[] = []
    for (const archivo of archivos) {
      if (!archivo.type.startsWith('image/')) throw new Error(`"${archivo.name}" no es una imagen.`)
      const { blob, ancho, alto } = await achicar(archivo)
      const path = `${demoId}/m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}.jpg`
      const { error } = await supabase.storage.from('demos').upload(path, blob, { contentType: 'image/jpeg' })
      if (error) throw new Error(`No se pudo subir "${archivo.name}": ${error.message}`)
      subidos.push({ path, nombre: archivo.name.replace(/\.[^.]+$/, '').slice(0, 80), ancho, alto })
    }
    return subidos
  }

  /** Rehace la demo con el material (Claude lo mira) y lo que el socio pide cambiar */
  const rehacer = async (demoId: string, material: MaterialDemo[], instrucciones: string) => {
    await agentes({ accion: 'rehacer_demo', id: demoId, material, instrucciones })
    await recargar()
  }

  /** Video 3D de una foto con IA (Runway). Tira error legible si falta la clave. */
  const pedirVideo = async (demoId: string, path: string, indicacion: string) => {
    await agentes({ accion: 'video_demo', id: demoId, path, indicacion })
    await recargar()
  }

  /** Saca una imagen o un video de la demo (borra el archivo); se ve en la página la próxima vez que se rehaga o al instante si es un video */
  const quitarArchivo = async (path: string) => {
    await supabase.storage.from('demos').remove([path])
  }

  /** Borra la demo, sus archivos y su ficha de Demos web (trigger de la 0038) */
  const borrar = async (d: DemoArmada) => {
    const paths = [...d.material.map((m) => m.path), ...d.videos.map((v) => v.path).filter((p): p is string => !!p)]
    if (paths.length) await supabase.storage.from('demos').remove(paths)
    const { error } = await supabase.from('demos_armadas').delete().eq('id', d.id)
    if (error) throw new Error(error.message)
    await recargar()
  }

  return { demos, armar, subirMaterial, rehacer, pedirVideo, quitarArchivo, borrar, recargar }
}

export interface DemoPublica {
  titulo: string
  contenido: ContenidoDemo
  material: MaterialDemo[]
  videos: VideoDemo[]
}

/** La demo pública (/d/:token): sin sesión */
export function useDemoPublica(token: string | undefined) {
  const [demo, setDemo] = useState<DemoPublica | null>(null)
  const [cargando, setCargando] = useState(true)
  useEffect(() => {
    if (!token) return
    supabase.rpc('demo_publica', { t: token }).then(({ data }) => {
      const d = data as DemoPublica | null
      setDemo(d ? { ...d, material: d.material ?? [], videos: d.videos ?? [] } : null)
      setCargando(false)
    })
  }, [token])
  return { demo, cargando }
}
