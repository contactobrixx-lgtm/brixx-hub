// Proveedor de transcripción: AssemblyAI.
// Para cambiar de proveedor, reemplazar este archivo manteniendo las mismas funciones.

export interface Segmento {
  hablante: string // "A", "B", ...
  inicio_ms: number
  fin_ms: number
  texto: string
}

export type ResultadoTranscripcion =
  | { estado: 'procesando' }
  | { estado: 'error'; error: string }
  | { estado: 'lista'; segmentos: Segmento[]; duracion_seg: number | null }

const API = 'https://api.assemblyai.com/v2'

export const assemblyConfigurado = () => Boolean(Deno.env.get('ASSEMBLYAI_API_KEY'))

function headers() {
  return { authorization: Deno.env.get('ASSEMBLYAI_API_KEY')!, 'content-type': 'application/json' }
}

interface Envio {
  audioUrl: string
  /** Sin webhook, quien lo pidió consulta hasta que termina */
  webhookUrl?: string
  webhookHeader?: { nombre: string; valor: string }
  /** Separar quién habla (por defecto, sí) */
  hablantes?: boolean
}

/** Idiomas que esperamos en los audios de clientes (el primero es el de reserva). */
const IDIOMAS = ['es', 'it', 'en', 'pt']

/**
 * Manda el audio a transcribir. Devuelve el id del trabajo en AssemblyAI.
 * El idioma se detecta solo (hay clientes que hablan italiano, inglés o portugués): forzar 'es'
 * transcribía un audio en italiano como un español sin sentido.
 */
export async function enviarATranscribir({ audioUrl, webhookUrl, webhookHeader, hablantes = true }: Envio): Promise<string> {
  const base = {
    audio_url: audioUrl,
    speaker_labels: hablantes,
    punctuate: true,
    format_text: true,
    ...(webhookUrl && webhookHeader
      ? { webhook_url: webhookUrl, webhook_auth_header_name: webhookHeader.nombre, webhook_auth_header_value: webhookHeader.valor }
      : {}),
  }
  const deteccion = { language_detection: true }
  const opciones = { language_detection_options: { expected_languages: IDIOMAS, fallback_language: IDIOMAS[0] } }
  // De lo más completo a lo más simple: si la API rechaza un pedido (400), se prueba el siguiente.
  // El último fuerza español, como antes, para que nunca quede un audio sin transcribir.
  const intentos = [
    { ...base, ...deteccion, ...opciones, speech_models: ['universal-3-5-pro', 'universal-2'] },
    { ...base, ...deteccion, speech_models: ['universal-3-5-pro', 'universal-2'] },
    { ...base, ...deteccion },
    { ...base, language_code: 'es' },
  ]
  let res!: Response
  for (const cuerpo of intentos) {
    res = await fetch(`${API}/transcript`, { method: 'POST', headers: headers(), body: JSON.stringify(cuerpo) })
    if (res.status !== 400) break
  }
  const json = await res.json().catch(() => ({}))
  if (!res.ok || !json.id) {
    throw new Error(`AssemblyAI rechazó el audio (${res.status}): ${json.error ?? 'sin detalle'}`)
  }
  return json.id as string
}

interface Utterance {
  speaker?: string
  start?: number
  end?: number
  text?: string
}

/** Consulta un trabajo de transcripción. */
export async function consultarTranscripcion(id: string): Promise<ResultadoTranscripcion> {
  const res = await fetch(`${API}/transcript/${encodeURIComponent(id)}`, { headers: headers() })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) return { estado: 'error', error: `AssemblyAI respondió ${res.status}: ${json.error ?? 'sin detalle'}` }
  if (json.status === 'error') return { estado: 'error', error: `AssemblyAI no pudo transcribir: ${json.error ?? 'sin detalle'}` }
  if (json.status !== 'completed') return { estado: 'procesando' }
  return { estado: 'lista', segmentos: aSegmentos(json), duracion_seg: json.audio_duration ? Math.round(json.audio_duration) : null }
}

/** Normaliza la respuesta (exportada para tests). */
export function aSegmentos(json: { utterances?: Utterance[] | null; text?: string | null }): Segmento[] {
  const utt = json.utterances ?? []
  if (utt.length) {
    return utt
      .filter((u) => u.text?.trim())
      .map((u) => ({ hablante: u.speaker || 'A', inicio_ms: u.start ?? 0, fin_ms: u.end ?? 0, texto: u.text!.trim() }))
  }
  // Sin separación de hablantes: un solo bloque
  return json.text?.trim() ? [{ hablante: 'A', inicio_ms: 0, fin_ms: 0, texto: json.text.trim() }] : []
}

// ---- Reels (agentes/reel.ts): audio directo, sin guardarlo en Storage, y el tiempo de cada palabra ----

/** Una palabra con su inicio y su fin en segundos */
export interface Palabra {
  t: string
  i: number
  f: number
}

/** Sube el audio a AssemblyAI y devuelve su dirección (solo sirve para transcribirlo) */
export async function subirAudio(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const res = await fetch(`${API}/upload`, {
    method: 'POST',
    headers: { ...headers(), 'content-type': 'application/octet-stream' },
    body: bytes,
  })
  const json = await res.json().catch(() => ({}))
  if (!res.ok || !json.upload_url) throw new Error(`AssemblyAI no recibió el audio (${res.status}): ${json.error ?? 'sin detalle'}`)
  return json.upload_url as string
}

export async function consultarPalabras(id: string): Promise<{ estado: 'procesando' | 'lista'; palabras?: Palabra[] }> {
  const res = await fetch(`${API}/transcript/${encodeURIComponent(id)}`, { headers: headers() })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(`AssemblyAI respondió ${res.status}: ${json.error ?? 'sin detalle'}`)
  if (json.status === 'error') {
    // Un video sin nadie hablando no es un error: se edita por la imagen
    if (/no spoken audio|no speech|does not (appear to )?contain/i.test(String(json.error))) return { estado: 'lista', palabras: [] }
    throw new Error(`AssemblyAI no pudo transcribir: ${json.error ?? 'sin detalle'}`)
  }
  if (json.status !== 'completed') return { estado: 'procesando' }
  const palabras = ((json.words ?? []) as { text?: string; start?: number; end?: number }[])
    .filter((w) => w.text?.trim())
    .map((w) => ({ t: w.text!.trim(), i: (w.start ?? 0) / 1000, f: (w.end ?? 0) / 1000 }))
  return { estado: 'lista', palabras }
}
