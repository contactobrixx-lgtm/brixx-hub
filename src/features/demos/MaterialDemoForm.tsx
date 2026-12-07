import { useRef, useState } from 'react'
import { AlertTriangle, Clapperboard, ImagePlus, Loader2, Sparkles, X } from 'lucide-react'
import { Modal } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { Field, Textarea } from '../../components/ui/Field'
import type { DemoArmada, MaterialDemo } from '../../types/db'
import { demoColgada, linkDemo, urlDemos, type useDemosCliente } from './useDemos'

type Acciones = Pick<ReturnType<typeof useDemosCliente>, 'subirMaterial' | 'rehacer' | 'pedirVideo' | 'quitarArchivo'>

/**
 * Material del cliente para una demo armada: fotos reales, bocetos, planos, mockups o referencias de estilo.
 * "Mejorar la demo" se la manda a Claude, que la mira y rehace la demo (colores, textos, portada y galería).
 * Cada foto guardada puede pedir un video 3D con IA (Runway); sin la clave, la demo igual mueve las fotos con
 * el efecto "cine" (en código, gratis).
 */
export function MaterialDemoForm({ demo, acciones, onCerrar }: { demo: DemoArmada; acciones: Acciones; onCerrar: () => void }) {
  const [lista, setLista] = useState<MaterialDemo[]>(demo.material)
  const [instrucciones, setInstrucciones] = useState(demo.instrucciones ?? '')
  const [subiendo, setSubiendo] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [pidiendo, setPidiendo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const archivos = useRef<HTMLInputElement>(null)

  const guardadas = new Set(demo.material.map((m) => m.path))
  const nuevas = lista.filter((m) => !guardadas.has(m.path))
  const armando = demo.estado === 'armando' && !demoColgada(demo)

  const subir = async (files: FileList | null) => {
    if (!files?.length) return
    const elegidos = [...files].slice(0, Math.max(0, 12 - lista.length))
    if (!elegidos.length) return setError('Hasta 12 imágenes por demo: sacá alguna para sumar otras.')
    setSubiendo(true)
    setError(null)
    try {
      const subidas = await acciones.subirMaterial(demo.id, elegidos)
      setLista((l) => [...l, ...subidas])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo subir.')
    } finally {
      setSubiendo(false)
      if (archivos.current) archivos.current.value = ''
    }
  }

  const sacar = (m: MaterialDemo) => {
    setLista((l) => l.filter((x) => x.path !== m.path))
    // Las recién subidas se borran ya; las guardadas, cuando se rehace la demo sin ellas
    if (!guardadas.has(m.path)) acciones.quitarArchivo(m.path).catch(() => null)
  }

  const cerrar = () => {
    // Lo subido y no usado no queda dando vueltas en el bucket
    nuevas.forEach((m) => acciones.quitarArchivo(m.path).catch(() => null))
    onCerrar()
  }

  const mejorar = async () => {
    setGuardando(true)
    setError(null)
    try {
      await acciones.rehacer(demo.id, lista, instrucciones)
      const quitadas = demo.material.filter((m) => !lista.some((x) => x.path === m.path))
      quitadas.forEach((m) => acciones.quitarArchivo(m.path).catch(() => null))
      onCerrar()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo rehacer la demo.')
    } finally {
      setGuardando(false)
    }
  }

  const video = async (m: MaterialDemo) => {
    setPidiendo(m.path)
    setError(null)
    setAviso(null)
    try {
      await acciones.pedirVideo(demo.id, m.path, '')
      setAviso('Video pedido: tarda unos minutos. Cuando esté, aparece en la portada y en la galería de la demo.')
    } catch (e) {
      const texto = e instanceof Error ? e.message : 'No se pudo pedir el video.'
      setError(
        /runway/i.test(texto)
          ? 'Para videos 3D con IA falta cargar la clave de Runway (RUNWAY_API_KEY) en los secrets de Supabase. Mientras tanto, la demo mueve las fotos con el efecto cine.'
          : texto,
      )
    } finally {
      setPidiendo(null)
    }
  }

  return (
    <Modal
      abierto
      onCerrar={cerrar}
      titulo="Material del cliente"
      pie={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button variant="secundario" onClick={cerrar}>
            Cerrar
          </Button>
          <Button onClick={mejorar} disabled={guardando || subiendo || armando || (!lista.length && !instrucciones.trim())}>
            {guardando ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />} Mejorar la demo con esto
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        <p className="text-sm text-tenue">
          Subí fotos reales, bocetos, planos, mockups o referencias de estilo. Claude los mira y rehace la demo{' '}
          <a href={linkDemo(demo)} target="_blank" rel="noreferrer" className="text-acento-texto underline-offset-2 hover:underline">
            {demo.titulo ?? demo.solucion}
          </a>{' '}
          para que sea fiel a lo que tiene el cliente: colores, textos, portada y galería. Mientras se rehace, el link sigue mostrando la
          versión anterior.
        </p>

        {armando && (
          <p className="flex items-center gap-2 rounded-xl bg-elevada p-3 text-sm">
            <Loader2 className="size-4 animate-spin" /> Claude está rehaciendo la demo con el material (alrededor de un minuto).
          </p>
        )}

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {lista.map((m) => {
            const vids = demo.videos.filter((v) => v.imagen === m.path)
            const generando = vids.some((v) => v.estado === 'generando')
            const listo = vids.find((v) => v.estado === 'listo')
            const fallo = vids.length > 0 && vids.every((v) => v.estado === 'error') ? vids[vids.length - 1] : null
            return (
              <figure key={m.path} className="group relative m-0 min-w-0 overflow-hidden rounded-xl border border-borde bg-elevada">
                <img src={urlDemos(m.path)} alt={m.nombre ?? ''} className="aspect-[4/3] w-full object-cover" loading="lazy" />
                <button
                  type="button"
                  onClick={() => sacar(m)}
                  className="absolute top-1.5 right-1.5 grid size-8 cursor-pointer place-items-center rounded-full bg-black/60 text-white hover:bg-black/80"
                  title="Sacar esta imagen"
                >
                  <X className="size-4" />
                </button>
                <figcaption className="flex min-w-0 flex-col gap-1 p-2 text-xs">
                  <span className="truncate text-tenue">{m.nombre || 'Imagen'}</span>
                  {!guardadas.has(m.path) ? (
                    <span className="text-tenue">Nueva · se usa al mejorar la demo</span>
                  ) : generando ? (
                    <span className="flex items-center gap-1 text-tenue">
                      <Loader2 className="size-3 animate-spin" /> Haciendo video 3D…
                    </span>
                  ) : listo ? (
                    <a href={urlDemos(listo.path!)} target="_blank" rel="noreferrer" className="font-semibold text-ok">
                      Video 3D listo · ver
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => video(m)}
                      disabled={pidiendo !== null}
                      className="flex cursor-pointer items-center gap-1 text-left font-semibold text-acento-texto hover:underline disabled:opacity-50"
                      title={fallo?.error ?? 'Video corto con movimiento de cámara hecho con IA a partir de esta foto'}
                    >
                      {pidiendo === m.path ? <Loader2 className="size-3 animate-spin" /> : <Clapperboard className="size-3" />}
                      {fallo ? 'No salió · otro video 3D' : 'Video 3D'}
                    </button>
                  )}
                </figcaption>
              </figure>
            )
          })}
          {lista.length < 12 && (
            <button
              type="button"
              onClick={() => archivos.current?.click()}
              disabled={subiendo}
              className="flex aspect-[4/3] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-borde-fuerte text-sm text-tenue hover:bg-hover hover:text-texto disabled:cursor-default"
            >
              {subiendo ? <Loader2 className="size-5 animate-spin" /> : <ImagePlus className="size-5" />}
              {subiendo ? 'Subiendo…' : 'Sumar imágenes'}
            </button>
          )}
        </div>
        <input ref={archivos} type="file" accept="image/*" multiple hidden onChange={(e) => subir(e.target.files)} />

        <Field label="Qué querés que cambie (opcional)" ayuda="Por ejemplo: «usá la foto del deck al atardecer en la portada», «más sobrio», «sumá la reserva por persona».">
          <Textarea rows={3} value={instrucciones} onChange={(e) => setInstrucciones(e.target.value)} maxLength={1500} />
        </Field>

        {aviso && <p className="rounded-xl bg-elevada p-3 text-sm">{aviso}</p>}
        {error && (
          <p className="flex gap-2 rounded-xl bg-peligro-tenue p-3 text-sm text-peligro">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {error}
          </p>
        )}
      </div>
    </Modal>
  )
}
