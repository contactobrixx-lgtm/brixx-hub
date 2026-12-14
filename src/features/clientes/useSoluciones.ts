import { useCallback, useEffect, useState } from 'react'
import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'
import type { SolucionTrabajo } from '../../types/db'

/**
 * "Ver" y "Empezar" de las soluciones de una carpeta (0064): el flujo paso a paso y el checklist de implementación
 * de cada una, guardados en soluciones_trabajo. Los arma la función agentes con Claude; los socios tildan el checklist.
 */
export function useSoluciones(prospectoId: string | undefined) {
  const [filas, setFilas] = useState<SolucionTrabajo[]>([])

  const recargar = useCallback(async () => {
    if (!prospectoId) return
    const { data } = await supabase.from('soluciones_trabajo').select('*').eq('prospecto_id', prospectoId)
    setFilas((data ?? []) as SolucionTrabajo[])
  }, [prospectoId])

  useEffect(() => {
    void recargar()
  }, [recargar])

  const poner = (f: SolucionTrabajo) => setFilas((a) => [...a.filter((x) => x.id !== f.id), f])

  const pedir = async (accion: 'flujo_solucion' | 'empezar_solucion', solucion: string, servicio: string | null, rehacer = false) => {
    const { data, error } = await supabase.functions.invoke('agentes', {
      body: { accion, prospecto_id: prospectoId, solucion, servicio, rehacer },
    })
    if (error) {
      if (error instanceof FunctionsHttpError) {
        const cuerpo = await error.context.json().catch(() => null)
        throw new Error(cuerpo?.error ?? `La función respondió ${error.context.status}.`)
      }
      throw new Error(error.message)
    }
    const fila = (data as { fila: SolucionTrabajo }).fila
    poner(fila)
    return fila
  }

  /** Tilda o destilda una tarea del checklist */
  const tildar = async (fila: SolucionTrabajo, i: number) => {
    const checklist = (fila.checklist ?? []).map((t, k) => (k === i ? { ...t, hecho: !t.hecho } : t))
    poner({ ...fila, checklist })
    const { error } = await supabase.from('soluciones_trabajo').update({ checklist }).eq('id', fila.id)
    if (error) {
      poner(fila)
      throw new Error(error.message)
    }
  }

  return { filas, pedir, tildar }
}
