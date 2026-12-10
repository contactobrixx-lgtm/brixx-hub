import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../auth/AuthProvider'
import { llamar } from '../agentes/useAgentes'
import type { AnalisisOportunidades, ContactoOportunidad, Oportunidad } from '../../types/db'

export const REGION = 'Tucumán'
const CLAVE_REGION = 'brixx-oportunidades-region'

function regionGuardada(): string | null {
  try {
    return localStorage.getItem(CLAVE_REGION)
  } catch {
    return null
  }
}
/** Más que esto "trabajando" = se cortó */
const TOPE_MS = 12 * 60_000

export const trabajando = (a: AnalisisOportunidades | null) => !!a && (a.estado === 'trabajando' || a.estado === 'buscando') && Date.now() - new Date(a.created_at).getTime() < TOPE_MS

/** El mensaje para un negocio puntual ({negocio} → su nombre) */
export function mensajePara(o: Pick<Oportunidad, 'mensaje'>, negocio: string): string {
  const base = (o.mensaje ?? '').trim()
  return base.includes('{negocio}') ? base.replaceAll('{negocio}', negocio) : base
}

/**
 * Oportunidades potenciales del último análisis (de la región): qué se propone, cuántos negocios hay en el mapa de
 * cada una y a quién ya se le escribió. Mientras el análisis trabaja, se relee cada 4 s.
 */
export function useOportunidades() {
  const { miembro } = useAuth()
  const [analisis, setAnalisis] = useState<AnalisisOportunidades | null>(null)
  const [oportunidades, setOportunidades] = useState<Oportunidad[]>([])
  /** busqueda_id → cantidad de negocios */
  const [negocios, setNegocios] = useState<Record<string, number>>({})
  const [disponible, setDisponible] = useState(true)
  const [cargando, setCargando] = useState(true)
  /** Región a analizar: la que eligió el socio (se recuerda en el navegador), si no la del último análisis, si no Tucumán */
  const [regionElegida, setRegionElegida] = useState<string | null>(regionGuardada)
  const region = regionElegida || analisis?.region || REGION
  const cambiarRegion = (r: string) => {
    const limpia = r.trim().slice(0, 80)
    if (!limpia) return
    setRegionElegida(limpia)
    try {
      localStorage.setItem(CLAVE_REGION, limpia)
    } catch {
      /* sin almacenamiento: queda solo en esta visita */
    }
  }
  const [error, setError] = useState<string | null>(null)

  const refrescar = useCallback(async () => {
    const { data: a, error: e } = await supabase.from('oportunidades_analisis').select('*').order('created_at', { ascending: false }).limit(1).maybeSingle()
    if (e) {
      // La base todavía no tiene la tabla (preview antes de mergear la migración)
      if (/oportunidades_analisis|schema cache|does not exist/i.test(e.message)) setDisponible(false)
      setCargando(false)
      return
    }
    setAnalisis((a as AnalisisOportunidades | null) ?? null)
    if (a && a.estado === 'lista') {
      const { data: ops } = await supabase.from('oportunidades').select('*').eq('analisis_id', a.id).order('orden')
      const lista = (ops ?? []) as Oportunidad[]
      setOportunidades(lista)
      const ids = lista.map((o) => o.busqueda_id).filter((x): x is string => !!x)
      if (ids.length) {
        const { data: bs } = await supabase.from('jarvis_busquedas').select('id, lugares').in('id', ids)
        setNegocios(Object.fromEntries((bs ?? []).map((b) => [b.id as string, ((b.lugares as unknown[]) ?? []).length])))
      }
    } else if (!a) setOportunidades([])
    setCargando(false)
  }, [])

  useEffect(() => {
    refrescar()
  }, [refrescar])

  const enCurso = trabajando(analisis)
  useEffect(() => {
    if (!enCurso) return
    const t = setInterval(refrescar, 4000)
    return () => clearInterval(t)
  }, [enCurso, refrescar])

  const analizar = async (enfoque: string) => {
    setError(null)
    try {
      await llamar({ accion: 'oportunidades', region, enfoque: enfoque.trim() || null })
      await refrescar()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo arrancar el análisis.')
    }
  }

  const cambiar = async (id: string, cambios: Partial<Pick<Oportunidad, 'mensaje' | 'contactados' | 'descartada'>>) => {
    setOportunidades((l) => l.map((o) => (o.id === id ? { ...o, ...cambios } : o)))
    const { error: e } = await supabase.from('oportunidades').update(cambios).eq('id', id)
    if (e) {
      setError(e.message)
      refrescar()
    }
  }

  /** Anota que se le escribió a ese negocio (una vez por negocio; la última vía gana) */
  const contactado = (o: Oportunidad, nombre: string, via: ContactoOportunidad['via']) => {
    const actual = oportunidades.find((x) => x.id === o.id) ?? o
    const resto = (actual.contactados ?? []).filter((c) => c.nombre !== nombre)
    return cambiar(o.id, { contactados: [...resto, { nombre, via, fecha: new Date().toISOString(), por: miembro?.nombre ?? null }] })
  }

  return {
    region,
    cambiarRegion,
    analisis,
    oportunidades,
    visibles: oportunidades.filter((o) => !o.descartada),
    negocios,
    disponible,
    cargando,
    error,
    enCurso,
    analizar,
    refrescar,
    guardarMensaje: (o: Oportunidad, mensaje: string) => cambiar(o.id, { mensaje }),
    descartar: (o: Oportunidad) => cambiar(o.id, { descartada: true }),
    contactado,
  }
}

export type Oportunidades = ReturnType<typeof useOportunidades>
