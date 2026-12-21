import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, CalendarClock, CheckCircle2, ExternalLink, ImagePlus, Layers, Lightbulb, Loader2, Pencil, Plus, RefreshCw, Send, Trash2, Wand2, X } from 'lucide-react'
import { PageHeader } from '../components/layout/PageHeader'
import { Badge, Chip, Segmentado } from '../components/ui/Badge'
import { BotonIcono } from '../components/ui/BotonIcono'
import { Button } from '../components/ui/Button'
import { ConEnlaces } from '../components/ui/ConEnlaces'
import { ErrorBox } from '../components/ui/ErrorBox'
import { Field, Input, Textarea } from '../components/ui/Field'
import { IconoInstagram } from '../components/ui/IconoInstagram'
import { Modal } from '../components/ui/Modal'
import { Spinner } from '../components/ui/Spinner'
import { cn } from '../components/ui/cn'
import { armarHtmlPanel, usePanelPublico } from '../features/redes/panelRedes'
import {
  borrarImagenesRedes,
  escribirTexto,
  ideasDelPanel,
  publicarYa,
  subirImagenRedes,
  TOKEN_PANEL_BRIXX,
  urlRedes,
  useEstadoRedes,
  usePublicacionesRedes,
  type IdeaRedes,
} from '../features/redes/useRedes'
import { errorLegible } from '../lib/format'
import type { EstadoPublicacionRedes, PublicacionRedes } from '../types/db'

type Vista = 'publicaciones' | 'panel'
type Filtro = 'todas' | EstadoPublicacionRedes

const ESTADOS: Record<EstadoPublicacionRedes, { label: string; tono: 'neutro' | 'acento' | 'ok' | 'aviso' | 'peligro' }> = {
  borrador: { label: 'Borrador', tono: 'neutro' },
  programada: { label: 'Programada', tono: 'acento' },
  publicando: { label: 'Publicando…', tono: 'aviso' },
  publicada: { label: 'Publicada', tono: 'ok' },
  error: { label: 'Con error', tono: 'peligro' },
}

