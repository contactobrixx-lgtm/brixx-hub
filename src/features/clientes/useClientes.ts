import { useCallback, useEffect, useMemo, useState } from 'react'
import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'
import type { Grabacion, Sintesis } from '../../types/db'

/** Lo mínimo de cada grabación o intervención para armar las carpetas. */
export type ItemHistoria = Pick<Grabacion, 'id' | 'titulo' | 'origen' | 'estado' | 'created_at' | 'prospecto_id' | 'analisis' | 'urls'>

/** Grabaciones e intervenciones agrupadas por cliente (de la más nueva a la más vieja). */
export function useHistoriaClientes() {
  const [items, setItems] = useState<ItemHistoria[]>([])
  const [cargando, setCargando] = useState(true)

  const recargar = useCallback(async () => {
    const { data } = await supabase
      .from('grabaciones')
      .select('*')
      .not('prospecto_id', 'is', null)
      .order('created_at', { ascending: false })
    setItems((data ?? []) as ItemHistoria[])
    setCargando(false)
  }, [])

  useEffect(() => {
    recargar()
  }, [recargar])

  const porCliente = useMemo(() => {
    const m = new Map<string, ItemHistoria[]>()
    for (const g of items) {
      if (!g.prospecto_id) continue
      m.set(g.prospecto_id, [...(m.get(g.prospecto_id) ?? []), g])
    }
    return m
  }, [items])

  return { porCliente, cargando, recargar }
}

/** Guarda el orden de las soluciones de la carpeta (al reordenar las etapas a mano). */
export async function guardarSoluciones(prospectoId: string, sintesis: Sintesis) {
  const { error } = await supabase.from('prospectos').update({ sintesis }).eq('id', prospectoId)
  if (error) throw new Error(error.message)
}

/** Pide al hub que estime el costo de las soluciones de la carpeta (las que no tienen; con `todas`, también las ya estimadas) */
export async function estimarPrecios(prospectoId: string, todas = false) {
  const { error } = await supabase.functions.invoke('agentes', { body: { accion: 'estimar_precios', prospecto_id: prospectoId, todas } })
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const cuerpo = await error.context.json().catch(() => null)
      throw new Error(cuerpo?.error ?? `La función respondió ${error.context.status}.`)
    }
    throw new Error('No se pudo conectar con la función de agentes.')
  }
}

/**
 * Pasa el costo editado de una solución a las propuestas abiertas del cliente (borrador o enviada, en USD y sin precio
 * acordado): cambia el precio de los ítems de ese servicio que ya tienen precio (los "A definir" no). Las aceptadas o rechazadas no se tocan. Devuelve los números
 * de las propuestas que cambiaron. El pipeline se actualiza solo (trigger de la propuesta vigente).
 */
export async function precioEnPropuestas(prospectoId: string, servicioId: string, implementacion: number, mensual: number): Promise<number[]> {
  const { data: cots, error } = await supabase
    .from('cotizaciones')
    .select('id, numero')
    .eq('prospecto_id', prospectoId)
    .in('estado', ['borrador', 'enviada'])
    .eq('moneda', 'USD')
    .is('precio_acordado', null)
  if (error) throw new Error(error.message)
  if (!cots?.length) return []
  const { data: items, error: e2 } = await supabase
    .from('cotizacion_items')
    .update({ precio_implementacion: implementacion, precio_mensual: mensual })
    .in(
      'cotizacion_id',
      cots.map((c) => c.id),
    )
    .eq('servicio_id', servicioId)
    .eq('opcional', false)
    // Los "A definir" (etapas que todavía no llevan precio) siguen así: se les pone precio con "Poner precio" en la propuesta
    .or('precio_implementacion.gt.0,precio_mensual.gt.0')
    .select('cotizacion_id')
  if (e2) throw new Error(e2.message)
  const cambiadas = new Set((items ?? []).map((i) => i.cotizacion_id))
  return cots.filter((c) => cambiadas.has(c.id)).map((c) => c.numero)
}

/** Lee de nuevo la carpeta (para seguir la estimación de costos mientras trabaja) */
export async function leerSintesis(prospectoId: string): Promise<Sintesis | null> {
  const { data, error } = await supabase.from('prospectos').select('sintesis').eq('id', prospectoId).maybeSingle()
  if (error) throw new Error(error.message)
  return (data?.sintesis ?? null) as Sintesis | null
}

/** Pide a Claude que re-arme el resumen de la carpeta del cliente (objetivos, soluciones, qué hacer). */
export async function actualizarSintesis(prospectoId: string): Promise<Sintesis> {
  const { data, error } = await supabase.functions.invoke('grabaciones', { body: { accion: 'sintesis', prospecto_id: prospectoId } })
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const cuerpo = await error.context.json().catch(() => null)
      throw new Error(cuerpo?.error ?? `La función respondió ${error.context.status}.`)
    }
    throw new Error('No se pudo conectar con la función de grabaciones.')
  }
  return (data as { sintesis: Sintesis }).sintesis
}

/** "@usuario" para mostrar, a partir del link de Instagram. */
export function usuarioInstagram(link: string | null): string | null {
  if (!link) return null
  const m = link.match(/instagram\.com\/([A-Za-z0-9._]+)/i) ?? link.match(/^@?([A-Za-z0-9._]{2,30})$/)
  return m ? `@${m[1]}` : link
}

/** Dominio para mostrar, a partir de la web. */
export function dominio(link: string | null): string | null {
  if (!link) return null
  return link.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/.*$/, '')
}
