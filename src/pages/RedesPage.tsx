import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, CalendarClock, CheckCircle2, ExternalLink, ImagePlus, Layers, Loader2, Pencil, Plus, Send, Trash2, Wand2, X } from 'lucide-react'
import { Badge, Chip, Segmentado } from '../components/ui/Badge'
import { BotonIcono } from '../components/ui/BotonIcono'
import { Button } from '../components/ui/Button'
import { ConEnlaces } from '../components/ui/ConEnlaces'
import { ErrorBox } from '../components/ui/ErrorBox'
import { Field, Input, Textarea } from '../components/ui/Field'
import { Modal } from '../components/ui/Modal'
import { Spinner } from '../components/ui/Spinner'
import { cn } from '../components/ui/cn'
import { armarHtmlPanel } from '../features/redes/panelRedes'
import {
  borrarImagenesRedes,
  escribirTexto,
  publicarYa,
  subirImagenRedes,
  TOKEN_PANEL_BRIXX,
  urlRedes,
  esVideoRedes,
  useCorreccionesRedes,
  useEstadoRedes,
  usePanelBrixx,
  usePublicacionesRedes,
} from '../features/redes/useRedes'
import { errorLegible } from '../lib/format'
import { useAuth } from '../auth/AuthProvider'
import type { ConfigPanelRedes, CorreccionRedes, EstadoPublicacionRedes, PublicacionRedes } from '../types/db'

type Vista = 'cola' | 'cambios' | null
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
 * /redes — el Instagram de brixx. Lo principal es su panel de redes, el mismo diseño que el de los clientes
 * (plantilla de la skill panel-redes), conectado al hub con el puente: su calendario muestra la cola real y
 * "Nueva publicación", el "+" y Replicar abren el formulario del hub, que publica solo a la hora programada.
 * Cola (publicaciones con su estado, para publicar ya o ver un error) y Cambios se abren desde el menú del panel.
 */
export function RedesPage() {
  const [vista, setVista] = useState<Vista>(null)
  const pubs = usePublicacionesRedes()
  const cors = useCorreccionesRedes()
  const { miembro } = useAuth()
  const pendientes = cors.filas.filter((c) => c.estado === 'pendiente').length
  const corregir = async (post: number, nombre: string, texto: string) => {
    await cors.guardar({ post, nombre, texto, por: miembro?.nombre ?? null }, null)
  }
  const hecha = async (id: string) => {
    await cors.guardar({ estado: 'hecha', hecha_at: new Date().toISOString() }, id)
  }
  const { estado, auto, cambiarAuto } = useEstadoRedes()
  const [editando, setEditando] = useState<PublicacionRedes | 'nueva' | null>(null)
  const [inicial, setInicial] = useState<Inicial | null>(null)

  const nueva = (i: Inicial | null = null) => {
    setInicial(i)
    setEditando('nueva')
  }
  const editar = (id: string) => {
    const p = pubs.filas.find((x) => x.id === id)
    if (p && p.estado !== 'publicada' && p.estado !== 'publicando') (setInicial(null), setEditando(p))
  }
  const borrar = async (id: string) => {
    const p = pubs.filas.find((x) => x.id === id)
    if (!p || !window.confirm(p.estado === 'publicada' ? '¿Sacarla de la lista? En Instagram queda.' : '¿Borrar esta publicación?')) return
    await pubs.eliminar(p.id)
    await borrarImagenesRedes(p.imagenes.map((i) => i.path))
  }
  const errores = pubs.filas.filter((p) => p.estado === 'error').length
  // Aprobar un post propuesto del panel: entra a la cola para su día a las 19 (si ya pasó, en 10 min), con sus
  // imágenes o su reel tal como están en el sitio
  const aprobar = async (p: ConfigPanelRedes['posts'][number]) => {
    if (pubs.filas.some((x) => esDelPost(x, p))) return
    const medios = p.video ? [p.video, p.img] : p.slides?.length ? p.slides : [p.img]
    let cuando = p.date ? new Date(`${p.date}T19:00:00-03:00`) : new Date(0)
    if (cuando.getTime() < Date.now() + 5 * 60_000) cuando = new Date(Date.now() + 10 * 60_000)
    await pubs.guardar(
      {
        imagenes: medios.map((path) => ({ path })),
        caption: `${p.caption}${p.tags ? `\n\n${p.tags}` : ''}`.slice(0, 2200),
        estado: 'programada',
        programada_para: cuando.toISOString(),
        origen: { post: p.n, hook: p.hook, aprobado: true },
        creado_por: miembro?.nombre ?? null,
      },
      null,
    )
  }

  return (
    <div className="mx-auto w-full max-w-[1240px] px-4 pt-6 pb-16 md:px-10 md:pt-8">
      <div className="mb-7 flex flex-wrap items-center gap-x-5 gap-y-3">
        <h1 className="text-[28px] leading-[1.1] font-bold sm:text-[34px]">Redes</h1>
        <Conexion estado={estado} auto={auto} cambiarAuto={cambiarAuto} />
      </div>

      <PanelBrixx
        pubs={pubs.filas}
        correcciones={cors.filas}
        contadores={{ cola: pubs.filas.length, errores, cambios: pendientes }}
        onVista={setVista}
        onNueva={nueva}
        onEditar={editar}
        onBorrar={borrar}
        onCorregir={corregir}
        onHecha={hecha}
        onAprobar={aprobar}
      />

      <Modal abierto={vista === 'cola'} onCerrar={() => setVista(null)} titulo="Cola de publicaciones" subtitulo="Lo programado sale solo a su hora; desde acá se publica ya, se edita o se ve un error.">
        <Publicaciones pubs={pubs} onNueva={() => nueva()} onEditar={(p) => (setInicial(null), setEditando(p))} />
      </Modal>
      <Modal abierto={vista === 'cambios'} onCerrar={() => setVista(null)} titulo="Cambios pedidos" subtitulo="Las mejoras escritas con Editar en cada post del panel.">
        <Cambios filas={cors.filas} cargando={cors.cargando} error={cors.error} onHecha={hecha} onBorrar={(id) => cors.eliminar(id)} />
      </Modal>

      {editando && (
        <FormPublicacion
          pub={editando === 'nueva' ? null : editando}
          inicial={inicial}
          puede={!!estado?.puede}
          onCerrar={() => setEditando(null)}
          guardar={pubs.guardar}
        />
      )}
    </div>
  )
}

