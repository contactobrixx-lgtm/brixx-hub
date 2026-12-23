import {
  ALL_FORMATS,
  AudioBufferSink,
  AudioBufferSource,
  BlobSource,
  BufferTarget,
  CanvasSink,
  CanvasSource,
  canEncodeAudio,
  canEncodeVideo,
  Input,
  EncodedPacketSink,
  Mp4OutputFormat,
  Output,
  WebMOutputFormat,
  type InputAudioTrack,
  type InputVideoTrack,
} from 'mediabunny'
import { ALTO, ANCHO, cargarLetra, dibujarCapa, dibujarCierre, dibujarPortada, type Capa } from './dibujo'
import { armarLinea, CIERRE, type Palabra, type PlanReel } from './linea'

/**
 * El motor de los reels: lee los videos crudos y arma el MP4 con WebCodecs, todo en el navegador (el crudo nunca se sube).
 * Más rápido que grabar la pantalla y sin depender de que la pestaña esté a la vista.
 */
const CPS = 30
const HZ = 48_000
const TOPE_CRUDO = 600
const TOPE_ARCHIVO = 47 * 1024 * 1024
export const MAX_CLIPS = 8

export class Cancelado extends Error {}
const parar = (s: AbortSignal) => {
  if (s.aborted) throw new Cancelado('Cancelado')
}

export interface Clip {
  archivo: File
  entrada: Input
  video: InputVideoTrack
  audio: InputAudioTrack | null
  dura: number
  arranca: number
}

export async function abrirClips(archivos: File[]): Promise<Clip[]> {
  if (!('VideoEncoder' in window) || !(await canEncodeVideo('avc', { width: ANCHO, height: ALTO })) || !(await canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: HZ })))
    throw new Error('Este navegador no puede armar videos. Abrí el hub en Chrome o Edge, en la compu.')
  if (archivos.length > MAX_CLIPS) throw new Error(`Elegí hasta ${MAX_CLIPS} videos por reel.`)
  const clips: Clip[] = []
  try {
    for (const archivo of archivos) {
      const entrada = new Input({ source: new BlobSource(archivo), formats: ALL_FORMATS })
      const video = await entrada.getPrimaryVideoTrack().catch(() => null)
      if (!video) {
        entrada.dispose()
        throw new Error(`"${archivo.name}" no es un video que se pueda leer.`)
      }
      const audio = await entrada.getPrimaryAudioTrack()
      const arranca = await video.getFirstTimestamp()
      clips.push({ archivo, entrada, video, audio: audio && (await audio.canDecode()) ? audio : null, arranca, dura: (await video.computeDuration()) - arranca })
      if (!(await video.canDecode()))
        throw new Error(`Este navegador no puede abrir "${archivo.name}". Si es de un iPhone, en Ajustes → Cámara → Formatos elegí "El más compatible", o mandalo por WhatsApp como video y usá ese.`)
    }
    if (clips.reduce((a, c) => a + c.dura, 0) > TOPE_CRUDO) throw new Error('Los videos suman más de 10 minutos. Elegí los mejores.')
    return clips
  } catch (e) {
    cerrarClips(clips)
    throw e
  }
}
export const cerrarClips = (clips: Clip[]) => clips.forEach((c) => c.entrada.dispose())

/** Pone un pedazo del audio de un clip en una mezcla, con un fundido mínimo para que el corte no haga "clic" */
async function ponerAudio(ctx: OfflineAudioContext, salida: AudioNode, clip: Clip, desde: number, hasta: number, en: number) {
  if (!clip.audio) return
  const g = ctx.createGain()
  const f = Math.min(0.012, (hasta - desde) / 4)
  g.gain.setValueAtTime(0, en)
  g.gain.linearRampToValueAtTime(1, en + f)
  g.gain.setValueAtTime(1, en + hasta - desde - f)
  g.gain.linearRampToValueAtTime(0, en + hasta - desde)
  g.connect(salida)
  for await (const { buffer, timestamp } of new AudioBufferSink(clip.audio).buffers(clip.arranca + desde, clip.arranca + hasta)) {
    const pos = timestamp - clip.arranca - desde
    const saltea = Math.max(0, -pos)
    if (saltea >= buffer.duration || pos >= hasta - desde) continue
    const n = ctx.createBufferSource()
    n.buffer = buffer
    n.connect(g)
    n.start(en + Math.max(0, pos), saltea)
  }
}

