import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { llamar } from '../agentes/useAgentes'
import { prepararArchivo } from '../demos/archivos'

/**
 * Portal de prueba del panel de redes (/estudio/:clave): el creador de contenido arma sub-paneles para él y sus
 * clientes sin sesión. Todo pasa por la función agentes con la clave de la cuenta (estudio.ts).
 */
export interface SubPanel {
  id: string
  token: string
  marca: string | null
  instagram: string | null
  web: string | null
  drive: string | null
  media: FotoPanel[]
  estado: 'pendiente' | 'trabajando' | 'listo' | 'error'
  error: string | null
  logo: string | null
  handle: string | null
  seguidores: number | null
  avisos: string[]
  actualizado: string
}

export interface CuentaEstudio {
  nombre: string
  tope: number
  usados: number
}

/** Una foto del cliente ya subida (ruta en el bucket público "paneles") */
export interface FotoPanel {
  path: string
  nombre?: string
}

export const urlFoto = (path: string) => supabase.storage.from('paneles').getPublicUrl(path).data.publicUrl

export interface DatosPanel {
  id?: string
  marca: string
  instagram: string
  web: string
  drive: string
  media: FotoPanel[]
}

export function useEstudio(clave: string | undefined) {
  const [cuenta, setCuenta] = useState<CuentaEstudio | null>(null)
  const [paneles, setPaneles] = useState<SubPanel[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [pausada, setPausada] = useState(false)

  const pedir = useCallback((body: Record<string, unknown>) => llamar({ ...body, clave }), [clave])

  const recargar = useCallback(async () => {
    if (!clave) return setCargando(false)
    try {
      const r = (await pedir({ accion: 'estudio_estado' })) as { cuenta: CuentaEstudio; paneles: SubPanel[] }
      setCuenta(r.cuenta)
      setPaneles(r.paneles)
      setError(null)
    } catch (e) {
      const m = e instanceof Error ? e.message : 'No se pudo cargar.'
      setPausada(/pausada/i.test(m))
      setError(m)
    } finally {
      setCargando(false)
    }
  }, [clave, pedir])

  useEffect(() => {
    void recargar()
  }, [recargar])

  // Mientras alguno se arma, se relee cada 6 s
  const trabajando = paneles.some((p) => p.estado === 'trabajando')
  useEffect(() => {
    if (!trabajando) return
    const t = setInterval(() => void recargar(), 6000)
    return () => clearInterval(t)
  }, [trabajando, recargar])

  /** Sube una foto (achicada a JPEG de hasta 1600 px) con el permiso firmado de la función */
  const subir = async (archivo: File): Promise<FotoPanel> => {
    if (!archivo.type.startsWith('image/')) throw new Error(`"${archivo.name}" no es una foto.`)
    const a = await prepararArchivo(archivo)
    const p = (await pedir({ accion: 'estudio_subida', ext: 'jpg' })) as { path: string; token: string }
    const { error: e } = await supabase.storage.from('paneles').uploadToSignedUrl(p.path, p.token, a.imagen, { contentType: 'image/jpeg' })
    if (e) throw new Error(e.message)
    return { path: p.path, nombre: a.nombre }
  }

  const guardar = async (d: DatosPanel) => {
    await pedir({ accion: 'estudio_guardar', ...d })
    await recargar()
  }
  const rehacer = async (id: string) => {
    await pedir({ accion: 'estudio_rehacer', id })
    await recargar()
  }
  const borrar = async (id: string) => {
    await pedir({ accion: 'estudio_borrar', id })
    await recargar()
  }
  return { cuenta, paneles, cargando, error, pausada, recargar, subir, guardar, rehacer, borrar }
}
