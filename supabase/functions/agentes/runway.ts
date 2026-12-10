// Video 3D a partir de una foto con Runway (image-to-video). Opcional: sin el secret RUNWAY_API_KEY no se ofrece
// y las demos usan el efecto de cámara en código (gratis). Cada video se paga en la cuenta de Runway.
// Convive con Higgsfield (higgsfield.ts): video3d.ts elige según la clave y los créditos de cada uno.

const API = 'https://api.dev.runwayml.com/v1'
const VERSION = '2024-11-06'
const MODELO = Deno.env.get('RUNWAY_MODELO') ?? 'gen4_turbo'

/** Error de "sin crédito" de Runway */
export class SinCreditoRunway extends Error {}

export const runwayConfigurado = () => Boolean(Deno.env.get('RUNWAY_API_KEY'))

const headers = () => ({
  Authorization: `Bearer ${Deno.env.get('RUNWAY_API_KEY')}`,
  'X-Runway-Version': VERSION,
  'content-type': 'application/json',
})

/** Proporción del video según la foto (vertical, cuadrada o apaisada) */
export function proporcion(ancho?: number | null, alto?: number | null): string {
  if (!ancho || !alto) return '1280:720'
  const r = ancho / alto
  if (r < 0.85) return '720:1280'
  if (r < 1.15) return '960:960'
  return '1280:720'
}

/** Créditos que le quedan a la cuenta de Runway (null si no se pudo saber) */
export async function creditosRunway(): Promise<number | null> {
  try {
    const r = await fetch(`${API}/organization`, { headers: headers(), signal: AbortSignal.timeout(8000) })
    if (!r.ok) return null
    const j = await r.json()
    return typeof j.creditBalance === 'number' ? j.creditBalance : null
  } catch {
    return null
  }
}

/** Créditos que gasta un video (gen4_turbo: 5 por segundo; los otros modelos, 12) */
export const costoRunway = (segundos = 5) => segundos * (/turbo/i.test(MODELO) ? 5 : 12)

/** Pide el video. Devuelve el id de la tarea en Runway. */
export async function pedirVideo(o: { imagenUrl: string; indicacion: string; ratio: string; segundos?: 5 | 10 }): Promise<string> {
  const r = await fetch(`${API}/image_to_video`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ model: MODELO, promptImage: o.imagenUrl, promptText: o.indicacion.slice(0, 900), ratio: o.ratio, duration: o.segundos ?? 5 }),
    signal: AbortSignal.timeout(20_000),
  })
  const j = await r.json().catch(() => ({}))
  const detalle = String(j.error ?? j.message ?? 'sin detalle')
  if (!r.ok && (r.status === 402 || /credit|balance|insufficient/i.test(detalle))) throw new SinCreditoRunway(`Runway no tiene crédito (${r.status}): ${detalle}`)
  if (!r.ok || !j.id) throw new Error(`Runway no tomó el pedido (${r.status}): ${detalle}`)
  return String(j.id)
}

export type EstadoVideo = { estado: 'generando' } | { estado: 'listo'; url: string } | { estado: 'error'; error: string }

/** Cómo va un video */
export async function consultarVideo(tarea: string): Promise<EstadoVideo> {
  const r = await fetch(`${API}/tasks/${encodeURIComponent(tarea)}`, { headers: headers(), signal: AbortSignal.timeout(15_000) })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) return { estado: 'error', error: `Runway respondió ${r.status}: ${j.error ?? 'sin detalle'}` }
  if (j.status === 'SUCCEEDED' && Array.isArray(j.output) && j.output[0]) return { estado: 'listo', url: String(j.output[0]) }
  if (j.status === 'FAILED' || j.status === 'CANCELLED') return { estado: 'error', error: `Runway no pudo hacer el video: ${j.failure ?? j.status}` }
  return { estado: 'generando' }
}

/** El movimiento de cámara que se le pide (en inglés, como lo entiende mejor el modelo) */
export function indicacionVideo(extra: string | null | undefined): string {
  const base =
    'Slow cinematic camera move revealing the space, smooth dolly forward with subtle parallax, natural light, ' +
    'architectural photography, realistic materials, no people appearing, no text, steady and elegant.'
  return extra?.trim() ? `${base} ${extra.trim()}` : base
}
