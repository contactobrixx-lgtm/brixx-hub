// Video 3D a partir de una foto con Higgsfield (image-to-video). Opcional: sin el secret HIGGSFIELD_API_KEY no se ofrece.
// La clave es la que copia "Copy API key" en cloud.higgsfield.ai (el SDK oficial la toma como "KEY_ID:KEY_SECRET"); va tal cual en
// "Authorization: Key …". Se paga por uso con el saldo de la API (aparte de la suscripción de la web). El SDK trata el 403 como
// "sin crédito", igual que el 402.
// Modelo por defecto: Kling 3.0 Standard (secret opcional HIGGSFIELD_MODELO con la ruta del modelo, p. ej.
// "kling-video/v3.0-turbo/image-to-video"). Mismas funciones que runway.ts.

import type { EstadoVideo } from './runway.ts'

const API = 'https://api.higgsfield.ai'
const MODELO = (Deno.env.get('HIGGSFIELD_MODELO') ?? 'kling-video/v3.0/std/image-to-video').replace(/^\/+/, '')

export const higgsfieldConfigurado = () => Boolean(Deno.env.get('HIGGSFIELD_API_KEY')?.trim())

const headers = () => ({ Authorization: `Key ${Deno.env.get('HIGGSFIELD_API_KEY')?.trim()}`, 'content-type': 'application/json' })

/** Error de "sin crédito" de Higgsfield */
export class SinCredito extends Error {}

/** Pide el video. Devuelve el id del pedido en Higgsfield. */
export async function pedirVideoHiggsfield(o: { imagenUrl: string; indicacion: string; segundos?: number }): Promise<string> {
  const r = await fetch(`${API}/${MODELO}`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ prompt: o.indicacion.slice(0, 900), image_url: o.imagenUrl, duration: o.segundos ?? 5 }),
    signal: AbortSignal.timeout(20_000),
  })
  const j = await r.json().catch(() => ({}))
  const detalle = String(j.detail ?? j.message ?? j.error ?? 'sin detalle')
  if (r.status === 402 || r.status === 403 || /credit|balance|insufficient|saldo/i.test(r.ok ? '' : detalle))
    throw new SinCredito(`Higgsfield no tiene crédito (${r.status}): ${detalle}`)
  if (!r.ok || !j.request_id) throw new Error(`Higgsfield no tomó el pedido (${r.status}): ${detalle}`)
  return String(j.request_id)
}

/** Cómo va un video */
export async function consultarVideoHiggsfield(pedido: string): Promise<EstadoVideo> {
  const r = await fetch(`${API}/requests/${encodeURIComponent(pedido)}/status`, { headers: headers(), signal: AbortSignal.timeout(15_000) })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) return { estado: 'error', error: `Higgsfield respondió ${r.status}: ${j.detail ?? j.message ?? 'sin detalle'}` }
  const url = j.video?.url ?? j.videos?.[0]?.url
  if (j.status === 'completed' && url) return { estado: 'listo', url: String(url) }
  if (j.status === 'completed') return { estado: 'error', error: 'Higgsfield terminó pero no devolvió el video.' }
  if (j.status === 'nsfw') return { estado: 'error', error: 'Higgsfield rechazó la imagen por su filtro de contenido.' }
  if (j.status === 'failed' || j.status === 'canceled') return { estado: 'error', error: `Higgsfield no pudo hacer el video (${j.status}).` }
  return { estado: 'generando' }
}
