import { useTabla } from '../../lib/useTabla'
import type { CobroHerramienta, EstadoFuncion, EstadoHerramienta, Herramienta, HerramientaInput } from '../../types/db'

export const ESTADO_HERRAMIENTA: Record<EstadoHerramienta, { label: string; tono: 'neutro' | 'acento' | 'ok' | 'aviso' | 'violeta' }> = {
  idea: { label: 'Idea', tono: 'neutro' },
  en_desarrollo: { label: 'En desarrollo', tono: 'aviso' },
  beta: { label: 'Beta con clientes', tono: 'violeta' },
  lista: { label: 'Lista para vender', tono: 'ok' },
  pausada: { label: 'Pausada', tono: 'neutro' },
}

export const COBRO_HERRAMIENTA: Record<CobroHerramienta, string> = {
  suscripcion: 'Suscripción mensual',
  unico: 'Pago único',
  mixto: 'Implementación + abono',
}

export const ESTADO_FUNCION: Record<EstadoFuncion, string> = {
  hecho: 'Ya funciona',
  en_curso: 'En desarrollo',
  pendiente: 'Por hacer',
}

/** Herramientas que brixx vende a clientes (Proyectos → Herramientas) */
export function useHerramientas() {
  const t = useTabla<Herramienta, HerramientaInput>('herramientas', { orden: [{ columna: 'orden' }, { columna: 'created_at' }] })
  const herramientas = t.filas.map((h) => ({ ...h, funciones: Array.isArray(h.funciones) ? h.funciones : [] }))
  const siguienteOrden = () => Math.max(0, ...herramientas.map((h) => Number(h.orden) || 0)) + 1
  return { ...t, herramientas, siguienteOrden }
}

/** Avance: funciones hechas (las en curso cuentan la mitad) sobre el total */
export function avance(h: Pick<Herramienta, 'funciones'>): number {
  if (!h.funciones.length) return 0
  const puntos = h.funciones.reduce((s, f) => s + (f.estado === 'hecho' ? 1 : f.estado === 'en_curso' ? 0.5 : 0), 0)
  return Math.round((puntos / h.funciones.length) * 100)
}
