import { useEffect, useState, type ChangeEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ImagePlus, Loader2, PencilRuler, X } from 'lucide-react'
import type { Video } from '../../types/db'
import { Button } from '../../components/ui/Button'
import { Field, Textarea } from '../../components/ui/Field'
import { ErrorBox } from '../../components/ui/ErrorBox'
import { corregirVideo, linksReferencias, useVersiones, type ImagenRef } from './useVideos'

const MAX_IMAGENES = 8
const CUADROS_POR_VIDEO = 4

/** Un lienzo → JPEG en base64 (sin el prefijo), con el lado más largo a 1280 px */
function aJpeg(fuente: CanvasImageSource, ancho: number, alto: number): string {
  const esc = Math.min(1, 1280 / Math.max(ancho, alto))
  const cv = document.createElement('canvas')
  cv.width = Math.round(ancho * esc)
  cv.height = Math.round(alto * esc)
  cv.getContext('2d')!.drawImage(fuente, 0, 0, cv.width, cv.height)
  return cv.toDataURL('image/jpeg', 0.8).split(',')[1]
}

async function deImagen(f: File): Promise<string> {
  const bmp = await createImageBitmap(f)
  const r = aJpeg(bmp, bmp.width, bmp.height)
  bmp.close()
  return r
}

/** De un video de referencia saca 4 cuadros repartidos (al 15, 40, 65 y 90%): Claude ve cómo arranca, sigue y termina */
async function deVideo(f: File): Promise<string[]> {
  const url = URL.createObjectURL(f)
  const v = document.createElement('video')
  v.muted = true
  v.playsInline = true
  v.preload = 'auto'
  v.src = url
  try {
    await new Promise<void>((ok, mal) => {
      v.onloadedmetadata = () => ok()
      v.onerror = () => mal(new Error(`No pude abrir el video "${f.name}".`))
    })
    const cuadros: string[] = []
    for (const p of [0.15, 0.4, 0.65, 0.9].slice(0, CUADROS_POR_VIDEO)) {
      await new Promise<void>((ok) => {
        v.onseeked = () => ok()
        v.currentTime = Math.max(0, (v.duration || 1) * p)
      })
      cuadros.push(aJpeg(v, v.videoWidth, v.videoHeight))
    }
    return cuadros
  } finally {
    URL.revokeObjectURL(url)
  }
}

/**
 * Debajo de cada video: qué cambiar (texto), links y fotos o videos de referencia. Arma una versión nueva con esas
 * correcciones (el original queda) y lleva a ella. Si el video ya es una corrección, muestra de dónde sale y qué se pidió.
 */