async function aArchivo(format: Mp4OutputFormat | WebMOutputFormat, armar: (o: Output<Mp4OutputFormat | WebMOutputFormat, BufferTarget>) => Promise<void>) {
  const salida = new Output({ format, target: new BufferTarget() })
  try {
    await armar(salida)
    await salida.finalize()
  } catch (e) {
    if (salida.state !== 'finalized') await salida.cancel().catch(() => {})
    throw e
  }
  return salida.target.buffer!
}

const aBase64 = (b: Blob) =>
  new Promise<string>((ok, mal) => {
    const l = new FileReader()
    l.onload = () => ok(String(l.result).split(',')[1])
    l.onerror = () => mal(new Error('No se pudo leer el video.'))
    l.readAsDataURL(b)
  })

/** El audio de todos los clips, uno atrás del otro, liviano: solo para transcribirlo */
export async function audioParaTranscribir(clips: Clip[], signal: AbortSignal): Promise<string | null> {
  if (!clips.some((c) => c.audio)) return null
  const total = clips.reduce((a, c) => a + c.dura, 0)
  const ctx = new OfflineAudioContext(1, Math.ceil(total * HZ), HZ)
  let en = 0
  for (const c of clips) {
    parar(signal)
    await ponerAudio(ctx, ctx.destination, c, 0, c.dura, en)
    en += c.dura
  }
  const mezcla = await ctx.startRendering()
  const pista = new AudioBufferSource({ codec: 'opus', bitrate: 48_000 })
  const datos = await aArchivo(new WebMOutputFormat(), async (o) => {
    o.addAudioTrack(pista)
    await o.start()
    await pista.add(mezcla)
    pista.close()
  })
  return aBase64(new Blob([datos]))
}

/** Cuadros repartidos por los clips, para que Claude vea de qué se trata */
export async function cuadrosDeMuestra(clips: Clip[], signal: AbortSignal): Promise<{ s: number; jpg: string }[]> {
  const total = clips.reduce((a, c) => a + c.dura, 0)
  const cada = Math.max(1.2, total / 16)
  const r: { s: number; jpg: string }[] = []
  let base = 0
  for (const c of clips) {
    const n = Math.max(1, Math.min(16 - r.length, Math.round(c.dura / cada)))
    const ancho = (await c.video.getDisplayWidth()) >= (await c.video.getDisplayHeight()) ? 512 : 320
    const sink = new CanvasSink(c.video, { width: ancho })
    const paquetes = new EncodedPacketSink(c.video)
    for (let i = 0; i < n; i++) {
      parar(signal)
      let s = (c.dura * (i + 0.5)) / n
      // Un cuadro clave cercano se lee enseguida; llegar justo al segundo obliga a decodificar todo lo de antes
      const clave = (await paquetes.getKeyPacket(c.arranca + s))?.timestamp
      if (clave != null && c.arranca + s - clave < 1.2) s = Math.max(0, clave - c.arranca)
      const w = await sink.getCanvas(c.arranca + s)
      if (!w) continue
      const blob = await jpeg(w.canvas, 0.72)
      r.push({ s: base + s, jpg: await aBase64(blob) })
    }
    base += c.dura
    if (r.length >= 16) break
  }
  return r
}

const jpeg = (l: HTMLCanvasElement | OffscreenCanvas, calidad: number) =>
  l instanceof HTMLCanvasElement
    ? new Promise<Blob>((ok, mal) => l.toBlob((b) => (b ? ok(b) : mal(new Error('No se pudo sacar la imagen.'))), 'image/jpeg', calidad))
    : l.convertToBlob({ type: 'image/jpeg', quality: calidad })

function lienzo() {
  const l = document.createElement('canvas')
  l.width = ANCHO
  l.height = ALTO
  return { l, c: l.getContext('2d', { alpha: false })! }
}