/** Lo que llega del panel al pedir una publicación: la idea (un hook de réplica), el día y la hora */
interface Inicial {
  idea?: string
  nombre?: string
  post?: number
  fecha?: string
  hora?: string
  programar?: boolean
  ahora?: boolean
}

/** Una línea: si Instagram está conectado y puede publicar, cuánto se usó del tope de 24 h y la llave de publicar solo */
function Conexion({ estado, auto, cambiarAuto }: { estado: ReturnType<typeof useEstadoRedes>['estado']; auto: boolean | null; cambiarAuto: (v: boolean) => void }) {
  return (
    <div className="order-last flex min-w-0 basis-full items-center gap-x-5 gap-y-2 sm:order-none sm:basis-0 sm:flex-1">
      <div className="flex min-w-0 flex-1 items-center gap-2.5 text-sm">
        {!estado ? (
          <>
            <Spinner className="size-4" /> <span className="text-tenue">Revisando la conexión con Instagram…</span>
          </>
        ) : estado.puede ? (
          <>
            <CheckCircle2 className="size-4 shrink-0 text-ok" />
            <span className="min-w-0 truncate">
              Conectado a <b>@{estado.usuario}</b>
              {estado.usadas != null && <span className="hidden text-tenue md:inline"> · {estado.usadas} de {estado.tope} en 24 h</span>}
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
  onNueva,
  onEditar,
}: {
  pubs: ReturnType<typeof usePublicacionesRedes>
  onNueva: () => void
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
    <div className="@container space-y-5">
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {(['todas', 'programada', 'borrador', 'publicada', 'error'] as Filtro[]).map((f) =>
          f === 'todas' || cuenta(f) ? (
            <Chip key={f} activo={filtro === f} onClick={() => setFiltro(f)} cantidad={cuenta(f)}>
              {f === 'todas' ? 'Todas' : f === 'programada' ? 'Programadas' : f === 'borrador' ? 'Borradores' : f === 'publicada' ? 'Publicadas' : 'Con error'}
            </Chip>
          ) : null,
        )}
        <span className="flex-1" />
        <Button size="sm" onClick={onNueva} className="shrink-0">
          <Plus className="size-4" /> Nueva publicación
        </Button>
      </div>

      {pubs.error && <ErrorBox mensaje={pubs.error} />}
      {pubs.cargando ? (
        <Spinner />
      ) : !lista.length ? (
        <p className="rounded-2xl border border-dashed border-borde-fuerte p-8 text-center text-sm text-tenue">
          {pubs.filas.length ? 'No hay publicaciones con este filtro.' : 'Todavía no hay publicaciones. Armá una desde el panel (Replicar o Nueva publicación).'}
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-4 @lg:grid-cols-2 @5xl:grid-cols-3">
          {lista.map((p) => (
            <TarjetaPublicacion key={p.id} p={p} onEditar={() => onEditar(p)} recargar={pubs.recargar} eliminar={pubs.eliminar} />
          ))}
        </div>
      )}
    </div>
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
  const tapa = p.imagenes.find((i) => !esVideoRedes(i.path))?.path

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

/**
 * Fecha y hora con que abre el formulario: la que mandó el panel (el día elegido o la recomendación de Replicar),
 * en unos minutos si es "publicar ahora" y, si no, mañana a las 19:00 (el horario con más actividad en Argentina)
 */
function fechaInicial(i: Inicial | null) {
  const d = new Date()
  if (i?.ahora) {
    d.setMinutes(d.getMinutes() + 5, 0, 0)
    return d
  }
  if (i?.fecha) {
    const [a, m, dia] = i.fecha.split('-').map(Number)
    const [h, min] = (i.hora || '19:00').split(':').map(Number)
    const f = new Date(a, m - 1, dia, h, min || 0)
    if (f.getTime() > Date.now()) return f
  }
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
  inicial,
  puede,
  onCerrar,
  guardar,
}: {
  pub: PublicacionRedes | null
  inicial: Inicial | null
  puede: boolean
  onCerrar: () => void
  guardar: ReturnType<typeof usePublicacionesRedes>['guardar']
}) {
  const [imagenes, setImagenes] = useState<{ path: string }[]>(pub?.imagenes ?? [])
  const [nuevas, setNuevas] = useState<string[]>([])
  const idea = pub ? null : inicial
  const [tema, setTema] = useState(idea?.idea ?? '')
  const [caption, setCaption] = useState(pub?.caption ?? '')
  const [modo, setModo] = useState<'borrador' | 'programada'>(pub?.estado === 'programada' || idea?.programar ? 'programada' : 'borrador')
  const [fecha, setFecha] = useState(aLocal(pub?.programada_para ? new Date(pub.programada_para) : fechaInicial(idea)))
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
          ...(pub ? {} : { origen: idea?.idea ? { post: idea.post, hook: idea.idea } : null }),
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
      subtitulo={idea?.nombre ? `Réplica de "${idea.nombre}"` : 'Para el Instagram de brixx'}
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
                {esVideoRedes(i.path) ? (
                  <video src={urlRedes(i.path)} muted playsInline className="size-full object-cover" />
                ) : (
                  <img src={urlRedes(i.path)} alt="" className="size-full object-cover" />
                )}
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

const dosDig = (n: number) => String(n).padStart(2, '0')
const diaLocal = (d: Date) => `${d.getFullYear()}-${dosDig(d.getMonth() + 1)}-${dosDig(d.getDate())}`
const horaLocal = (d: Date) => `${dosDig(d.getHours())}:${dosDig(d.getMinutes())}`

type PostPanel = ConfigPanelRedes['posts'][number]

/**
 * Si una publicación de la cola es ese post propuesto, aprobado. Compara número y hook: los números se reusan cuando se
 * cambia el feed, y uno aprobado del feed anterior no tiene que marcar como programado al que ahora tiene su número.
 */
const esDelPost = (f: PublicacionRedes, p: PostPanel) => !!f.origen?.aprobado && f.origen.post === p.n && f.origen.hook === p.hook

/**
 * La cola del hub como ítems del calendario del panel (`store.items` de la plantilla): programadas y publicándose =
 * "Programado", borradores = "Pendiente" (de aprobación), publicadas = "Publicado" (solo las que el panel todavía no leyó de Instagram, así
 * no aparecen dos veces). "Réplica del Post N" en la nota es lo que el panel usa para no volver a sugerir ese post.
 */
function itemsDelPanel(filas: PublicacionRedes[], posts: PostPanel[], leido: string | null) {
  return filas
    // Los posts propuestos que se aprobaron no van como ítem: el post mismo cambia de estado (`estadosDelPanel`)
    // (los aprobados de un feed anterior, que ya no están en el panel, sí van: siguen en la cola)
    .filter((p) => !p.origen?.aprobado || !posts.some((x) => esDelPost(p, x)))
    .filter((p) => p.estado !== 'publicada' || !leido || (p.publicada_at ?? '') > leido)
    .map((p) => {
      const f = new Date(p.estado === 'publicada' ? (p.publicada_at ?? p.updated_at) : (p.programada_para ?? p.created_at))
      const replica = p.origen?.post && !p.origen.aprobado ? `Réplica del Post ${p.origen.post}` : ''
      const nota =
        p.estado === 'error'
          ? `No salió: ${errorLegible(p.error ?? '')}`
          : p.estado === 'programada'
            ? 'Sale sola en Instagram'
            : p.estado === 'publicando'
              ? 'Publicándose…'
              : p.estado === 'borrador'
                ? 'Borrador: falta programarla'
                : 'Publicada desde el hub'
      return {
        hubId: p.id,
        title: p.origen?.hook || p.caption.split('\n')[0].slice(0, 90) || 'Publicación sin texto',
        format: p.imagenes.some((i) => esVideoRedes(i.path)) ? 'Reel' : p.imagenes.length > 1 ? 'Carrusel' : 'Post',
        status: p.estado === 'publicada' ? 'Publicado' : p.estado === 'borrador' ? 'Pendiente' : 'Programado',
        date: diaLocal(f),
        time: p.estado === 'borrador' ? '' : horaLocal(f),
        note: [nota, replica].filter(Boolean).join(' · '),
        img: (() => {
          const t = p.imagenes.find((i) => !esVideoRedes(i.path))
          return t ? urlRedes(t.path) : ''
        })(),
        editable: p.estado !== 'publicada' && p.estado !== 'publicando',
        publicando: p.estado === 'publicando',
      }
    })
}

/** El estado de cada post propuesto que un socio aprobó: en la cola = programado, ya en Instagram = publicado */
function estadosDelPanel(filas: PublicacionRedes[], posts: PostPanel[]) {
  const e: Record<number, 'programado' | 'publicado'> = {}
  for (const p of posts) {
    const f = filas.find((x) => esDelPost(x, p))
    if (f) e[p.n] = f.estado === 'publicada' ? 'publicado' : 'programado'
  }
  return e
}

/**
 * El panel de redes de brixx (el mismo diseño que el de los clientes), con el puente al hub: le manda la cola cada vez
 * que cambia y recibe lo que pide (nueva publicación, editar, borrar)
 */
function PanelBrixx({
  pubs,
  correcciones,
  contadores,
  onVista,
  onNueva,
  onEditar,
  onBorrar,
  onCorregir,
  onHecha,
  onAprobar,
}: {
  pubs: PublicacionRedes[]
  correcciones: CorreccionRedes[]
  contadores: { cola: number; errores: number; cambios: number }
  onVista: (v: 'cola' | 'cambios') => void
  onNueva: (i: Inicial) => void
  onEditar: (id: string) => void
  onBorrar: (id: string) => void
  onCorregir: (post: number, nombre: string, texto: string) => Promise<void>
  onHecha: (id: string) => Promise<void>
  onAprobar: (p: ConfigPanelRedes['posts'][number]) => Promise<void>
}) {
  const [doc, setDoc] = useState<string | null>(null)
  const marco = useRef<HTMLIFrameElement>(null)
  const { config, error } = usePanelBrixx()
  // Los posts del panel son los posts-catálogo fijos: todo lo publicado desde el hub se muestra aparte
  const leido = null
  useEffect(() => {
    if (!config) return
    let vivo = true
    armarHtmlPanel(config, { hub: true }).then((h) => vivo && setDoc(h))
    return () => {
      vivo = false
    }
  }, [config])

  // La cola, al panel: cuando avisa que está listo y cada vez que cambia
  const items = itemsDelPanel(pubs, config?.posts ?? [], leido)
  const clave = JSON.stringify(items)
  const mandar = useRef(() => {})
  mandar.current = () => marco.current?.contentWindow?.postMessage({ brixxRedes: 1, tipo: 'items', items }, '*')
  useEffect(() => mandar.current(), [clave])

  // El estado de los posts propuestos (pendiente de aprobación → programado → publicado)
  const estados = estadosDelPanel(pubs, config?.posts ?? [])
  const claveEst = JSON.stringify(estados)
  const mandarEst = useRef(() => {})
  mandarEst.current = () => marco.current?.contentWindow?.postMessage({ brixxRedes: 1, tipo: 'estados', estados }, '*')
  useEffect(() => mandarEst.current(), [claveEst])

  // Las correcciones de cada post ("Editar" en el post abierto en grande)
  const porPost: Record<number, { id: string; texto: string; estado: string; por: string | null; fecha: string }[]> = {}
  // (solo las de este post: el número se reusa cuando cambia el feed)
  for (const c of [...correcciones].reverse().filter((x) => config?.posts.some((p) => p.n === x.post && (!x.nombre || p.name === x.nombre))))
    (porPost[c.post] ??= []).push({ id: c.id, texto: c.texto, estado: c.estado, por: c.por, fecha: cuando(c.created_at) })
  const claveCor = JSON.stringify(porPost)
  const mandarCor = useRef(() => {})
  mandarCor.current = () => marco.current?.contentWindow?.postMessage({ brixxRedes: 1, tipo: 'correcciones', porPost }, '*')
  useEffect(() => mandarCor.current(), [claveCor])

  // El marco toma el alto del panel (scrollea la página) y le avisa qué parte se ve, para ubicar sus popups
  const [alto, setAlto] = useState(1600)
  const pantalla = useRef(() => {})
  pantalla.current = () => {
    const f = marco.current
    if (!f) return
    const r = f.getBoundingClientRect()
    f.contentWindow?.postMessage({ brixxRedes: 1, tipo: 'pantalla', top: Math.max(0, -r.top), alto: window.innerHeight }, '*')
  }
  useEffect(() => {
    const ir = () => pantalla.current()
    // La página scrollea dentro del <main> del layout: escuchar el scroll de cualquier contenedor
    window.addEventListener('scroll', ir, true)
    window.addEventListener('resize', ir)
    return () => {
      window.removeEventListener('scroll', ir, true)
      window.removeEventListener('resize', ir)
    }
  }, [])

  // Los números de Cola y Cambios, para el menú del panel
  const claveCont = JSON.stringify(contadores)
  const mandarCont = useRef(() => {})
  mandarCont.current = () => marco.current?.contentWindow?.postMessage({ brixxRedes: 1, tipo: 'contadores', ...contadores }, '*')
  useEffect(() => mandarCont.current(), [claveCont])

  // Lo que pide el panel
  const acciones = useRef({ onNueva, onEditar, onBorrar, onCorregir, onHecha, onVista, onAprobar, config })
  acciones.current = { onNueva, onEditar, onBorrar, onCorregir, onHecha, onVista, onAprobar, config }
  useEffect(() => {
    const oir = (e: MessageEvent) => {
      if (e.source !== marco.current?.contentWindow) return
      const m = e.data as { brixxRedes?: number; tipo?: string; id?: string; texto?: string; vista?: string; alto?: number; y?: number } & Inicial
      if (!m?.brixxRedes) return
      const responder = (ok: boolean, error?: string) =>
        marco.current?.contentWindow?.postMessage({ brixxRedes: 1, tipo: 'correccion_guardada', ok, error }, '*')
      if (m.tipo === 'listo') (mandar.current(), mandarCor.current(), mandarEst.current(), mandarCont.current(), pantalla.current())
      else if (m.tipo === 'alto' && typeof m.alto === 'number') (setAlto(Math.max(600, m.alto)), requestAnimationFrame(() => pantalla.current()))
      else if (m.tipo === 'ir' && typeof m.y === 'number') {
        const f = marco.current
        const caja = f?.closest('main')
        if (f && caja) caja.scrollBy({ top: f.getBoundingClientRect().top + m.y - 16, behavior: 'smooth' })
      }
      else if (m.tipo === 'vista' && (m.vista === 'cola' || m.vista === 'cambios')) acciones.current.onVista(m.vista)
      else if (m.tipo === 'correccion' && typeof m.post === 'number' && m.texto?.trim())
        acciones.current
          .onCorregir(m.post, String(m.nombre ?? ''), m.texto.trim().slice(0, 2000))
          .then(() => responder(true))
          .catch((err: unknown) => responder(false, errorLegible(err instanceof Error ? err.message : String(err))))
      else if (m.tipo === 'correccion_hecha' && m.id) void acciones.current.onHecha(m.id)
      else if (m.tipo === 'aprobar' && typeof m.post === 'number') {
        const avisar = (ok: boolean, error?: string) => marco.current?.contentWindow?.postMessage({ brixxRedes: 1, tipo: 'aprobado', ok, error }, '*')
        const post = acciones.current.config?.posts.find((x) => x.n === m.post)
        if (!post) avisar(false, 'No encontré ese post.')
        else
          acciones.current
            .onAprobar(post)
            .then(() => avisar(true))
            .catch((err: unknown) => avisar(false, errorLegible(err instanceof Error ? err.message : String(err))))
      }
      else if (m.tipo === 'nueva') acciones.current.onNueva({ idea: m.idea, nombre: m.nombre, post: m.post, fecha: m.fecha, hora: m.hora, programar: m.programar, ahora: m.ahora })
      else if (m.tipo === 'editar' && m.id) acciones.current.onEditar(m.id)
      else if (m.tipo === 'borrar' && m.id) acciones.current.onBorrar(m.id)
    }
    window.addEventListener('message', oir)
    return () => window.removeEventListener('message', oir)
  }, [])

  const fallo = error
  return (
    <div className="relative">
      {doc ? (
        <>
          <iframe ref={marco} title="Panel de redes de brixx" srcDoc={doc} style={{ height: alto }} className="block w-full border-0 bg-transparent [color-scheme:light]" />
          <div className="absolute right-3 bottom-3 flex rounded-xl border border-borde bg-fondo/90 p-1">
            <BotonIcono nombre="Abrir el link del panel (para compartir)" tono="tenue" href={`/redes/${TOKEN_PANEL_BRIXX}`}>
              <ExternalLink className="size-4" />
            </BotonIcono>
          </div>
        </>
      ) : (
        <div className="grid min-h-[420px] place-items-center rounded-2xl bg-superficie p-6 text-center">
          {fallo ? (
            <div className="max-w-md">
              <p className="font-semibold">No se pudo armar el panel.</p>
              <p className="mt-1 text-sm text-tenue">
                <ConEnlaces texto={errorLegible(fallo)} />
              </p>
            </div>
          ) : (
            <div className="max-w-md">
              <Loader2 className="mx-auto mb-3 size-6 animate-spin text-acento-texto" />
              <p className="font-semibold">Abriendo el panel de brixx…</p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/** Las mejoras que los socios escribieron con "Editar" en los posts del panel: pendientes arriba, hechas (30 días) abajo */
function Cambios({
  filas,
  cargando,
  error,
  onHecha,
  onBorrar,
}: {
  filas: CorreccionRedes[]
  cargando: boolean
  error: string | null
  onHecha: (id: string) => Promise<void>
  onBorrar: (id: string) => Promise<void>
}) {
  if (cargando) return <Spinner />
  if (error) return <ErrorBox mensaje={error} />
  const orden = [...filas].sort((a, b) => (a.estado === b.estado ? a.post - b.post : a.estado === 'pendiente' ? -1 : 1))
  if (!orden.length)
    return (
      <p className="rounded-2xl border border-borde bg-superficie p-6 text-center text-sm text-tenue">
        Todavía no hay cambios pedidos. Abrí un post del panel en grande y tocá <b className="text-texto">Editar</b>.
      </p>
    )
  return (
    <div className="grid grid-cols-1 gap-3">
      {orden.map((c) => (
        <div key={c.id} className={cn('flex gap-3 rounded-2xl border border-borde bg-superficie p-4', c.estado === 'hecha' && 'opacity-60')}>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-tenue">
              <Badge tono={c.estado === 'hecha' ? 'ok' : 'aviso'}>{c.estado === 'hecha' ? 'Hecha' : 'Pendiente'}</Badge>
              <span className="truncate">
                Post {c.post} · {c.nombre}
              </span>
            </div>
            <p className={cn('mt-2 text-sm whitespace-pre-wrap', c.estado === 'hecha' && 'line-through')}>{c.texto}</p>
            <p className="mt-1 text-xs text-tenue">
              {c.por ? `${c.por} · ` : ''}
              {cuando(c.created_at)}
            </p>
          </div>
          <div className="flex flex-col gap-1">
            {c.estado === 'pendiente' && (
              <BotonIcono nombre="Marcar hecha" tono="tenue" onClick={() => void onHecha(c.id)}>
                <CheckCircle2 className="size-4" />
              </BotonIcono>
            )}
            <BotonIcono nombre="Borrar" tono="tenue" onClick={() => window.confirm('¿Borrar este cambio?') && void onBorrar(c.id)}>
              <Trash2 className="size-4" />
            </BotonIcono>
          </div>
        </div>
      ))}
    </div>
  )
}
