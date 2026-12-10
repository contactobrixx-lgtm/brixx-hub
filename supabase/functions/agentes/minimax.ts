// Video 3D a partir de una foto con Hailuo (MiniMax, image-to-video). Opcional: sin el secret MINIMAX_API_KEY no se ofrece.
// La clave se crea en platform.minimax.io → API Keys y se paga por uso con el saldo de la API (los créditos de la web
// hailuoai.video no sirven acá). Flujo: POST /v1/video_generation → task_id; GET /v1/query/video_generation → file_id;
// GET /v1/files/retrieve → file.download_url. Modelo por defecto MiniMax-Hailuo-2.3 a 768P y 6 s (secret opcional
// MINIMAX_MODELO, p. ej. "MiniMax-Hailuo-2.3-Fast"). Mismas funciones que runway.ts y higgsfield.ts.

import type { EstadoVideo } from './runway.ts'

const API = 'https://api.minimax.io/v1'
const MODELO = Deno.env.get('MINIMAX_MODELO')?.trim() || 'MiniMax-Hailuo-2.3'

export const minimaxConfigurado = () => Boolean(Deno.env.get('MINIMAX_API_KEY')?.trim())

const headers = () => ({ Authorization: `Bearer ${Deno.env.get('MINIMAX_API_KEY')?.trim()}`, 'content-type': 'application/json' })

/** Error de "sin saldo" de MiniMax */
export class SinCreditoMinimax extends Error {}

interface BaseResp {
  base_resp?: { status_code?: number; status_msg?: string }
}
const codigo = (j: BaseResp) => Number(j.base_resp?.status_code ?? 0)
const mensaje = (j: BaseResp) => String(j.base_resp?.status_msg || 'sin detalle')

/** Pide el video. Devuelve el task_id de MiniMax. */
export async function pedirVideoMinimax(o: { imagenUrl: string; indicacion: string }): Promise<string> {
  const r = await fetch(`${API}/video_generation`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ model: MODELO, prompt: o.indicacion.slice(0, 1900), first_frame_image: o.imagenUrl, duration: 6, resolution: '768P' }),
    signal: AbortSignal.timeout(20_000),
  })
  const j = (await r.json().catch(() => ({}))) as BaseResp & { task_id?: string }
  // 1008 = saldo insuficiente
  if (r.status === 402 || codigo(j) === 1008 || /balance|insufficient|credit/i.test(codigo(j) ? mensaje(j) : ''))
    throw new SinCreditoMinimax(`Hailuo (MiniMax) no tiene saldo: ${mensaje(j)}`)
  if (codigo(j) === 1004 || r.status === 401) throw new Error(`MiniMax rechazó la clave (MINIMAX_API_KEY): ${mensaje(j)}`)
  if (!r.ok || codigo(j) !== 0 || !j.task_id) throw new Error(`Hailuo no tomó el pedido (${r.status}, ${codigo(j)}): ${mensaje(j)}`)
  return String(j.task_id)
}

/** Cómo va un video */
export async function consultarVideoMinimax(tarea: string): Promise<EstadoVideo> {
  const r = await fetch(`${API}/query/video_generation?task_id=${encodeURIComponent(tarea)}`, { headers: headers(), signal: AbortSignal.timeout(15_000) })
  const j = (await r.json().catch(() => ({}))) as BaseResp & { status?: string; file_id?: string | number }
  if (!r.ok || codigo(j) !== 0) return { estado: 'error', error: `MiniMax respondió ${r.status} (${codigo(j)}): ${mensaje(j)}` }
  if (j.status === 'Fail') return { estado: 'error', error: 'Hailuo no pudo hacer el video.' }
  if (j.status !== 'Success') return { estado: 'generando' }
  if (!j.file_id) return { estado: 'error', error: 'Hailuo terminó pero no devolvió el video.' }
  const f = await fetch(`${API}/files/retrieve?file_id=${encodeURIComponent(String(j.file_id))}`, { headers: headers(), signal: AbortSignal.timeout(15_000) })
  const a = (await f.json().catch(() => ({}))) as BaseResp & { file?: { download_url?: string } }
  const url = a.file?.download_url
  if (!f.ok || !url) return { estado: 'error', error: `No se pudo bajar el video de Hailuo (${f.status}): ${mensaje(a)}` }
  return { estado: 'listo', url }
}