/** El cuadro del clip llenando la pantalla vertical, con el encuadre elegido */
function dibujarVideo(c: CanvasRenderingContext2D, cuadro: HTMLCanvasElement | OffscreenCanvas, encuadre: number, zoom: number) {
  const k = Math.max(ANCHO / cuadro.width, ALTO / cuadro.height) * zoom
  const w = cuadro.width * k
  const h = cuadro.height * k
  const x = Math.min(0, Math.max(ANCHO - w, ANCHO / 2 - (encuadre / 100) * w))
  c.drawImage(cuadro, x, (ALTO - h) / 2, w, h)
}
/** Se decodifica del tamaño justo para llenar 1080×1920: un video 4K no ocupa memoria de más */
async function sinkDe(c: Clip) {
  const w = await c.video.getDisplayWidth()
  const h = await c.video.getDisplayHeight()
  const k = Math.min(1, Math.max(ANCHO / w, ALTO / h) * 1.06)
  return new CanvasSink(c.video, { width: Math.round(w * k), height: Math.round(h * k), fit: 'fill', poolSize: 2 })
}

async function mezclar(clips: Clip[], cortes: ReturnType<typeof armarLinea>['cortes'], dura: number, total: number, musica: AudioBuffer | null, signal: AbortSignal) {
  const ctx = new OfflineAudioContext(2, Math.ceil(total * HZ), HZ)
  const voz = ctx.createDynamicsCompressor()
  voz.threshold.value = -24
  voz.ratio.value = 3
  voz.connect(ctx.destination)
  for (const k of cortes) {
    parar(signal)
    await ponerAudio(ctx, voz, clips[k.clip], k.desde, k.hasta, k.inicio)
  }
  const base = await ctx.startRendering()
  // Volumen parejo entre videos: el promedio de lo que suena, a un nivel de redes, sin pasarse del máximo
  let suma = 0
  let n = 0
  let pico = 0
  const d = base.getChannelData(0)
  for (let i = 0; i < d.length; i += 480) {
    let e = 0
    const z = Math.min(d.length, i + 480)
    for (let j = i; j < z; j++) {
      e += d[j] * d[j]
      pico = Math.max(pico, Math.abs(d[j]))
    }
    e /= z - i
    if (e > 1e-5) {
      suma += e
      n++
    }
  }
  const sube = n ? Math.min(6, 0.14 / Math.sqrt(suma / n)) : 1
  const fin = new OfflineAudioContext(2, base.length, HZ)
  const tope = fin.createDynamicsCompressor()
  tope.threshold.value = -4
  tope.knee.value = 0
  tope.ratio.value = 20
  tope.attack.value = 0.002
  tope.release.value = 0.08
  const baja = fin.createGain()
  baja.gain.value = 0.84
  tope.connect(baja).connect(fin.destination)
  const v = fin.createBufferSource()
  v.buffer = base
  const gv = fin.createGain()
  gv.gain.value = sube
  v.connect(gv).connect(tope)
  v.start()
  if (musica) {
    const m = fin.createBufferSource()
    m.buffer = musica
    m.loop = true
    const g = fin.createGain()
    const nivel = pico > 0.02 && n > 20 ? 0.13 : 0.6
    g.gain.setValueAtTime(nivel, 0)
    g.gain.setValueAtTime(nivel, Math.max(0, dura))
    g.gain.linearRampToValueAtTime(0, total)
    m.connect(g).connect(tope)
    m.start()
  }
  return fin.startRendering()
}

export interface Reel {
  video: Blob
  portada: Blob
  dura: number
}

