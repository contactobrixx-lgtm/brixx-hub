import { useCallback, useEffect, useState } from 'react'
import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'
import type { ContenidoDemo, DemoArmada } from '../../types/db'

/** Una demo que sigue "armando" después de 6 minutos se cortó (la función tiene tope de tiempo) */
export const demoColgada = (d: DemoArmada) => d.estado === 'armando' && Date.now() - new Date(d.updated_at).getTime() > 6 * 60_000

/** Link público de la demo (se abre sin iniciar sesión) */
export const linkDemo = (d: Pick<DemoArmada, 'token_publico'>) => `/d/${d.token_publico}`

/** Demos armadas de un cliente; mientras alguna se arma, se relee sola cada 4 s */
export function useDemosCliente(prospectoId: string | undefined) {
  const [demos, setDemos] = useState<DemoArmada[]>([])

  const recargar = useCallback(async () => {
    if (!prospectoId) return
    const { data, error } = await supabase
      .from('demos_armadas')
      .select('id, prospecto_id, solucion, servicio, titulo, estado, error, token_publico, ficha_id, pedido_por, created_at, updated_at')
      .eq('prospecto_id', prospectoId)
      .order('created_at', { ascending: false })
    // Sin la tabla (migración todavía sin aplicar) no se muestra nada
    if (!error) setDemos(data as DemoArmada[])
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

  /** Le pide a Claude una demo para esa solución (tarda alrededor de un minuto) */
  const armar = async (solucion: string, servicio: string | null) => {
    const { error } = await supabase.functions.invoke('agentes', {
      body: { accion: 'armar_demo', prospecto_id: prospectoId, solucion, servicio },
    })
    if (error) {
      if (error instanceof FunctionsHttpError) {
        const cuerpo = await error.context.json().catch(() => null)
        throw new Error(cuerpo?.error ?? `La función respondió ${error.context.status}.`)
      }
      throw new Error(error.message)
    }
    await recargar()
  }

  /** Borra la demo (y su ficha de Demos web, por el trigger de la 0038) */
  const borrar = async (id: string) => {
    const { error } = await supabase.from('demos_armadas').delete().eq('id', id)
    if (error) throw new Error(error.message)
    await recargar()
  }

  return { demos, armar, borrar, recargar }
}

/** La demo pública (/d/:token): sin sesión, solo si está lista */
export function useDemoPublica(token: string | undefined) {
  const [demo, setDemo] = useState<{ titulo: string; contenido: ContenidoDemo } | null>(null)
  const [cargando, setCargando] = useState(true)
  useEffect(() => {
    if (!token) return
    supabase.rpc('demo_publica', { t: token }).then(({ data }) => {
      setDemo((data as { titulo: string; contenido: ContenidoDemo } | null) ?? null)
      setCargando(false)
    })
  }, [token])
  return { demo, cargando }
}
