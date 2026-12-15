import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, Clapperboard, Copy, ExternalLink, FolderDown, ImagePlus, Loader2, RotateCcw, Sofa, Sparkles, X } from 'lucide-react'
import { Modal } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { Field, Input, Textarea } from '../../components/ui/Field'
import { Segmentado } from '../../components/ui/Badge'
import {
  NOMBRE_PROVEEDOR_VIDEO as NOMBRE_PROVEEDOR,
  PROVEEDORES_VIDEO,
  proveedoresDisponibles,
  textoComparar,
  type DemoArmada,
  type MaterialDemo,
  type PlantillaDemo,
  type ProveedoresVideo,
  type ProveedorVideo,
  type VideoDemo,
} from '../../types/db'
import { demoColgada, linkDemo, linkRevision, urlDemos, type useDemosCliente } from './useDemos'
import { RenderizarDemo } from './RenderizarDemo'

type Acciones = Pick<
  ReturnType<typeof useDemosCliente>,
  | 'subirMaterial'
  | 'rehacer'
  | 'importarDrive'
  | 'pedirVideo'
  | 'elegirVideo'
  | 'proveedoresVideo'
  | 'quitarArchivo'
  | 'restaurar'
  | 'subirImagen'
  | 'proveedoresRender'
  | 'ambientesRender'
  | 'pedidosRender'
  | 'renderizar'
  | 'renderManual'
  | 'borrarRender'
>

/** Variantes del servicio de landings premium (en sincronía con PLANTILLAS de la función) */
const PLANTILLAS: { valor: PlantillaDemo; label: string; ayuda: string }[] = [
  { valor: 'general', label: 'General', ayuda: 'Cualquier negocio: mapa, reservas o catálogo.' },
  { valor: 'arquitectura', label: 'Arquitectura', ayuda: 'Estudios y arquitectos: obras, proceso y primera reunión.' },
  { valor: 'inmobiliaria', label: 'Inmobiliaria', ayuda: 'Desarrolladoras y real estate: unidades con disponibilidad y plan de pago, avance de obra y visitas.' },
]

/** Lo que mira Claude por demo (en sincronía con MAX_MATERIAL de la función) */
const MAX_MATERIAL = 20

/**
 * Material del cliente para una demo armada: fotos reales, bocetos, planos, mockups o referencias de estilo.
 * "Mejorar la demo" se la manda a Claude, que la mira y rehace la demo (colores, textos, portada y galería).
 * Cada foto guardada puede pedir un video 3D con IA: Runway, Higgsfield o Hailuo, el que tenga clave y crédito; si
 * hay más de uno, se elige uno o se piden todos para comparar y quedarse con el mejor. Sin claves, la demo igual mueve las
 * fotos con el efecto "cine" (en código, gratis).
 */

const proveedorDe = (v: VideoDemo): ProveedorVideo => v.proveedor ?? 'runway'