export async function armarReel(o: {
  clips: Clip[]
  palabras: Palabra[]
  plan: PlanReel
  capa: Capa
  musica: AudioBuffer | null
  avance: (n: number) => void
  signal: AbortSignal
}): Promise<Reel> {
  const { clips, plan, capa, signal } = o
  const { cortes, subtitulos, dura } = armarLinea(
    plan,
    o.palabras,
    clips.map((c) => c.dura),
  )
  if (!cortes.length) throw new Error('El reel quedó vacío. Dejá al menos una parte.')
  await cargarLetra(capa.estilo)
  const cierre = capa.estilo.cierre.trim() || plan.cierre
  const cuadros = Math.round(dura * CPS)
  const cuadrosCierre = cierre ? CIERRE * CPS : 0
  const total = (cuadros + cuadrosCierre) / CPS
  const { l, c } = lienzo()
  const sinks = new Map<number, CanvasSink>()
  const sink = async (i: number) => {
    const s = sinks.get(i) ?? (await sinkDe(clips[i]))
    sinks.set(i, s)
    return s
  }

  // Portada
  let clip = 0
  let s = plan.tapa
  while (clip < clips.length - 1 && s >= clips[clip].dura) s -= clips[clip++].dura
  const cuadro = await (await sink(clip)).getCanvas(clips[clip].arranca + Math.min(s, Math.max(0, clips[clip].dura - 0.05)))
  if (cuadro) dibujarVideo(c, cuadro.canvas, plan.encuadres[clip] ?? 50, 1)
  dibujarPortada(c, capa)
  const portada = await jpeg(l, 0.9)

  const audio = await mezclar(clips, cortes, dura, total, o.musica, signal)
  parar(signal)
  const pistaV = new CanvasSource(l, { codec: 'avc', bitrate: Math.min(7_000_000, Math.floor((TOPE_ARCHIVO * 8) / total) - 200_000), keyFrameInterval: 2 })
  const pistaA = new AudioBufferSource({ codec: 'aac', bitrate: 160_000 })
  const datos = await aArchivo(new Mp4OutputFormat({ fastStart: 'in-memory' }), async (salida) => {
    salida.addVideoTrack(pistaV, { frameRate: CPS })
    salida.addAudioTrack(pistaA)
    await salida.start()
    await pistaA.add(audio)
    pistaA.close()
    let n = 0
    for (const [i, k] of cortes.entries()) {
      const fin = Math.min(cuadros, Math.round((k.inicio + k.hasta - k.desde) * CPS))
      const desde = n
      const origen = clips[k.clip].arranca + k.desde
      const tiempos = Array.from({ length: Math.max(0, fin - desde) }, (_, j) => origen + Math.max(0, (desde + j) / CPS - k.inicio))
      const mismo = cortes.findIndex((x) => x.tramo === k.tramo && x.texto === k.texto && x.texto)
      const frase = k.texto ? { texto: k.texto, desde: cortes[mismo].inicio } : null
      for await (const w of (await sink(k.clip)).canvasesAtTimestamps(tiempos)) {
        parar(signal)
        const t = n / CPS
        // Un corte sí y otro no va más cerca (disimula el salto) y todos avanzan apenas
        const zoom = (i % 2 ? 1.09 : 1) + 0.025 * Math.min(1, (t - k.inicio) / 4)
        if (w) dibujarVideo(c, w.canvas, plan.encuadres[k.clip] ?? 50, zoom)
        dibujarCapa(c, capa, t, subtitulos, frase)
        await pistaV.add(t, 1 / CPS)
        n++
        if (n % 10 === 0) o.avance(n / (cuadros + cuadrosCierre))
      }
    }
    for (let j = 0; j < cuadrosCierre; j++, n++) {
      parar(signal)
      dibujarCierre(c, capa, cierre, j / CPS)
      await pistaV.add(n / CPS, 1 / CPS)
    }
    pistaV.close()
  })
  o.avance(1)
  const video = new Blob([datos], { type: 'video/mp4' })
  if (video.size > 50 * 1024 * 1024) throw new Error('El reel pesa más de 50 MB. Sacá alguna parte.')
  return { video, portada, dura: total }
}

/** Una canción propia o libre de derechos, para poner bajita de fondo */
export async function leerMusica(archivo: File): Promise<AudioBuffer> {
  if (archivo.size > 30 * 1024 * 1024) throw new Error('La música pesa más de 30 MB.')
  try {
    return await new OfflineAudioContext(2, HZ, HZ).decodeAudioData(await archivo.arrayBuffer())
  } catch {
    throw new Error(`"${archivo.name}" no se puede leer como música.`)
  }
}