const cuando = (iso: string) =>
  new Date(iso).toLocaleString('es-AR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })

/**
 * /redes — el Instagram de brixx: las publicaciones que el hub sube solas a su hora (un socio las arma y las programa)
 * y, en la otra vista, el panel de redes de brixx (la herramienta "Estudio de contenido con IA" con su propia cuenta).
 * Las ideas del panel (los hooks de réplica de cada post) se convierten en publicaciones con un toque.
 */
export function RedesPage() {
  const [vista, setVista] = useState<Vista>('publicaciones')
  const pubs = usePublicacionesRedes()
  const { estado, auto, cambiarAuto } = useEstadoRedes()
  const panel = usePanelPublico(TOKEN_PANEL_BRIXX, true)
  const config = panel.datos?.estado === 'listo' ? panel.datos.config : null
  const ideas = useMemo(() => ideasDelPanel(config), [config])
  const [editando, setEditando] = useState<PublicacionRedes | 'nueva' | null>(null)
  const [idea, setIdea] = useState<IdeaRedes | null>(null)

  const nueva = (i: IdeaRedes | null = null) => {
    setIdea(i)
    setEditando('nueva')
  }

  return (
    <div>
      <PageHeader
        titulo="Redes"
        subtitulo={estado?.usuario ? `@${estado.usuario} · lo que programás sale solo en Instagram a su hora.` : 'El Instagram de brixx: lo que programás sale solo a su hora.'}
        acciones={
          <>
            <Segmentado<Vista>
              opciones={[
                { valor: 'publicaciones', label: 'Publicaciones' },
                { valor: 'panel', label: 'Panel' },
              ]}
              valor={vista}
              onChange={setVista}
            />
            <Button onClick={() => nueva()}>
              <Plus className="size-4" /> Nueva publicación
            </Button>
          </>
        }
      />

      <Conexion estado={estado} auto={auto} cambiarAuto={cambiarAuto} />

      {vista === 'publicaciones' ? (
        <Publicaciones pubs={pubs} ideas={ideas} armandoIdeas={panel.cargando || (!!panel.datos && panel.datos.estado !== 'listo' && panel.datos.estado !== 'error')} onIdea={nueva} onEditar={(p) => (setIdea(null), setEditando(p))} />
      ) : (
        <PanelBrixx panel={panel} />
      )}

      {editando && (
        <FormPublicacion
          pub={editando === 'nueva' ? null : editando}
          idea={idea}
          puede={!!estado?.puede}
          onCerrar={() => setEditando(null)}
          guardar={pubs.guardar}
        />
      )}
    </div>
  )
}

/** Una línea: si Instagram está conectado y puede publicar, cuánto se usó del tope de 24 h y la llave de publicar solo */
function Conexion({ estado, auto, cambiarAuto }: { estado: ReturnType<typeof useEstadoRedes>['estado']; auto: boolean | null; cambiarAuto: (v: boolean) => void }) {
  return (
    <div className="mb-5 flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl border border-borde bg-superficie px-4 py-3">
      <div className="flex min-w-0 flex-1 items-center gap-2.5 text-sm">
        {!estado ? (
          <>
            <Spinner className="size-4" /> <span className="text-tenue">Revisando la conexión con Instagram…</span>
          </>
        ) : estado.puede ? (
          <>
            <CheckCircle2 className="size-4 shrink-0 text-ok" />
            <span className="min-w-0">
              Conectado a <b>@{estado.usuario}</b>
              {estado.usadas != null && <span className="text-tenue"> · {estado.usadas} de {estado.tope} publicaciones en las últimas 24 h</span>}
            </span>
          </>
        ) : (
          <>
            <AlertTriangle className="size-4 shrink-0 text-aviso" />
            <span className="min-w-0 text-suave">
              {estado.usuario ? (
                <>
                  <b>@{estado.usuario}</b> todavía no puede publicar: al usuario del sistema de Meta le falta el permiso <b>instagram_content_publish</b>. Lo
                  programado queda en la cola hasta que lo tenga.
                </>
              ) : (
                <ConEnlaces texto={estado.error ?? 'Instagram no está conectado.'} />
              )}
            </span>
          </>
        )}
      </div>
      <label className="flex shrink-0 cursor-pointer items-center gap-2.5 text-sm text-suave">
        Publicar solo
        <button
          type="button"
          role="switch"
          aria-checked={!!auto}
          disabled={auto == null}
          onClick={() => cambiarAuto(!auto)}
          title={auto ? 'Lo programado sale solo a su hora. Apagalo para pausar todo.' : 'En pausa: lo programado espera hasta que lo prendas.'}
          className={cn('relative h-7 w-12 shrink-0 cursor-pointer rounded-full border transition-colors', auto ? 'border-acento bg-acento' : 'border-borde-fuerte bg-elevada')}
        >
          <span className={cn('absolute top-0.5 size-[22px] rounded-full bg-white shadow transition-all', auto ? 'left-[22px]' : 'left-0.5')} />
        </button>
      </label>
    </div>
  )
}

function Publicaciones({
  pubs,
  ideas,
  armandoIdeas,
  onIdea,
  onEditar,
}: {
  pubs: ReturnType<typeof usePublicacionesRedes>
  ideas: IdeaRedes[]
  armandoIdeas: boolean
  onIdea: (i: IdeaRedes) => void
  onEditar: (p: PublicacionRedes) => void
}) {
  const [filtro, setFiltro] = useState<Filtro>('todas')
  const cuenta = (f: Filtro) => (f === 'todas' ? pubs.filas.length : pubs.filas.filter((p) => p.estado === f).length)
  // Primero lo que viene (programadas por hora), después borradores y errores, y al final lo publicado
  const orden = (p: PublicacionRedes) => ({ publicando: 0, programada: 1, error: 2, borrador: 3, publicada: 4 })[p.estado]
  const lista = pubs.filas
    .filter((p) => filtro === 'todas' || p.estado === filtro)
    .sort((a, b) =>
      orden(a) !== orden(b)
        ? orden(a) - orden(b)
        : a.estado === 'programada'
          ? (a.programada_para ?? '').localeCompare(b.programada_para ?? '')
          : (b.publicada_at ?? b.updated_at).localeCompare(a.publicada_at ?? a.updated_at),
    )

  return (
    <div className="space-y-6">
      <Ideas ideas={ideas} armando={armandoIdeas} onIdea={onIdea} />

      <div className="flex gap-2 overflow-x-auto pb-1">
        {(['todas', 'programada', 'borrador', 'publicada', 'error'] as Filtro[]).map((f) =>
          f === 'todas' || cuenta(f) ? (
            <Chip key={f} activo={filtro === f} onClick={() => setFiltro(f)} cantidad={cuenta(f)}>
              {f === 'todas' ? 'Todas' : f === 'programada' ? 'Programadas' : f === 'borrador' ? 'Borradores' : f === 'publicada' ? 'Publicadas' : 'Con error'}
            </Chip>
          ) : null,
        )}
      </div>

      {pubs.error && <ErrorBox mensaje={pubs.error} />}
      {pubs.cargando ? (
        <Spinner />
      ) : !lista.length ? (
        <p className="rounded-2xl border border-dashed border-borde-fuerte p-8 text-center text-sm text-tenue">
          {pubs.filas.length ? 'No hay publicaciones con este filtro.' : 'Todavía no hay publicaciones. Armá una desde una idea del panel o con "Nueva publicación".'}
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {lista.map((p) => (
            <TarjetaPublicacion key={p.id} p={p} onEditar={() => onEditar(p)} recargar={pubs.recargar} eliminar={pubs.eliminar} />
          ))}
        </div>
      )}
    </div>
  )
}

/** Las ideas del panel de brixx (hooks de réplica de sus mejores posts) en una fila que se desliza */
function Ideas({ ideas, armando, onIdea }: { ideas: IdeaRedes[]; armando: boolean; onIdea: (i: IdeaRedes) => void }) {
  if (!ideas.length)
    return armando ? (
      <p className="flex items-center gap-2 text-sm text-tenue">
        <Loader2 className="size-4 animate-spin" /> Armando el panel de brixx para sacar ideas de sus mejores posts…
      </p>
    ) : null
  return (
    <section>
      <h2 className="mb-2.5 flex items-center gap-2 text-sm font-semibold text-suave">
        <Lightbulb className="size-4 text-aviso" /> Ideas del panel <span className="font-normal text-tenue">· réplicas de los posts con más potencial</span>
      </h2>
      <div className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-2">
        {ideas.slice(0, 12).map((i) => (
          <button
            key={`${i.post}-${i.hook}`}
            type="button"
            onClick={() => onIdea(i)}
            className="group flex w-72 shrink-0 snap-start cursor-pointer items-start gap-3 rounded-2xl border border-borde bg-superficie p-3 text-left transition-colors hover:border-acento"
          >
            <img src={i.img} alt="" className="size-14 shrink-0 rounded-lg object-cover" loading="lazy" />
            <span className="min-w-0 flex-1">
              <span className="line-clamp-2 text-sm leading-snug font-medium">{i.hook}</span>
              <span className="mt-1 flex items-center gap-1.5 text-xs text-tenue">
                <span className="truncate">{i.publico || i.nombre}</span>
                <span className="tabular shrink-0">· {i.potencial}</span>
              </span>
            </span>
            <Plus className="mt-0.5 size-4 shrink-0 text-acento-texto opacity-60 group-hover:opacity-100" />
          </button>
        ))}
      </div>
    </section>
  )
}

function TarjetaPublicacion({
  p,
  onEditar,
  recargar,
  eliminar,
}: {
  p: PublicacionRedes
  onEditar: () => void
  recargar: () => Promise<void>
  eliminar: (id: string) => Promise<void>
}) {
  const [ocupado, setOcupado] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const [borrar, setBorrar] = useState(false)
  const e = ESTADOS[p.estado]
  const editable = p.estado !== 'publicada' && p.estado !== 'publicando'
  const tapa = p.imagenes[0]?.path

  const publicar = async () => {
    setOcupado(true)
    setAviso(null)
    try {
      const r = await publicarYa(p.id)
      if (r.estado === 'error') setAviso(r.error ?? 'No se pudo publicar.')
    } catch (err) {
      setAviso(err instanceof Error ? err.message : 'No se pudo publicar.')
    }
    await recargar()
    setOcupado(false)
  }
  const quitar = async () => {
    if (!borrar) {
      setBorrar(true)
      setTimeout(() => setBorrar(false), 3000)
      return
    }
    await eliminar(p.id)
    // Las fotos de lo publicado ya están en Instagram; las de un borrador no sirven más
    await borrarImagenesRedes(p.imagenes.map((i) => i.path))
  }

  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-borde bg-superficie">
      <div className="relative aspect-[4/5] bg-elevada">
        {tapa ? <img src={urlRedes(tapa)} alt="" className="size-full object-cover" loading="lazy" /> : <div className="grid size-full place-items-center text-tenue">Sin imagen</div>}
        {p.imagenes.length > 1 && (
          <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-black/65 px-2 py-0.5 text-xs text-white">
            <Layers className="size-3" /> {p.imagenes.length}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-3.5">
        <div className="flex items-center gap-2">
          <Badge tono={e.tono}>{e.label}</Badge>
          <span className="min-w-0 truncate text-xs text-tenue">
            {p.estado === 'publicada' && p.publicada_at
              ? cuando(p.publicada_at)
              : p.programada_para && p.estado !== 'borrador'
                ? cuando(p.programada_para)
                : 'Sin fecha'}
          </span>
        </div>
        <p className="line-clamp-3 text-sm whitespace-pre-line text-suave">{p.caption || <span className="text-tenue">Sin texto</span>}</p>
        {(aviso || (p.estado === 'error' && p.error)) && (
          <p className="text-xs text-peligro">
            <ConEnlaces texto={errorLegible(aviso ?? p.error ?? '')} />
          </p>
        )}
        <div className="mt-auto flex items-center gap-0.5 pt-1">
          {editable && (
            <BotonIcono nombre="Editar" onClick={onEditar}>
              <Pencil className="size-4" />
            </BotonIcono>
          )}
          {editable && (
            <BotonIcono nombre={ocupado ? 'Publicando…' : 'Publicar ahora'} onClick={publicar} deshabilitado={ocupado || !tapa}>
              {ocupado ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
            </BotonIcono>
          )}
          {p.permalink && (
            <BotonIcono nombre="Ver en Instagram" href={p.permalink}>
              <ExternalLink className="size-4" />
            </BotonIcono>
          )}
          <span className="flex-1" />
          {p.estado !== 'publicando' && (
            <BotonIcono nombre={borrar ? 'Tocá otra vez para borrar' : p.estado === 'publicada' ? 'Sacar de la lista (en Instagram queda)' : 'Borrar'} tono="peligro" onClick={quitar}>
              <Trash2 className={cn('size-4', borrar && 'animate-pulse')} />
            </BotonIcono>
          )}
        </div>
      </div>
    </article>
  )
}

/** Fecha y hora por defecto: mañana a las 19:00 (el horario con más actividad en Argentina) */
function mananaALas19() {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  d.setHours(19, 0, 0, 0)
  return d
}
const aLocal = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

function FormPublicacion({
  pub,
  idea,
  puede,
  onCerrar,
  guardar,
}: {
  pub: PublicacionRedes | null
  idea: IdeaRedes | null
  puede: boolean
  onCerrar: () => void
  guardar: ReturnType<typeof usePublicacionesRedes>['guardar']
}) {
  const [imagenes, setImagenes] = useState<{ path: string }[]>(pub?.imagenes ?? [])
  const [nuevas, setNuevas] = useState<string[]>([])
  const [tema, setTema] = useState(idea?.hook ?? '')
  const [caption, setCaption] = useState(pub?.caption ?? '')
  const [modo, setModo] = useState<'borrador' | 'programada'>(pub?.estado === 'programada' ? 'programada' : 'borrador')
  const [fecha, setFecha] = useState(aLocal(pub?.programada_para ? new Date(pub.programada_para) : mananaALas19()))
  const [subiendo, setSubiendo] = useState(false)
  const [escribiendo, setEscribiendo] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const archivo = useRef<HTMLInputElement>(null)
  const guardado = useRef(false)

  // Lo que se subió y no se guardó se borra al cerrar
  const nuevasRef = useRef(nuevas)
  nuevasRef.current = nuevas
  useEffect(
    () => () => {
      if (!guardado.current) void borrarImagenesRedes(nuevasRef.current)
    },
    [],
  )

  const agregar = async (lista: FileList | null) => {
    if (!lista?.length) return
    setSubiendo(true)
    setError(null)
    try {
      for (const f of Array.from(lista).slice(0, 10 - imagenes.length)) {
        const path = await subirImagenRedes(f)
        setImagenes((x) => [...x, { path }])
        setNuevas((x) => [...x, path])
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo subir la imagen.')
    }
    setSubiendo(false)
  }

  const escribir = async () => {
    if (!tema.trim()) return setError('Contá en una línea de qué es la publicación.')
    setEscribiendo(true)
    setError(null)
    try {
      setCaption(await escribirTexto(tema, imagenes[0]?.path ?? null))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo escribir el texto.')
    }
    setEscribiendo(false)
  }

  const enviar = async () => {
    setError(null)
    const cuando = new Date(fecha)
    if (modo === 'programada') {
      if (!imagenes.length) return setError('Para programarla le falta al menos una imagen.')
      if (!caption.trim()) return setError('Para programarla le falta el texto.')
      if (Number.isNaN(cuando.getTime())) return setError('Elegí el día y la hora.')
    }
    setGuardando(true)
    try {
      await guardar(
        {
          imagenes,
          caption: caption.trim(),
          estado: modo,
          programada_para: modo === 'programada' ? cuando.toISOString() : null,
          error: null,
          ...(pub ? {} : { origen: idea ? { post: idea.post, hook: idea.hook } : null }),
        },
        pub?.id ?? null,
      )
      guardado.current = true
      // Las fotos que se sacaron de una publicación ya guardada se borran del bucket
      const quedan = new Set(imagenes.map((i) => i.path))
      await borrarImagenesRedes((pub?.imagenes ?? []).map((i) => i.path).filter((x) => !quedan.has(x)))
      onCerrar()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar.')
      setGuardando(false)
    }
  }

  const sacar = (path: string) => {
    setImagenes((x) => x.filter((i) => i.path !== path))
    if (nuevas.includes(path)) {
      setNuevas((x) => x.filter((n) => n !== path))
      void borrarImagenesRedes([path])
    }
  }

  return (
    <Modal
      abierto
      onCerrar={onCerrar}
      titulo={pub ? 'Editar publicación' : 'Nueva publicación'}
      subtitulo={idea ? `Réplica de "${idea.nombre}"` : 'Para el Instagram de brixx'}
      pie={
        <div className="flex gap-2">
          <Button onClick={enviar} disabled={guardando || subiendo}>
            {guardando ? <Loader2 className="size-4 animate-spin" /> : modo === 'programada' ? <CalendarClock className="size-4" /> : null}
            {modo === 'programada' ? 'Programar' : 'Guardar borrador'}
          </Button>
          <Button variant="secundario" onClick={onCerrar}>
            Cancelar
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        <Field label={`Imágenes (${imagenes.length}/10)`} ayuda="Una foto o un carrusel. Se pasan a JPEG y, si son más altas que 4:5, se recortan al centro.">
          <div className="grid grid-cols-4 gap-2">
            {imagenes.map((i, k) => (
              <div key={i.path} className="relative aspect-[4/5] overflow-hidden rounded-lg bg-elevada">
                <img src={urlRedes(i.path)} alt="" className="size-full object-cover" />
                {k === 0 && imagenes.length > 1 && <span className="absolute bottom-1 left-1 rounded bg-black/65 px-1.5 text-[10px] text-white">Tapa</span>}
                <button
                  type="button"
                  onClick={() => sacar(i.path)}
                  aria-label="Sacar"
                  className="absolute top-1 right-1 inline-flex size-6 items-center justify-center rounded-full bg-black/65 text-white hover:bg-black"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            ))}
            {imagenes.length < 10 && (
              <button
                type="button"
                onClick={() => archivo.current?.click()}
                disabled={subiendo}
                className="flex aspect-[4/5] cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-borde-fuerte text-xs text-tenue hover:border-acento hover:text-acento-texto"
              >
                {subiendo ? <Loader2 className="size-5 animate-spin" /> : <ImagePlus className="size-5" />}
                {subiendo ? 'Subiendo…' : 'Agregar'}
              </button>
            )}
          </div>
          <input ref={archivo} type="file" accept="image/*" multiple hidden onChange={(e) => (void agregar(e.target.files), (e.target.value = ''))} />
        </Field>

        <Field label="De qué se trata">
          <div className="flex gap-2">
            <Input value={tema} onChange={(e) => setTema(e.target.value)} placeholder="Ej.: un bot de WhatsApp que responde turnos solo" />
            <Button variant="secundario" onClick={escribir} disabled={escribiendo} title="Claude escribe el texto con la voz de brixx (mira la primera imagen)">
              {escribiendo ? <Loader2 className="size-4 animate-spin" /> : <Wand2 className="size-4" />}
              <span className="hidden sm:inline">Escribir</span>
            </Button>
          </div>
        </Field>

        <Field label={`Texto (${caption.length}/2200)`}>
          <Textarea value={caption} onChange={(e) => setCaption(e.target.value.slice(0, 2200))} rows={9} placeholder="El texto que acompaña la publicación, con los hashtags al final." />
        </Field>

        <Field label="Cuándo">
          <div className="flex flex-wrap items-center gap-3">
            <Segmentado<'borrador' | 'programada'>
              opciones={[
                { valor: 'borrador', label: 'Borrador' },
                { valor: 'programada', label: 'Programar' },
              ]}
              valor={modo}
              onChange={setModo}
            />
            {modo === 'programada' && <Input type="datetime-local" value={fecha} onChange={(e) => setFecha(e.target.value)} className="w-auto" />}
          </div>
          {modo === 'programada' && (
            <p className="mt-2 text-xs text-tenue">
              Sale sola en el Instagram de brixx a esa hora (puede demorar hasta 15 minutos).
              {!puede && ' Mientras Meta no dé el permiso para publicar, espera en la cola.'}
            </p>
          )}
        </Field>

        {error && <ErrorBox mensaje={error} />}
      </div>
    </Modal>
  )
}

/** El panel de redes de brixx, dentro del hub (el mismo que abre /redes/<token>) */
function PanelBrixx({ panel }: { panel: ReturnType<typeof usePanelPublico> }) {
  const [doc, setDoc] = useState<string | null>(null)
  const [rehaciendo, setRehaciendo] = useState(false)
  const config = panel.datos?.estado === 'listo' ? panel.datos.config : null
  useEffect(() => {
    if (!config) return
    let vivo = true
    armarHtmlPanel(config).then((h) => vivo && setDoc(h))
    return () => {
      vivo = false
    }
  }, [config])

  const fallo = panel.error ?? (panel.datos?.estado === 'error' ? 'No se pudo armar el panel.' : null)
  return (
    <div className="overflow-hidden rounded-2xl border border-borde bg-white">
      <div className="flex items-center gap-1 border-b border-borde bg-superficie px-3 py-2">
        <IconoInstagram className="size-4 text-suave" />
        <span className="ml-1.5 min-w-0 flex-1 truncate text-sm text-suave">
          Panel de redes de brixx
          {panel.datos?.actualizado && <span className="text-tenue"> · actualizado {cuando(panel.datos.actualizado)}</span>}
        </span>
        <BotonIcono nombre="Volver a leer el Instagram y rearmarlo" tono="tenue" deshabilitado={rehaciendo} onClick={async () => {
          setRehaciendo(true)
          await panel.rehacer()
          setDoc(null)
          setRehaciendo(false)
        }}>
          <RefreshCw className={cn('size-4', rehaciendo && 'animate-spin')} />
        </BotonIcono>
        <BotonIcono nombre="Abrir en otra pestaña (link para compartir)" tono="tenue" href={`/redes/${TOKEN_PANEL_BRIXX}`}>
          <ExternalLink className="size-4" />
        </BotonIcono>
      </div>
      {doc ? (
        <iframe title="Panel de redes de brixx" srcDoc={doc} className="block h-[calc(100dvh-230px)] min-h-[640px] w-full border-0" />
      ) : (
        <div className="grid min-h-[420px] place-items-center bg-fondo p-6 text-center">
          {fallo ? (
            <div className="max-w-md">
              <p className="font-semibold">No se pudo armar el panel.</p>
              <p className="mt-1 text-sm text-tenue">
                <ConEnlaces texto={errorLegible(fallo)} />
              </p>
              <Button className="mt-4" onClick={panel.rehacer}>
                Reintentar
              </Button>
            </div>
          ) : (
            <div className="max-w-md">
              <Loader2 className="mx-auto mb-3 size-6 animate-spin text-acento-texto" />
              <p className="font-semibold">Armando el panel de brixx…</p>
              <p className="mt-1 text-sm text-tenue">Leo su Instagram y armo el análisis. Tarda uno o dos minutos.</p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
