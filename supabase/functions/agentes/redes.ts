// Hoja "Tus redes hoy frente a tu rubro" de la propuesta: un adelanto del análisis de redes y competencia para el
// cliente. Sale del último informe del agente "Competencia y contenido" (datos reales de Instagram con la API de Meta):
// la tabla con su cuenta y 2 o 3 referentes, 3 hallazgos (lo que hacen ellos y él no) y 3 de las 8 ideas de publicaciones
// (gancho y formato; el resto queda para la etapa de contenido). Se guarda como foto en `cotizaciones.propuesta.redes`,
// así la propuesta pública (/p/:token) la muestra sin leer los informes. Si el cliente no tiene informe, arranca el agente
// y la hoja aparece cuando termina.
import { type Contexto, type Fila } from './comun.ts'
import { empezarContenido, leerParametrosContenido } from './contenido.ts'
import { metaConfigurado, usuarioInstagram } from '../asistente/meta.ts'

export interface RedesPropuesta {
  fecha: string
  informe_id: string
  cuentas: {
    usuario: string
    es_cliente: boolean
    seguidores: number | null
    por_semana: number | null
    interaccion_pct: number | null
    formato: string | null
    error: string | null
  }[]
  hallazgos: { ellos: string; cliente: string; oportunidad: string }[]
  ideas: { titulo: string; formato: string; gancho: string }[]
}

type Estado = { estado: 'lista' | 'trabajando' | 'sin_datos'; motivo?: string }

const NOMBRE_FORMATO: Record<string, string> = {
  REELS: 'Reels',
  VIDEO: 'Reels',
  CAROUSEL_ALBUM: 'Carruseles',
  IMAGE: 'Fotos',
  reel: 'Reel',
  carrusel: 'Carrusel',
  foto: 'Foto',
  historia: 'Historia',
}

/** El formato que mejor le funciona a una cuenta (más interacción), o si no, el que más usa */
function mejorFormato(c: Fila): string | null {
  const por = (c.interaccion_por_formato ?? {}) as Record<string, number>
  const usados = (c.formatos ?? {}) as Record<string, number>
  const [k] = Object.entries(Object.keys(por).length ? por : usados).sort((a, b) => b[1] - a[1])[0] ?? []
  return k ? (NOMBRE_FORMATO[k] ?? k.toLowerCase()) : null
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)

/** La foto de la hoja a partir de un informe de contenido terminado */
export function redesDeInforme(inf: Fila): RedesPropuesta | null {
  const datos = (inf.datos ?? {}) as Fila
  const e = datos.estrategia as Fila | undefined
  const cuentas = ((datos.cuentas ?? []) as Fila[]).filter((c) => c?.usuario)
  if (!e || !cuentas.length) return null
  const propia = cuentas.find((c) => c.es_cliente)
  // Los referentes con datos, los más grandes primero (hasta 3)
  const otros = cuentas
    .filter((c) => !c.es_cliente && !c.error && num(c.seguidores) != null)
    .sort((a, b) => Number(b.seguidores) - Number(a.seguidores))
    .slice(0, 3)
  if (!otros.length) return null
  const fila = (c: Fila) => ({
    usuario: String(c.usuario),
    es_cliente: c.es_cliente === true,
    seguidores: num(c.seguidores),
    por_semana: num(c.por_semana),
    interaccion_pct: num(c.interaccion_pct),
    formato: c.error ? null : mejorFormato(c),
    error: c.error ? String(c.error) : null,
  })
  return {
    fecha: String(inf.created_at ?? new Date().toISOString()),
    informe_id: String(inf.id),
    cuentas: [...(propia ? [fila(propia)] : []), ...otros.map(fila)],
    hallazgos: ((e.brechas ?? []) as Fila[]).slice(0, 3).map((b) => ({
      ellos: String(b.que_hacen_ellos ?? ''),
      cliente: String(b.que_hace_el_cliente ?? ''),
      oportunidad: String(b.oportunidad ?? ''),
    })),
    ideas: ((e.ideas ?? []) as Fila[]).slice(0, 3).map((x) => ({
      titulo: String(x.titulo ?? ''),
      formato: NOMBRE_FORMATO[String(x.formato)] ?? String(x.formato ?? ''),
      gancho: String(x.gancho ?? ''),
    })),
  }
}

