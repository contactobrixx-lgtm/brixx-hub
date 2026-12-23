import { supabase } from '../../../lib/supabase'
import { llamar } from '../../agentes/useAgentes'
import type { PanelContenido } from '../../../types/db'
import { nombrePanel } from '../useContenido'
import { estiloDe, type Capa, type EstiloReel } from './dibujo'
import type { Palabra, PlanReel } from './linea'

export interface MarcaReel {
  estilo: EstiloReel
  handle: string
  logo: string | null
}

/** El estilo guardado del cliente o, la primera vez, los colores de su panel */
export async function leerMarca(panel: PanelContenido): Promise<MarcaReel> {
  const { data, error } = await supabase.from('paneles_redes').select('estilo_reel, colores:config->colors').eq('id', panel.id).maybeSingle()
  if (error) throw new Error('No se pudo leer el estilo de la marca. Probá de nuevo en un momento.')
  const d = data as unknown as { estilo_reel: Partial<EstiloReel> | null; colores: { gold?: string; ink?: string } | null } | null
  const usuario = (panel.instagram ?? panel.prospectos?.instagram ?? '').replace(/^.*instagram\.com\//i, '').replace(/^@/, '').replace(/[/?].*$/, '')
  return { estilo: estiloDe(d?.estilo_reel ?? null, d?.colores ?? null), handle: /^[\w.]{1,30}$/.test(usuario) ? `@${usuario}` : nombrePanel(panel), logo: panel.logo }
}
export async function guardarEstilo(panelId: string, estilo: EstiloReel) {
  const { error } = await supabase.from('paneles_redes').update({ estilo_reel: estilo }).eq('id', panelId)
  if (error) throw new Error('No se pudo guardar el estilo de la marca.')
}

/** El logo como imagen propia (bajada con fetch, así el lienzo se puede exportar). Sin logo, el reel sale igual. */
export async function bajarLogo(url: string | null): Promise<Capa['logo']> {
  if (!url) return null
  try {
    const r = await fetch(url)
    return r.ok ? await createImageBitmap(await r.blob()) : null
  } catch {
    return null
  }
}

const espera = (ms: number, s: AbortSignal) =>
  new Promise<void>((ok) => {
    const t = setTimeout(ok, ms)
    s.addEventListener('abort', () => (clearTimeout(t), ok()), { once: true })
  })

/** Qué se dice y cuándo, palabra por palabra */
export async function transcribir(audio: string, signal: AbortSignal): Promise<Palabra[]> {
  const { id } = (await llamar({ accion: 'reel_voz', audio })) as { id: string }
  const tope = Date.now() + 6 * 60_000
  while (!signal.aborted && Date.now() < tope) {
    await espera(3000, signal)
    if (signal.aborted) return []
    const r = (await llamar({ accion: 'reel_palabras', id })) as { estado: string; palabras?: Palabra[] }
    if (r.estado === 'lista') return r.palabras ?? []
  }
  throw new Error('La transcripción está tardando demasiado. Probá de nuevo.')
}

export const pedirPlan = (d: {
  panel_id: string
  clips: number[]
  palabras: Palabra[]
  cuadros: { s: number; jpg: string }[]
  indicacion: string
  tono: string
  anterior?: PlanReel
}) => llamar({ accion: 'reel_plan', ...d }) as unknown as Promise<PlanReel>
