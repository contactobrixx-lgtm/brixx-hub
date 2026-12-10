// Videos 3D de las demos con tres proveedores: Runway, Higgsfield y Hailuo (MiniMax). Se usa el que tenga clave y crédito;
// si hay más de uno, el socio elige (uno o todos para comparar) y, con los videos listos, se queda con el que salió mejor.

import { consultarVideo, costoRunway, creditosRunway, pedirVideo, runwayConfigurado, SinCreditoRunway } from './runway.ts'
import { consultarVideoHiggsfield, higgsfieldConfigurado, pedirVideoHiggsfield, SinCredito } from './higgsfield.ts'
import { consultarVideoMinimax, minimaxConfigurado, pedirVideoMinimax, SinCreditoMinimax } from './minimax.ts'
import type { EstadoVideo } from './runway.ts'

export type Proveedor = 'runway' | 'higgsfield' | 'minimax'
export const PROVEEDORES: Proveedor[] = ['runway', 'higgsfield', 'minimax']
export const NOMBRE: Record<Proveedor, string> = { runway: 'Runway', higgsfield: 'Higgsfield', minimax: 'Hailuo' }

export interface EstadoProveedor {
  configurado: boolean
  /** Créditos que quedan (null = el proveedor no lo informa por la API) */
  creditos: number | null
  /** Hay clave y, si se sabe, crédito para un video */
  disponible: boolean
}

/** Qué proveedores se pueden usar ahora */
export async function proveedores(): Promise<Record<Proveedor, EstadoProveedor>> {
  const runway = runwayConfigurado()
  const creditos = runway ? await creditosRunway() : null
  return {
    runway: { configurado: runway, creditos, disponible: runway && (creditos == null || creditos >= costoRunway()) },
    higgsfield: { configurado: higgsfieldConfigurado(), creditos: null, disponible: higgsfieldConfigurado() },
    minimax: { configurado: minimaxConfigurado(), creditos: null, disponible: minimaxConfigurado() },
  }
}

const sinCredito = (e: unknown) => e instanceof SinCredito || e instanceof SinCreditoRunway || e instanceof SinCreditoMinimax

/** Pide el video a un proveedor. Tira el error tal cual (con su tipo si es falta de crédito). */
function pedirA(p: Proveedor, o: { imagenUrl: string; indicacion: string; ratio: string }): Promise<string> {
  return p === 'runway' ? pedirVideo(o) : p === 'minimax' ? pedirVideoMinimax(o) : pedirVideoHiggsfield(o)
}

export function consultarEn(p: Proveedor, tarea: string): Promise<EstadoVideo> {
  return p === 'higgsfield' ? consultarVideoHiggsfield(tarea) : p === 'minimax' ? consultarVideoMinimax(tarea) : consultarVideo(tarea)
}

/**
 * Pide los videos: `pedido` = un proveedor, "ambos" (todos los disponibles, para comparar) o nada (el primero disponible).
 * Si uno no tiene crédito, se usa otro. Devuelve las tareas lanzadas y los avisos para el socio.
 */
export async function pedirVideos(
  pedido: Proveedor | 'ambos' | undefined,
  o: { imagenUrl: string; indicacion: string; ratio: string },
): Promise<{ tareas: { proveedor: Proveedor; tarea: string }[]; avisos: string[] }> {
  const estado = await proveedores()
  const disponibles = PROVEEDORES.filter((p) => estado[p].disponible)
  const configurados = PROVEEDORES.filter((p) => estado[p].configurado)
  if (!configurados.length)
    throw new Error('Falta cargar la clave de Runway (RUNWAY_API_KEY), de Higgsfield (HIGGSFIELD_API_KEY) o de Hailuo (MINIMAX_API_KEY) en Supabase.')
  const avisos: string[] = []
  if (!disponibles.length) throw new Error(`Sin crédito para videos 3D en ${configurados.map((p) => NOMBRE[p]).join(' ni en ')}. Cargá crédito en su cuenta y volvé a probar.`)

  let quiero: Proveedor[] = pedido === 'ambos' ? disponibles : [pedido ?? disponibles[0]]
  for (const p of quiero.filter((x) => !estado[x].disponible)) {
    const otro = disponibles.find((x) => x !== p)
    avisos.push(`${NOMBRE[p]} ${estado[p].configurado ? 'no tiene crédito' : 'no tiene la clave cargada'}${otro ? `: lo hice con ${NOMBRE[otro]}` : ''}.`)
  }
  quiero = [...new Set(quiero.map((p) => (estado[p].disponible ? p : disponibles.find((x) => x !== p) ?? p)))]

  const tareas: { proveedor: Proveedor; tarea: string }[] = []
  const errores: string[] = []
  for (const p of quiero) {
    try {
      tareas.push({ proveedor: p, tarea: await pedirA(p, o) })
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      // Sin crédito en uno: si no se lanzó ni se va a lanzar el otro, se prueba con el otro
      const otro = disponibles.find((x) => x !== p)
      if (sinCredito(e) && otro && !quiero.includes(otro)) {
        try {
          tareas.push({ proveedor: otro, tarea: await pedirA(otro, o) })
          avisos.push(`${NOMBRE[p]} se quedó sin crédito: lo hice con ${NOMBRE[otro]}.`)
          continue
        } catch (e2) {
          errores.push(e2 instanceof Error ? e2.message : String(e2))
        }
      }
      if (sinCredito(e)) avisos.push(`${NOMBRE[p]} se quedó sin crédito.`)
      errores.push(msg)
    }
  }
  if (!tareas.length) throw new Error(errores.join(' · ') || 'No se pudo pedir el video.')
  return { tareas, avisos }
}