/**
 * Pone (o rehace) la hoja de redes de una propuesta. Con un informe de contenido terminado del cliente, lo copia;
 * si hay uno trabajando, espera; si no hay ninguno, arranca el agente (con `continuar` para su segundo paso).
 */
export async function redesPropuesta(
  ctx: Contexto,
  id: string,
  continuar: (informeId: string) => Promise<void>,
  enSegundoPlano: (p: Promise<unknown>) => void,
  rehacer = false,
): Promise<Estado> {
  const { data: c, error } = await ctx.db.from('cotizaciones').select('id, prospecto_id, propuesta').eq('id', id).maybeSingle()
  if (error) throw new Error(error.message)
  if (!c) throw new Error('No encontré esa propuesta.')
  const propuesta = ((c.propuesta as Fila | null) ?? {}) as Fila
  if (propuesta.sin_redes) return { estado: 'sin_datos', motivo: 'La hoja de redes está sacada de esta propuesta.' }
  if (propuesta.redes && !rehacer) return { estado: 'lista' }
  if (!c.prospecto_id) return { estado: 'sin_datos', motivo: 'La propuesta no tiene cliente.' }

  const { data: informes } = await ctx.db
    .from('agentes_informes')
    .select('id, estado, error, datos, created_at')
    .eq('agente', 'contenido')
    .eq('prospecto_id', c.prospecto_id)
    .order('created_at', { ascending: false })
    .limit(5)
  const lista = (informes ?? []) as Fila[]
  const ultimo = lista[0]
  const trabajando = ultimo?.estado === 'trabajando' && Date.now() - new Date(String(ultimo.created_at)).getTime() < 12 * 60_000
  if (trabajando && !rehacer) return { estado: 'trabajando' }
  // Con "rehacer" se corre de nuevo; si no, sirve el último terminado (de los últimos 60 días)
  const listo = rehacer
    ? null
    : lista.find((i) => i.estado === 'lista' && Date.now() - new Date(String(i.created_at)).getTime() < 60 * 864e5 && redesDeInforme(i))
  if (listo) {
    const redes = redesDeInforme(listo)
    const { error: e } = await ctx.db
      .from('cotizaciones')
      .update({ propuesta: { ...propuesta, redes } })
      .eq('id', id)
    if (e) throw new Error(e.message)
    return { estado: 'lista' }
  }
  if (trabajando) return { estado: 'trabajando' }
  // Si el último análisis falló hace poco (por ejemplo, sin crédito de Claude), no se reintenta solo: la propuesta va sin la hoja
  if (!rehacer && ultimo?.estado === 'error' && Date.now() - new Date(String(ultimo.created_at)).getTime() < 24 * 3600_000) {
    return { estado: 'sin_datos', motivo: `No se pudo armar el análisis de redes: ${String(ultimo.error ?? 'falló')}. La propuesta va sin esa hoja.` }
  }

  // No hay informe: se arranca el agente (si se puede leer Instagram)
  const { data: p } = await ctx.db.from('prospectos').select('instagram').eq('id', c.prospecto_id).maybeSingle()
  if (!p?.instagram || !usuarioInstagram(String(p.instagram))) return { estado: 'sin_datos', motivo: 'Cargá el Instagram del cliente en su carpeta.' }
  if (!metaConfigurado()) return { estado: 'sin_datos', motivo: 'Falta conectar la API de Meta para leer los Instagram.' }
  // Los referentes de la última vez con este cliente; el agente busca otros 2 a 4 del rubro
  const previos = (lista.find((i) => (i.datos as Fila | null)?.parametros)?.datos as Fila | undefined)?.parametros as Fila | undefined
  const m = leerParametrosContenido({ referentes: previos?.referentes ?? [], objetivo: 'vender más por Instagram' })
  const r = await empezarContenido(ctx, String(c.prospecto_id), m, continuar)
  enSegundoPlano(r.trabajo)
  return { estado: 'trabajando' }
}