/** Cómo está cada proveedor de videos 3D, en pocas palabras */
function EstadoProveedores({ p }: { p: ProveedoresVideo }) {
  const texto = (k: ProveedorVideo) => {
    const x = p[k]
    if (!x?.configurado) return 'sin clave'
    if (!x.disponible) return 'sin crédito'
    return x.creditos != null ? `${x.creditos.toLocaleString('es-AR')} créditos` : 'disponible'
  }
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-tenue">
      <span className="font-semibold text-suave">Videos 3D con IA:</span>
      {PROVEEDORES_VIDEO.map((k) => (
        <span key={k} className="inline-flex items-center gap-1.5">
          <span className={`size-1.5 rounded-full ${p[k]?.disponible ? 'bg-ok' : p[k]?.configurado ? 'bg-aviso' : 'bg-borde-fuerte'}`} />
          {NOMBRE_PROVEEDOR[k]} · {texto(k)}
        </span>
      ))}
    </p>
  )
}
export function MaterialDemoForm({ demo, acciones, onCerrar }: { demo: DemoArmada; acciones: Acciones; onCerrar: () => void }) {
  const [lista, setLista] = useState<MaterialDemo[]>(demo.material)
  const [instrucciones, setInstrucciones] = useState('')
  const [plantilla, setPlantilla] = useState<PlantillaDemo>(demo.plantilla ?? 'general')
  const [drive, setDrive] = useState('')
  const [importando, setImportando] = useState(false)
  const [copiado, setCopiado] = useState(false)
  const [volviendo, setVolviendo] = useState<string | null>(null)
  const [subiendo, setSubiendo] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [pidiendo, setPidiendo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [prov, setProv] = useState<ProveedoresVideo | null>(null)
  /** Foto cuyo menú de proveedor está abierto (cuando los dos tienen crédito) */
  const [eligiendo, setEligiendo] = useState<string | null>(null)
  const [renderizando, setRenderizando] = useState(false)
  const archivos = useRef<HTMLInputElement>(null)
  const { proveedoresVideo } = acciones
  useEffect(() => {
    proveedoresVideo().then(setProv).catch(() => null)
  }, [proveedoresVideo])
  const disponibles = proveedoresDisponibles(prov)

  const guardadas = new Set(demo.material.map((m) => m.path))
  // Los renders tienen su propia lista: sacarlos del material no borra la foto
  const deRenders = new Set((demo.renders ?? []).map((r) => r.path))
  const nuevas = lista.filter((m) => !guardadas.has(m.path) && !deRenders.has(m.path))
  const armando = demo.estado === 'armando' && !demoColgada(demo)

  const subir = async (files: FileList | null) => {
    if (!files?.length) return
    const elegidos = [...files].slice(0, Math.max(0, MAX_MATERIAL - lista.length))
    if (!elegidos.length) return setError(`Hasta ${MAX_MATERIAL} fotos o videos por demo: sacá alguno para sumar otros.`)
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
    if (!guardadas.has(m.path) && !deRenders.has(m.path)) acciones.quitarArchivo(m.path, m.video).catch(() => null)
  }

  const cerrar = () => {
    // Lo subido y no usado no queda dando vueltas en el bucket
    nuevas.forEach((m) => acciones.quitarArchivo(m.path, m.video).catch(() => null))
    onCerrar()
  }

  const mejorar = async () => {
    setGuardando(true)
    setError(null)
    try {
      await acciones.rehacer(demo.id, lista, instrucciones, plantilla)
      const quitadas = demo.material.filter((m) => !lista.some((x) => x.path === m.path) && !deRenders.has(m.path))
      quitadas.forEach((m) => acciones.quitarArchivo(m.path, m.video).catch(() => null))
      onCerrar()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo rehacer la demo.')
    } finally {
      setGuardando(false)
    }
  }

  /** Trae las fotos y videos de una carpeta o archivo de Drive (compartido como "Cualquier persona con el enlace") */
  const traerDrive = async () => {
    if (!drive.trim()) return
    setImportando(true)
    setError(null)
    setAviso(null)
    try {
      const r = await acciones.importarDrive(demo.id, drive.trim())
      const nuevos = r.material.filter((m) => !lista.some((x) => x.path === m.path))
      setLista((l) => [...l, ...nuevos].slice(0, MAX_MATERIAL))
      setDrive('')
      const partes = [nuevos.length ? `Se sumaron ${nuevos.length} archivo(s) de Drive.` : 'No había archivos nuevos en ese link.', ...r.avisos]
      setAviso(partes.join(' '))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo leer Drive.')
    } finally {
      setImportando(false)
    }
  }

  /** El link de revisión: en el celular abre el menú para compartir; si no, se copia */
  const compartirRevision = async () => {
    const url = `${location.origin}${linkRevision(demo)}`
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: demo.titulo ?? 'Demo', url })
      else {
        await navigator.clipboard.writeText(url)
        setCopiado(true)
        setTimeout(() => setCopiado(false), 2500)
      }
    } catch {
      /* canceló el menú para compartir */
    }
  }

  const volver = async (revisionId: string) => {
    // Doble toque: el primero pide confirmar
    if (volviendo !== revisionId) return setVolviendo(revisionId)
    setError(null)
    try {
      await acciones.restaurar(demo.id, revisionId)
      setVolviendo(null)
      setAviso('Listo: la demo volvió a como estaba antes de ese cambio.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo volver atrás.')
    }
  }

  const video = async (m: MaterialDemo, proveedor?: ProveedorVideo | 'ambos') => {
    setPidiendo(m.path)
    setEligiendo(null)
    setError(null)
    setAviso(null)
    try {
      const avisos = await acciones.pedirVideo(demo.id, m.path, '', proveedor)
      setAviso(
        [
          proveedor === 'ambos'
            ? `Pedí el video en ${disponibles.map((k) => NOMBRE_PROVEEDOR[k]).join(', ').replace(/, ([^,]*)$/, ' y $1')}: tardan unos minutos. Cuando estén, miralos y quedate con el mejor.`
            : 'Video pedido: tarda unos minutos. Cuando esté, aparece en la portada y en la galería de la demo.',
          ...avisos,
        ].join(' '),
      )
      proveedoresVideo().then(setProv).catch(() => null)
    } catch (e) {
      const texto = e instanceof Error ? e.message : 'No se pudo pedir el video.'
      setError(
        /Falta cargar la clave/i.test(texto)
          ? 'Para videos 3D con IA falta cargar la clave de Runway (RUNWAY_API_KEY), de Higgsfield (HIGGSFIELD_API_KEY) o de Hailuo (MINIMAX_API_KEY) en los secrets de Supabase. Mientras tanto, la demo mueve las fotos con el efecto cine.'
          : texto,
      )
    } finally {
      setPidiendo(null)
    }
  }

  const elegir = async (v: VideoDemo) => {
    setError(null)
    try {
      await acciones.elegirVideo(demo.id, v.id)
      setAviso(`Listo: la demo usa el video de ${NOMBRE_PROVEEDOR[proveedorDe(v)]}.`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo elegir el video.')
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
          <Button onClick={mejorar} disabled={guardando || subiendo || importando || armando || (!lista.length && !instrucciones.trim() && plantilla === (demo.plantilla ?? 'general'))}>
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
          para que sea fiel a lo que tiene el cliente: colores, textos, portada, secciones y galería. Los videos se ven en movimiento en la
          página. Mientras se rehace, el link sigue mostrando la versión anterior.
        </p>

        <div className="rounded-xl border border-borde bg-superficie p-3.5">
          <p className="text-sm font-semibold">Que el cliente la revise</p>
          <p className="mt-0.5 text-sm text-tenue">
            Mandale este link: ve la misma página con un panel para pedir cambios y subir fotos, videos, planos o renders. Claude la
            actualiza sola (hasta 8 pedidos por día) y acá queda todo lo que pidió.
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <Button size="sm" onClick={compartirRevision}>
              <Copy className="size-4" /> {copiado ? 'Link copiado' : 'Link para revisión'}
            </Button>
            <a
              href={linkRevision(demo)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-[11px] px-3 text-sm font-semibold text-acento-texto hover:bg-acento-tenue"
            >
              <ExternalLink className="size-4" /> Ver como el cliente
            </a>
          </div>
        </div>

        {armando && (
          <p className="flex items-center gap-2 rounded-xl bg-elevada p-3 text-sm">
            <Loader2 className="size-4 animate-spin" /> Claude está rehaciendo la demo con el material (alrededor de un minuto).
          </p>
        )}

        {prov && <EstadoProveedores p={prov} />}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {lista.map((m) => {
            const vids = demo.videos.filter((v) => v.imagen === m.path)
            // La última comparación sin elegir (varios proveedores a la vez)
            const ultimoGrupo = [...vids].reverse().find((v) => v.grupo)?.grupo
            const comparacion = ultimoGrupo && !vids.some((v) => v.grupo === ultimoGrupo && v.elegido) ? vids.filter((v) => v.grupo === ultimoGrupo) : []
            const generando = vids.some((v) => v.estado === 'generando')
            const listo = [...vids].reverse().find((v) => v.estado === 'listo' && (!v.grupo || v.elegido))
            const fallo = vids.length > 0 && vids.every((v) => v.estado === 'error') ? vids[vids.length - 1] : null
            return (
              <figure key={m.path} className="group relative m-0 min-w-0 overflow-hidden rounded-xl border border-borde bg-elevada">
                <img src={urlDemos(m.path)} alt={m.nombre ?? ''} className="aspect-[4/3] w-full object-cover" loading="lazy" />
                <span className="absolute top-1.5 left-1.5 flex gap-1">
                  {m.video && <span className="rounded-full bg-black/60 px-2 py-0.5 text-[11px] text-white">▶ Video</span>}
                  {m.de === 'cliente' && <span className="rounded-full bg-black/60 px-2 py-0.5 text-[11px] text-white">Del cliente</span>}
                </span>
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
                  ) : comparacion.length > 1 ? (
                    <span className="flex flex-col gap-1">
                      <span className="text-tenue">Compará y quedate con el mejor:</span>
                      {comparacion.map((v) => (
                        <span key={v.id} className="flex min-w-0 items-center justify-between gap-1.5">
                          <span className="min-w-0 truncate font-semibold">{NOMBRE_PROVEEDOR[proveedorDe(v)]}</span>
                          {v.estado === 'generando' ? (
                            <span className="flex items-center gap-1 text-tenue">
                              <Loader2 className="size-3 animate-spin" /> haciendo…
                            </span>
                          ) : v.estado === 'error' ? (
                            <span className="text-peligro" title={v.error}>
                              no salió
                            </span>
                          ) : (
                            <span className="flex shrink-0 items-center gap-2">
                              <a href={urlDemos(v.path!)} target="_blank" rel="noreferrer" className="text-acento-texto hover:underline">
                                ver
                              </a>
                              <button type="button" onClick={() => elegir(v)} className="cursor-pointer font-semibold text-ok hover:underline">
                                usar este
                              </button>
                            </span>
                          )}
                        </span>
                      ))}
                    </span>
                  ) : generando ? (
                    <span className="flex items-center gap-1 text-tenue">
                      <Loader2 className="size-3 animate-spin" /> Haciendo video 3D…
                    </span>
                  ) : m.video ? (
                    <span className="text-tenue">Se ve en movimiento</span>
                  ) : listo ? (
                    <a href={urlDemos(listo.path!)} target="_blank" rel="noreferrer" className="font-semibold text-ok">
                      Video 3D listo{listo.proveedor ? ` (${NOMBRE_PROVEEDOR[listo.proveedor]})` : ''} · ver
                    </a>
                  ) : eligiendo === m.path ? (
                    <span className="flex flex-col items-start gap-1">
                      <button type="button" onClick={() => video(m, 'ambos')} className="cursor-pointer font-semibold text-acento-texto hover:underline">
                        {textoComparar(disponibles.length)}
                      </button>
                      <span className="flex flex-wrap gap-x-2">
                        {disponibles.map((k) => (
                          <button key={k} type="button" onClick={() => video(m, k)} className="cursor-pointer text-suave hover:text-texto hover:underline">
                            Solo {NOMBRE_PROVEEDOR[k]}
                          </button>
                        ))}
                      </span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => (disponibles.length > 1 ? setEligiendo(m.path) : video(m))}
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
          {lista.length < MAX_MATERIAL && (
            <button
              type="button"
              onClick={() => archivos.current?.click()}
              disabled={subiendo}
              className="flex aspect-[4/3] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-borde-fuerte text-sm text-tenue hover:bg-hover hover:text-texto disabled:cursor-default"
            >
              {subiendo ? <Loader2 className="size-5 animate-spin" /> : <ImagePlus className="size-5" />}
              {subiendo ? 'Subiendo…' : 'Sumar fotos o videos'}
            </button>
          )}
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-3 rounded-xl border border-borde bg-superficie p-3.5">
          <Sofa className="size-5 shrink-0 text-acento-texto" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">Renders con IA</p>
            <p className="mt-0.5 text-sm text-tenue">
              ¿No hay fotos todavía? Subí el plano, un boceto o una foto de obra y la IA hace una foto hiperrealista de cada ambiente.
              {(demo.renders ?? []).length > 0 && ` Ya hay ${demo.renders.length}.`}
            </p>
          </div>
          <Button size="sm" onClick={() => setRenderizando(true)}>
            <Sparkles className="size-4" /> Renderizar
          </Button>
        </div>
        {renderizando && (
          <RenderizarDemo
            demo={demo}
            acciones={acciones}
            enLaDemo={new Set(lista.map((m) => m.path))}
            onUsar={(m) => setLista((l) => (l.some((x) => x.path === m.path) ? l : [...l, m].slice(0, MAX_MATERIAL)))}
            onCerrar={() => setRenderizando(false)}
          />
        )}

        <input ref={archivos} type="file" accept="image/*,video/mp4,video/quicktime,video/webm" multiple hidden onChange={(e) => subir(e.target.files)} />

        <Field label="Desde Google Drive" ayuda="Link de una carpeta o archivo compartido como «Cualquier persona con el enlace». Se copian las fotos y videos (hasta 12 por vez).">
          <div className="flex gap-2">
            <Input value={drive} onChange={(e) => setDrive(e.target.value)} placeholder="https://drive.google.com/drive/folders/…" inputMode="url" className="min-w-0 flex-1" />
            <Button variant="secundario" onClick={traerDrive} disabled={!drive.trim() || importando || lista.length >= MAX_MATERIAL}>
              {importando ? <Loader2 className="size-4 animate-spin" /> : <FolderDown className="size-4" />} Traer
            </Button>
          </div>
        </Field>

        <div className="flex flex-col gap-1.5">
          <p className="text-sm font-semibold">Tipo de landing</p>
          <div className="max-w-full overflow-x-auto">
            <Segmentado opciones={PLANTILLAS} valor={plantilla} onChange={setPlantilla} />
          </div>
          <p className="text-xs text-tenue">{PLANTILLAS.find((p) => p.valor === plantilla)?.ayuda} Se aplica al mejorar la demo.</p>
        </div>

        <Field label="Qué querés que cambie (opcional)" ayuda="Por ejemplo: «usá la foto del deck al atardecer en la portada», «más sobrio», «sumá la reserva por persona».">
          <Textarea rows={3} value={instrucciones} onChange={(e) => setInstrucciones(e.target.value)} maxLength={1500} />
        </Field>

        {demo.revisiones.length > 0 && (
          <div>
            <p className="mb-2 text-sm font-semibold">Cambios pedidos</p>
            <ul className="flex flex-col gap-2">
              {[...demo.revisiones].reverse().map((r) => (
                <li key={r.id} className="min-w-0 rounded-xl bg-elevada p-3 text-sm">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className={r.autor === 'cliente' ? 'font-semibold text-naranja' : 'font-semibold'}>
                      {r.autor === 'cliente' ? `Cliente${r.nombre ? ` · ${r.nombre}` : ''}` : (r.nombre ?? 'Socio')}
                    </span>
                    <span className="text-tenue">
                      {new Date(r.fecha).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                    </span>
                    {r.material.length > 0 && <span className="text-tenue">· {r.material.length} archivo(s)</span>}
                    {r.restaurable && (
                      <button
                        type="button"
                        onClick={() => volver(r.id)}
                        className="ml-auto inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-tenue hover:text-texto"
                        title="Vuelve el contenido de la demo a como estaba antes de este cambio"
                      >
                        <RotateCcw className="size-3" /> {volviendo === r.id ? 'Tocá de nuevo para volver' : 'Volver a antes de esto'}
                      </button>
                    )}
                  </div>
                  {r.notas && <p className="mt-1 whitespace-pre-wrap">{r.notas}</p>}
                  {!!r.avisos?.length && <p className="mt-1 text-xs text-naranja">Drive: {r.avisos.join(' ')}</p>}
                  {r.links.length > 0 && (
                    <div className="mt-1 flex min-w-0 flex-col">
                      {r.links.map((l) => (
                        <a key={l} href={l} target="_blank" rel="noreferrer" className="max-w-full truncate text-acento-texto hover:underline">
                          {l}
                        </a>
                      ))}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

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
