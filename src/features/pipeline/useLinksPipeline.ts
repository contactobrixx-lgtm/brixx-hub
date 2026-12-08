import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase'
import type { EstadoCotizacion, Prospecto } from '../../types/db'
import { ESTADO_COTIZACION_LABEL, numeroCotizacion } from '../../lib/format'
import { nombreComparable } from '../fichas/useFichas'

export type TipoLink = 'propuesta' | 'demo' | 'ficha' | 'video'

export interface LinkCliente {
  tipo: TipoLink
  titulo: string
  detalle: string
  href: string
  /** Fuera del hub (se abre en otra pestaña tal cual) */
  externo: boolean
}

interface Cot {
  id: string
  numero: number
  titulo: string | null
  estado: EstadoCotizacion
  token_publico: string | null
  prospecto_id: string | null
}
interface Dem {
  id: string
  prospecto_id: string
  titulo: string | null
  solucion: string
  estado: string
  token_publico: string
  ficha_id: string | null
}
interface Fic {
  id: string
  nombre: string
  cliente: string | null
  url: string
  seccion: string
}
interface Vid {
  id: string
  prospecto_id: string | null
  titulo: string
  enfoque: string
  archivo_path: string | null
}

const ENFOQUE: Record<string, string> = { cliente: 'Video para el cliente', equipo: 'Video para su equipo', interno: 'Video para nosotros' }

/**
 * Links y archivos de cada cliente para la tarjeta del pipeline: propuestas (link para el cliente o la versión
 * para imprimir), demos armadas, fichas de demos y sistemas, y videos listos. Una sola lectura para todo el tablero.
 */
export function useLinksPipeline(prospectos: Prospecto[]): Map<string, LinkCliente[]> {
  const [datos, setDatos] = useState<{ cots: Cot[]; demos: Dem[]; fichas: Fic[]; videos: Vid[] } | null>(null)

  useEffect(() => {
    let vivo = true
    Promise.all([
      supabase.from('cotizaciones').select('id, numero, titulo, estado, token_publico, prospecto_id').not('prospecto_id', 'is', null).order('fecha', { ascending: false }),
      supabase.from('demos_armadas').select('id, prospecto_id, titulo, solucion, estado, token_publico, ficha_id').eq('estado', 'lista').order('created_at', { ascending: false }),
      supabase.from('fichas').select('id, nombre, cliente, url, seccion').neq('estado', 'archivado'),
      supabase.from('videos').select('id, prospecto_id, titulo, enfoque, archivo_path').eq('estado', 'listo').not('prospecto_id', 'is', null).order('created_at', { ascending: false }),
    ]).then(([c, d, f, v]) => {
      if (!vivo) return
      setDatos({
        cots: (c.data ?? []) as Cot[],
        demos: (d.data ?? []) as Dem[],
        fichas: (f.data ?? []) as Fic[],
        videos: (v.data ?? []) as Vid[],
      })
    })
    return () => {
      vivo = false
    }
  }, [])

  return useMemo(() => {
    const mapa = new Map<string, LinkCliente[]>()
    if (!datos) return mapa
    const sumar = (id: string, l: LinkCliente) => {
      const lista = mapa.get(id) ?? []
      if (!lista.some((x) => x.href === l.href)) lista.push(l)
      mapa.set(id, lista)
    }
    const fichaDeDemo = new Set(datos.demos.map((d) => d.ficha_id).filter(Boolean))

    for (const c of datos.cots) {
      if (!c.prospecto_id) continue
      sumar(c.prospecto_id, {
        tipo: 'propuesta',
        titulo: c.titulo || 'Propuesta',
        detalle: `${numeroCotizacion(c.numero)} · ${ESTADO_COTIZACION_LABEL[c.estado]}`,
        href: c.token_publico ? `/p/${c.token_publico}` : `/cotizaciones/${c.id}/imprimir`,
        externo: false,
      })
    }
    for (const d of datos.demos) {
      sumar(d.prospecto_id, { tipo: 'demo', titulo: d.titulo || d.solucion, detalle: 'Demo armada', href: `/d/${d.token_publico}`, externo: false })
    }
    for (const p of prospectos) {
      const nombres = [p.empresa, p.nombre].map(nombreComparable).filter(Boolean)
      for (const f of datos.fichas) {
        if (fichaDeDemo.has(f.id)) continue
        const suya = f.id === p.ficha_demo_id || (!!f.cliente && nombres.includes(nombreComparable(f.cliente)))
        if (!suya) continue
        const externo = /^https?:\/\//i.test(f.url)
        sumar(p.id, { tipo: 'ficha', titulo: f.nombre, detalle: f.seccion === 'sistemas' ? 'Sistema' : 'Demo web', href: f.url, externo })
      }
    }
    for (const v of datos.videos) {
      if (!v.prospecto_id) continue
      sumar(v.prospecto_id, {
        tipo: 'video',
        titulo: v.titulo,
        detalle: `${ENFOQUE[v.enfoque] ?? 'Video'}${v.archivo_path ? ' · guardado' : ''}`,
        href: `/videos/${v.id}`,
        externo: false,
      })
    }
    return mapa
  }, [datos, prospectos])
}