export function CorreccionesVideo({ video }: { video: Video }) {
  const navigate = useNavigate()
  const versiones = useVersiones(video.id)
  const [texto, setTexto] = useState('')
  const [links, setLinks] = useState('')
  const [imagenes, setImagenes] = useState<{ data: string; origen: string }[]>([])
  const [leyendo, setLeyendo] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [refsPedidas, setRefsPedidas] = useState<string[]>([])

  useEffect(() => {
    linksReferencias(video.correcciones?.imagenes ?? []).then(setRefsPedidas).catch(() => {})
  }, [video.correcciones?.imagenes])

  const sumar = async (ev: ChangeEvent<HTMLInputElement>) => {
    const archivos = Array.from(ev.target.files ?? [])
    ev.target.value = ''
    if (!archivos.length) return
    setLeyendo(true)
    setError(null)
    try {
      const nuevas: { data: string; origen: string }[] = []
      for (const f of archivos) {
        if (f.type.startsWith('video/')) for (const d of await deVideo(f)) nuevas.push({ data: d, origen: f.name })
        else if (f.type.startsWith('image/')) nuevas.push({ data: await deImagen(f), origen: f.name })
      }
      setImagenes((xs) => {
        const todas = [...xs, ...nuevas]
        if (todas.length > MAX_IMAGENES) setError(`Van las primeras ${MAX_IMAGENES} imágenes (de cada video saco ${CUADROS_POR_VIDEO} cuadros).`)
        return todas.slice(0, MAX_IMAGENES)
      })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No pude leer ese archivo.')
    } finally {
      setLeyendo(false)
    }
  }

  const rehacer = async () => {
    setEnviando(true)
    setError(null)
    try {
      const id = await corregirVideo(video.id, {
        texto: texto.trim(),
        links: links.split(/\s+/).filter((l) => /^https?:\/\//.test(l)),
        imagenes: imagenes.map((im): ImagenRef => ({ media_type: 'image/jpeg', data: im.data })),
      })
      navigate(`/videos/${id}`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo pedir la corrección.')
      setEnviando(false)
    }
  }

  const c = video.correcciones
  /** Hecho a mano (archivo del sitio, sin guion): no se corrige con Claude, solo se muestra de dónde sale */
  const aMano = !video.guion
  const hayAlgo = texto.trim() || imagenes.length || /https?:\/\//.test(links)

  return (
    <section className="mt-6 rounded-2xl border border-borde bg-superficie p-4 sm:p-5">
      <div className="mb-1 flex items-center gap-2">
        <PencilRuler className="size-5 text-acento-texto" />
        <h2 className="min-w-0 flex-1 text-[19px] font-bold">{aMano ? 'Versión' : 'Correcciones'}</h2>
      </div>

      {video.base_id && c && (
        <div className="mb-4 rounded-xl bg-elevada p-3.5 text-sm">
          <p className="font-semibold">
            {video.pedido_por === 'brixx' ? 'Nueva versión de' : 'Versión corregida de'}{' '}
            <Link to={`/videos/${video.base_id}`} className="text-acento-texto hover:underline">
              el video anterior
            </Link>
          </p>
          {c.texto && <p className="mt-1 whitespace-pre-line text-suave">{c.texto}</p>}
          {c.links.length > 0 && (
            <p className="mt-1 text-tenue">
              {c.links.map((l) => (
                <a key={l} href={l} target="_blank" rel="noreferrer" className="mr-2 text-acento-texto hover:underline">
                  {l.replace(/^https?:\/\/(www\.)?/, '').slice(0, 40)}
                </a>
              ))}
            </p>
          )}
          {refsPedidas.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {refsPedidas.map((u) => (
                <img key={u} src={u} alt="Referencia" className="h-16 rounded-lg border border-borde object-cover" />
              ))}
            </div>
          )}
        </div>
      )}

      {versiones.length > 0 && (
        <div className="mb-4 text-sm">
          <p className="mb-1 text-tenue">Versiones de este video:</p>
          <ul className="flex flex-col gap-1">
            {versiones.map((x) => (
              <li key={x.id}>
                <Link to={`/videos/${x.id}`} className="text-acento-texto hover:underline">
                  {new Date(x.created_at).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })}
                  {x.pedido_por === 'brixx' ? ' · nueva versión' : ''}
                  {x.correcciones?.texto ? ` · ${x.correcciones.texto.slice(0, 70)}${x.correcciones.texto.length > 70 ? '…' : ''}` : ''}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      {!aMano && (
      <>
      <p className="mb-3 text-sm text-tenue">
        Escribí qué cambiar y sumá referencias si querés. Se arma una versión nueva y esta queda guardada. Claude cambia el guion: las
        escenas, los textos, las charlas, el orden y la narración. De los videos de referencia saca {CUADROS_POR_VIDEO} cuadros y los mira.
      </p>
      <div className="flex flex-col gap-3">
        <Field label="Qué cambiar">
          <Textarea
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            rows={4}
            placeholder='Ej.: "Más didáctico: mostrá cómo los WhatsApp pasan al panel y después el panel completo. Sacá la escena de beneficios."'
          />
        </Field>
        <Field label="Links de referencia (opcional)" ayuda="Uno por línea.">
          <Textarea value={links} onChange={(e) => setLinks(e.target.value)} rows={2} placeholder="https://…" />
        </Field>
        <div>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-[11px] border border-borde-fuerte px-4 py-2.5 text-sm font-semibold hover:border-tenue">
            {leyendo ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />} Sumar fotos o videos de referencia
            <input type="file" accept="image/*,video/*" multiple className="sr-only" onChange={sumar} disabled={leyendo || imagenes.length >= MAX_IMAGENES} />
          </label>
          {imagenes.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {imagenes.map((im, k) => (
                <div key={k} className="relative">
                  <img src={`data:image/jpeg;base64,${im.data}`} alt={im.origen} title={im.origen} className="h-20 rounded-lg border border-borde object-cover" />
                  <button
                    type="button"
                    onClick={() => setImagenes((xs) => xs.filter((_, j) => j !== k))}
                    className="absolute -top-2 -right-2 grid size-6 place-items-center rounded-full bg-fondo text-tenue ring-1 ring-borde hover:text-texto"
                    aria-label="Sacar esta referencia"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
        {error && <ErrorBox mensaje={error} />}
        <div>
          <Button onClick={rehacer} disabled={!hayAlgo || enviando || leyendo}>
            {enviando ? <Loader2 className="size-4 animate-spin" /> : <PencilRuler className="size-4" />} Rehacer el video con estas correcciones
          </Button>
        </div>
      </div>
      </>
      )}
    </section>
  )
}
