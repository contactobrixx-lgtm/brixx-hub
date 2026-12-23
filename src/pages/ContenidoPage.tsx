import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ArrowLeft, CalendarClock, Check, Copy, ExternalLink, FolderUp, ImagePlus, Link2, Loader2, Pencil, Play, Plus, Send, Sparkles, Trash2, Wand2, X } from 'lucide-react'
import type { EstadoContenido, PanelContenido, PiezaContenido } from '../types/db'
import { PageHeader } from '../components/layout/PageHeader'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { EmptyState } from '../components/ui/EmptyState'
import { ErrorBox } from '../components/ui/ErrorBox'
import { Field, Input, Select, Textarea } from '../components/ui/Field'
import { Modal } from '../components/ui/Modal'
import { PantallaCarga } from '../components/ui/Spinner'
import { useAuth } from '../auth/AuthProvider'
import { LogoCliente } from '../features/clientes/LogoCliente'
import { whatsapp } from '../features/mapa/useMapa'
import { useProspectos } from '../features/pipeline/useProspectos'
import {
  borrarMedios,
  cambiarPublicarSolo,
  conectarInstagram,
  crearPanelContenido,
  diaHora,
  escribirTextoCliente,
  esVideo,
  formatoDe,
  leerFeed,
  nombrePanel,
  publicarPieza,
  subirPieza,
  subirMedio,
  tapaDe,
  urlContenido,
  usePanelesContenido,
  usePiezas,
  type PiezaFeed,
} from '../features/redes/useContenido'

// El motor de video pesa: se baja recién al abrir la hoja
const FormReel = lazy(() => import('../features/redes/reel/FormReel'))

type Tono = 'neutro' | 'acento' | 'ok' | 'aviso' | 'peligro' | 'violeta'
/** En el orden en que piden atención */
const GRUPOS: { titulo: string; estados: EstadoContenido[]; tono: Tono }[] = [
  { titulo: 'Con error', estados: ['error'], tono: 'peligro' },
  { titulo: 'Pidió un cambio', estados: ['cambios'], tono: 'aviso' },
  { titulo: 'Ideas del cliente', estados: ['idea'], tono: 'violeta' },
  { titulo: 'Borradores', estados: ['borrador'], tono: 'neutro' },
  { titulo: 'Esperando al cliente', estados: ['propuesta'], tono: 'acento' },
  { titulo: 'Aprobadas', estados: ['aprobada', 'publicando'], tono: 'ok' },
  { titulo: 'Publicadas', estados: ['publicada'], tono: 'neutro' },
]
const texto = (e: unknown, otro: string) => (e instanceof Error ? e.message : otro)
const cuando = (iso: string) =>
  new Intl.DateTimeFormat('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso))
/** Qué le falta a un borrador para mandarlo a revisar */
const falta = (p: PiezaContenido) =>
  !p.medios.length ? 'Le falta la imagen.' : !p.caption.trim() ? 'Le falta el texto.' : !p.fecha ? 'Le falta la fecha.' : new Date(p.fecha).getTime() < Date.now() ? 'La fecha ya pasó.' : null

/** /contenido — lo que brixx le arma a cada cliente (herramienta "Estudio de contenido con IA"): cargar, aprobar y publicar */
export function ContenidoPage() {
  const [q, setQ] = useSearchParams()
  const { paneles, cargando, error, recargar } = usePanelesContenido()
  const { prospectos } = useProspectos()
  const [sumando, setSumando] = useState(false)
  const [fallo, setFallo] = useState<string | null>(null)
  const cliente = q.get('cliente')
  const panel = paneles.find((p) => p.prospecto_id === cliente)

  // Un cliente que todavía no tiene panel: se crea al entrar (una sola vez)
  const pedido = useRef<string | null>(null)
  useEffect(() => {
    if (!cliente || cargando || panel || pedido.current === cliente) return
    pedido.current = cliente
    setFallo(null)
    crearPanelContenido(cliente)
      .then(recargar)
      .catch((e) => setFallo(texto(e, 'No se pudo abrir el contenido de este cliente.')))
  }, [cliente, cargando, panel, recargar])

  if (cargando) return <PantallaCarga />
  const volver = () => {
    pedido.current = null
    setFallo(null)
    setQ({})
    void recargar()
  }

  return (
    <div className="mx-auto w-full max-w-[1240px] px-4 pt-6 pb-16 md:px-10 md:pt-8">
      {cliente ? (
        panel ? (
          <Cliente key={panel.id} panel={panel} volver={volver} recargarPanel={recargar} />
        ) : fallo ? (
          <div className="flex flex-col items-start gap-4">
            <ErrorBox mensaje={fallo} />
            <Button variant="secundario" onClick={volver}>
              Volver
            </Button>
          </div>
        ) : (
          <PantallaCarga />
        )
      ) : (
        <>
          <PageHeader
            titulo="Contenido de clientes"
            subtitulo="Cargá las publicaciones de cada cliente. Las aprueba desde su link, sin usuario."
            acciones={
              <Button onClick={() => setSumando(true)}>
                <Plus className="size-4" /> Sumar cliente
              </Button>
            }
          />
          {error && <ErrorBox mensaje={error} />}
          {paneles.length === 0 ? (
            <EmptyState
              titulo="Todavía no hay clientes"
              texto="Sumá el primero y cargale sus publicaciones."
              accion={
                <Button onClick={() => setSumando(true)}>
                  <Plus className="size-4" /> Sumar cliente
                </Button>
              }
            />
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {[...paneles]
                .sort((a, b) => b.total - a.total || nombrePanel(a).localeCompare(nombrePanel(b)))
                .map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => setQ({ cliente: p.prospecto_id })}
                      className="flex size-full cursor-pointer items-start gap-3 rounded-2xl border border-borde bg-superficie p-4 text-left hover:border-borde-fuerte"
                    >
                      <LogoCliente url={p.logo} nombre={nombrePanel(p)} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-bold">{nombrePanel(p)}</span>
                        <span className="mt-1.5 flex flex-wrap gap-1.5">
                          {p.total === 0 && <span className="text-sm text-tenue">Sin publicaciones</span>}
                          {GRUPOS.map((g) => {
                            const n = g.estados.reduce((a, e) => a + (p.cuenta[e] ?? 0), 0)
                            return n ? (
                              <Badge key={g.titulo} tono={g.tono}>
                                {g.titulo} {n}
                              </Badge>
                            ) : null
                          })}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
            </ul>
          )}
          <Modal abierto={sumando} onCerrar={() => setSumando(false)} titulo="Sumar cliente" subtitulo="Tiene que tener su carpeta en Clientes.">
            <Field label="Cliente">
              <Select
                value=""
                onChange={(e) => {
                  setSumando(false)
                  setQ({ cliente: e.target.value })
                }}
              >
                <option value="">Elegí un cliente</option>
                {prospectos
                  .filter((c) => c.etapa !== 'perdido' && !paneles.some((p) => p.prospecto_id === c.id))
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.empresa || c.nombre}
                    </option>
                  ))}
              </Select>
            </Field>
          </Modal>
        </>
      )}
    </div>
  )
}

function Cliente({ panel, volver, recargarPanel }: { panel: PanelContenido; volver: () => void; recargarPanel: () => Promise<void> }) {
  const { filas, cargando, error, recargar, guardar, eliminar } = usePiezas(panel.id)
  const [form, setForm] = useState<{ pieza: PiezaContenido | null } | null>(null)
  const [reel, setReel] = useState(false)
  const [feed, setFeed] = useState<{ piezas: PiezaFeed[]; faltan: string[] } | null>(null)
  const [marcar, setMarcar] = useState<PiezaContenido | null>(null)
  const [fallo, setFallo] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState<string | null>(null)
  const carpeta = useRef<HTMLInputElement>(null)
  const nombre = nombrePanel(panel)
  const link = `${window.location.origin}/redes/${panel.token}`
  const porMandar = filas.filter((p) => p.estado === 'borrador' && !falta(p))
  const esperando = filas.filter((p) => p.estado === 'propuesta').length

  const hacer = async (clave: string, f: () => Promise<unknown>, listo?: string) => {
    if (ocupado) return
    setOcupado(clave)
    setFallo(null)
    setAviso(null)
    try {
      await f()
      if (listo) setAviso(listo)
    } catch (e) {
      setFallo(texto(e, 'No se pudo hacer.'))
    }
    setOcupado(null)
  }
  const proponer = (ps: PiezaContenido[]) =>
    hacer(
      'proponer',
      async () => {
        for (const p of ps) await guardar({ estado: 'propuesta', pedido: null }, p.id)
      },
      ps.length === 1 ? 'El cliente ya la ve en su link.' : `El cliente ya ve las ${ps.length} en su link.`,
    )
  const mandarLink = () => {
    const t = `¡Hola! Te dejo tus publicaciones para que las veas y las apruebes, o pidas lo que quieras cambiar: ${link}`
    const wa = panel.prospectos?.telefono ? whatsapp(panel.prospectos.telefono) : null
    window.open(`${wa ?? 'https://wa.me/'}?text=${encodeURIComponent(t)}`, '_blank', 'noopener')
  }

  return (
    <>
      <button type="button" onClick={volver} className="mb-4 inline-flex min-h-9 cursor-pointer items-center gap-1.5 text-sm font-semibold text-suave hover:text-texto">
        <ArrowLeft className="size-4" /> Contenido de clientes
      </button>
      <PageHeader
        titulo={nombre}
        subtitulo={esperando ? `${esperando} ${esperando === 1 ? 'publicación espera' : 'publicaciones esperan'} su respuesta.` : undefined}
        acciones={
          <>
            <Button variant="secundario" onClick={() => carpeta.current?.click()} disabled={!!ocupado} title="La carpeta que deja Claude: config.json con sus imágenes y videos">
              <FolderUp className="size-4" /> Importar feed
            </Button>
            <Button variant="secundario" onClick={() => setReel(true)} title="Subís los videos como salieron del celular y sale el reel editado">
              <Sparkles className="size-4" /> Reel automático
            </Button>
            <Button onClick={() => setForm({ pieza: null })}>
              <Plus className="size-4" /> Nueva publicación
            </Button>
          </>
        }
      />
      <input
        ref={(el) => {
          carpeta.current = el
          el?.setAttribute('webkitdirectory', '')
        }}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          const archivos = Array.from(e.target.files ?? [])
          e.target.value = ''
          if (archivos.length) void hacer('leer', async () => setFeed(await leerFeed(archivos)))
        }}
      />

      <div className="mb-6 grid gap-3 md:grid-cols-2">
        <section className="flex flex-col gap-3 rounded-2xl border border-borde bg-superficie p-4">
          <h2 className="font-bold">Link del cliente</h2>
          <div className="mt-auto flex flex-wrap gap-2">
            <Button size="sm" onClick={mandarLink}>
              <Send className="size-4" /> Mandar por WhatsApp
            </Button>
            <Button size="sm" variant="secundario" onClick={() => hacer('copiar', () => navigator.clipboard.writeText(link), 'Link copiado.')}>
              <Copy className="size-4" /> Copiar
            </Button>
            <Button size="sm" variant="secundario" onClick={() => window.open(link, '_blank', 'noopener')}>
              <ExternalLink className="size-4" /> Ver
            </Button>
          </div>
        </section>
        <section className="flex flex-col gap-3 rounded-2xl border border-borde bg-superficie p-4">
          <h2 className="font-bold">Su Instagram</h2>
          <p className="text-sm text-tenue">
            {panel.ig_user_id
              ? panel.publicar_solo
                ? 'Conectado. Lo aprobado sale solo en su día y hora.'
                : 'Conectado. Lo aprobado espera a que lo publiques.'
              : 'Sin conectar: lo aprobado se publica a mano y se marca acá. Para conectarlo, el cliente comparte su página y su Instagram con brixx en Meta.'}
          </p>
          <div className="mt-auto flex flex-wrap items-center gap-2">
            {panel.ig_user_id ? (
              <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-2 text-sm font-semibold">
                <input
                  type="checkbox"
                  className="size-4 accent-acento"
                  checked={panel.publicar_solo}
                  disabled={!!ocupado}
                  onChange={(e) => {
                    const v = e.target.checked
                    void hacer('solo', async () => {
                      await cambiarPublicarSolo(panel.id, v)
                      await recargarPanel()
                    })
                  }}
                />
                Publicar solo
              </label>
            ) : (
              <Button
                size="sm"
                variant="secundario"
                disabled={!!ocupado}
                onClick={() =>
                  hacer('conectar', async () => {
                    const r = await conectarInstagram(panel.id)
                    await recargarPanel()
                    setAviso(`@${r.usuario} quedó conectado.`)
                  })
                }
              >
                {ocupado === 'conectar' ? <Loader2 className="size-4 animate-spin" /> : <Link2 className="size-4" />} Conectar
              </Button>
            )}
          </div>
        </section>
      </div>

      <div className="mb-4 flex flex-col gap-3 empty:hidden" aria-live="polite">
        {(error || fallo) && <ErrorBox mensaje={(fallo ?? error)!} />}
        {aviso && <p className="rounded-[10px] bg-ok-tenue px-3.5 py-3 text-sm text-ok">{aviso}</p>}
      </div>

      {cargando ? (
        <Loader2 className="mx-auto size-6 animate-spin text-tenue" />
      ) : filas.length === 0 ? (
        <EmptyState titulo="Sin publicaciones" texto="Cargá una o importá el feed completo. El cliente no ve nada hasta que se lo mandes a revisar." />
      ) : (
        <div className="flex flex-col gap-7">
          {GRUPOS.map((g) => {
            const ps = filas.filter((p) => g.estados.includes(p.estado))
            if (!ps.length) return null
            return (
              <section key={g.titulo}>
                <div className="mb-3 flex min-h-[38px] flex-wrap items-center gap-3">
                  <h2 className="text-lg font-bold">{g.titulo}</h2>
                  <Badge tono={g.tono}>{ps.length}</Badge>
                  {g.titulo === 'Borradores' && porMandar.length > 1 && (
                    <Button size="sm" className="ml-auto" disabled={!!ocupado} onClick={() => proponer(porMandar)}>
                      {ocupado === 'proponer' ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />} Mandar las {porMandar.length} a revisar
                    </Button>
                  )}
                </div>
                <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {ps.map((p) => (
                    <Tarjeta
                      key={p.id}
                      p={p}
                      conectado={!!panel.ig_user_id}
                      ocupado={ocupado}
                      editar={() => setForm({ pieza: p })}
                      proponer={() => proponer([p])}
                      marcar={() => setMarcar(p)}
                      publicar={() =>
                        hacer(p.id, async () => {
                          try {
                            const r = await publicarPieza(p.id)
                            if (r.error) throw new Error(r.error)
                            setAviso(r.estado === 'publicada' ? 'Publicada en el Instagram del cliente.' : 'Esta publicación ya no estaba lista para publicar.')
                          } finally {
                            await recargar()
                          }
                        })
                      }
                      borrar={() =>
                        hacer(p.id, async () => {
                          await eliminar(p.id)
                          await borrarMedios(p.medios.map((m) => m.path))
                        })
                      }
                    />
                  ))}
                </ul>
              </section>
            )
          })}
        </div>
      )}

      {form && <FormPieza panel={panel} pieza={form.pieza} guardar={guardar} onCerrar={() => setForm(null)} />}
      {reel && (
        <Suspense fallback={null}>
          <FormReel panel={panel} fecha={proximaFecha()} guardar={guardar} onCerrar={() => setReel(false)} />
        </Suspense>
      )}
      {feed && <ImportarFeed panelId={panel.id} feed={feed} guardar={guardar} onCerrar={() => setFeed(null)} />}
      {marcar && (
        <MarcarPublicada
          onCerrar={() => setMarcar(null)}
          guardar={(permalink) => guardar({ estado: 'publicada', error: null, permalink, publicada_at: new Date().toISOString() }, marcar.id)}
        />
      )}
    </>
  )
}

function Tarjeta({
  p,
  conectado,
  ocupado,
  editar,
  proponer,
  marcar,
  publicar,
  borrar,
}: {
  p: PiezaContenido
  conectado: boolean
  ocupado: string | null
  editar: () => void
  proponer: () => void
  marcar: () => void
  publicar: () => void
  borrar: () => void
}) {
  const [seguro, setSeguro] = useState<'publicar' | 'borrar' | null>(null)
  const tapa = tapaDe(p)
  const idea = p.estado === 'idea'
  const lista = p.estado === 'aprobada' || p.estado === 'error'
  const quieta = p.estado === 'publicando'
  const fecha = p.estado === 'publicada' ? p.publicada_at : p.fecha
  // Lo que no tiene vuelta atrás se toca dos veces
  const doble = (que: 'publicar' | 'borrar', f: () => void) => {
    if (seguro !== que) return setSeguro(que)
    setSeguro(null)
    f()
  }
  return (
    <li className="flex min-w-0 flex-col gap-3 rounded-2xl border border-borde bg-superficie p-3" onMouseLeave={() => setSeguro(null)}>
      <div className="flex min-w-0 gap-3">
        {!idea && (
          <div className="relative aspect-[4/5] w-20 shrink-0 self-start overflow-hidden rounded-lg bg-elevada">
            {tapa && <img src={urlContenido(tapa)} alt="" loading="lazy" className="size-full object-cover" />}
            {p.medios.some((m) => esVideo(m.path)) && <Play className="absolute top-1.5 right-1.5 size-4 fill-white text-white drop-shadow" />}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className={idea ? 'text-[15px] break-words whitespace-pre-wrap' : 'line-clamp-2 font-semibold break-words'}>{p.titulo || p.caption.split('\n')[0] || 'Sin título'}</p>
          {!idea && (
            <p className="mt-1 text-sm text-tenue">
              {formatoDe(p)} · {quieta ? 'publicándose…' : fecha ? cuando(fecha) : 'sin fecha'}
            </p>
          )}
          {p.estado === 'borrador' && falta(p) && <p className="mt-1 text-sm text-aviso">{falta(p)}</p>}
        </div>
      </div>
      {p.estado === 'cambios' && p.pedido && <p className="rounded-lg bg-aviso-tenue px-3 py-2 text-sm break-words whitespace-pre-wrap">{p.pedido}</p>}
      {p.estado === 'error' && p.error && <ErrorBox mensaje={p.error} />}
      {!quieta && (
        <div className="mt-auto flex flex-wrap items-center gap-2">
          {idea && (
            <Button size="sm" onClick={editar}>
              <Plus className="size-4" /> Armarla
            </Button>
          )}
          {p.estado === 'cambios' && (
            <Button size="sm" onClick={editar}>
              <Pencil className="size-4" /> Corregir
            </Button>
          )}
          {p.estado === 'borrador' && !falta(p) && (
            <Button size="sm" onClick={proponer} disabled={!!ocupado}>
              <Send className="size-4" /> Mandar a revisar
            </Button>
          )}
          {lista && conectado && (
            <Button size="sm" onClick={() => doble('publicar', publicar)} disabled={!!ocupado}>
              {ocupado === p.id && <Loader2 className="size-4 animate-spin" />} {seguro === 'publicar' ? '¿Publicar ya?' : 'Publicar ahora'}
            </Button>
          )}
          {lista && (
            <Button size="sm" variant="secundario" onClick={marcar}>
              <Check className="size-4" /> Ya la publiqué
            </Button>
          )}
          {p.permalink && (
            <Button size="sm" variant="secundario" onClick={() => window.open(p.permalink!, '_blank', 'noopener')}>
              <ExternalLink className="size-4" /> Ver en Instagram
            </Button>
          )}
          <span className="ml-auto flex">
            {!idea && p.estado !== 'cambios' && p.estado !== 'publicada' && (
              <Button size="icono" variant="fantasma" onClick={editar} aria-label="Editar" title="Editar">
                <Pencil className="size-4" />
              </Button>
            )}
            <Button
              size={seguro === 'borrar' ? 'sm' : 'icono'}
              variant={seguro === 'borrar' ? 'peligro' : 'fantasma'}
              onClick={() => doble('borrar', borrar)}
              disabled={!!ocupado}
              aria-label="Borrar"
              title="Borrar"
            >
              {seguro === 'borrar' ? '¿Borrar?' : <Trash2 className="size-4" />}
            </Button>
          </span>
        </div>
      )}
    </li>
  )
}

type Guardar = (d: Partial<PiezaContenido>, id: string | null) => Promise<PiezaContenido>

/** Día y hora por defecto: el próximo lunes, miércoles o viernes a las 19 de Argentina */
function proximaFecha() {
  const d = new Date(Date.now() + 86_400_000)
  while (![1, 3, 5].includes(d.getDay())) d.setDate(d.getDate() + 1)
  return `${diaHora(d.toISOString()).date}T19:00`
}

function FormPieza({ panel, pieza, guardar, onCerrar }: { panel: PanelContenido; pieza: PiezaContenido | null; guardar: Guardar; onCerrar: () => void }) {
  const { miembro } = useAuth()
  const idea = pieza?.estado === 'idea'
  const respondida = pieza?.estado === 'aprobada' || pieza?.estado === 'error'
  const [medios, setMedios] = useState(pieza?.medios ?? [])
  const [titulo, setTitulo] = useState(idea ? '' : (pieza?.titulo ?? ''))
  const [tema, setTema] = useState(idea ? pieza.titulo : '')
  const [caption, setCaption] = useState(pieza?.caption ?? '')
  const [fecha, setFecha] = useState(() => {
    if (!pieza?.fecha) return proximaFecha()
    const f = diaHora(pieza.fecha)
    return `${f.date}T${f.hora}`
  })
  const [subiendo, setSubiendo] = useState(false)
  const [escribiendo, setEscribiendo] = useState(false)
  const [guardando, setGuardando] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const archivo = useRef<HTMLInputElement>(null)
  const nuevos = useRef<string[]>([])
  const guardado = useRef(false)
  const reel = medios.some((m) => esVideo(m.path))

  // Lo que se subió y no se guardó se borra al cerrar
  useEffect(
    () => () => {
      if (!guardado.current) void borrarMedios(nuevos.current)
    },
    [],
  )

  const agregar = async (lista: File[]) => {
    if (!lista.length) return
    setSubiendo(true)
    setError(null)
    try {
      const video = lista.find((f) => esVideo(f.name))
      if (video && medios.length) throw new Error('Un reel lleva un solo video. Sacá lo que hay antes de subirlo.')
      if (video) {
        const m = await subirPieza(panel.id, lista)
        nuevos.current.push(...m.map((x) => x.path))
        setMedios(m)
      } else if (reel) {
        const m = await subirMedio(panel.id, lista[0], true)
        nuevos.current.push(m.path)
        setMedios((x) => [...x.filter((i) => esVideo(i.path)), m])
      } else {
        for (const f of lista.slice(0, 10 - medios.length)) {
          const m = await subirMedio(panel.id, f)
          nuevos.current.push(m.path)
          setMedios((x) => [...x, m])
        }
      }
    } catch (e) {
      setError(texto(e, 'No se pudo subir.'))
    }
    setSubiendo(false)
  }

  const escribir = async () => {
    if (!tema.trim()) return setError('Contá en una línea de qué es la publicación.')
    setEscribiendo(true)
    setError(null)
    try {
      setCaption(await escribirTextoCliente(panel.id, tema, tapaDe({ medios })))
    } catch (e) {
      setError(texto(e, 'No se pudo escribir el texto.'))
    }
    setEscribiendo(false)
  }

  const enviar = async (estado: EstadoContenido) => {
    setError(null)
    const d = fecha ? new Date(`${fecha}:00-03:00`) : null
    if (estado !== 'borrador') {
      if (!medios.length) return setError('Le falta la imagen o el video.')
      if (reel && !tapaDe({ medios })) return setError('Al reel le falta la portada.')
      if (!caption.trim()) return setError('Le falta el texto.')
      if (!d) return setError('Elegí el día y la hora.')
      if (estado === 'propuesta' && d.getTime() < Date.now()) return setError('Esa fecha ya pasó. Elegí otra.')
    }
    setGuardando(estado)
    try {
      await guardar(
        {
          medios,
          titulo: titulo.trim(),
          caption: caption.trim(),
          fecha: d?.toISOString() ?? null,
          estado,
          ...(estado === 'propuesta' ? { pedido: null } : {}),
          ...(pieza ? {} : { panel_id: panel.id, creado_por: miembro?.nombre ?? null }),
        },
        pieza?.id ?? null,
      )
      guardado.current = true
      const quedan = new Set(medios.map((m) => m.path))
      await borrarMedios([...(pieza?.medios ?? []).map((m) => m.path), ...nuevos.current].filter((x) => !quedan.has(x)))
      onCerrar()
    } catch (e) {
      setError(texto(e, 'No se pudo guardar.'))
      setGuardando(null)
    }
  }
  const trabajando = !!guardando || subiendo
  const boton = (estado: EstadoContenido, label: string, icono: ReactNode, secundario = false) => (
    <Button variant={secundario ? 'secundario' : 'primario'} onClick={() => enviar(estado)} disabled={trabajando}>
      {guardando === estado ? <Loader2 className="size-4 animate-spin" /> : icono} {label}
    </Button>
  )

  return (
    <Modal
      abierto
      onCerrar={onCerrar}
      titulo={!pieza || idea ? 'Nueva publicación' : 'Editar publicación'}
      subtitulo={`Para ${nombrePanel(panel)}`}
      pie={
        respondida ? (
          <>
            {boton(pieza!.estado, 'Guardar', <Check className="size-4" />)}
            <p className="min-w-0 flex-1 text-sm text-tenue">Si cambiás las imágenes, el título o el texto, el cliente la vuelve a aprobar.</p>
          </>
        ) : (
          <>
            {boton('propuesta', pieza?.estado === 'propuesta' ? 'Guardar' : 'Mandar a revisar', <Send className="size-4" />)}
            {pieza?.estado !== 'cambios' && boton('borrador', pieza?.estado === 'propuesta' ? 'Volver a borrador' : 'Guardar borrador', null, true)}
          </>
        )
      }
    >
      <div className="space-y-5">
        {pieza?.pedido && (
          <div className="rounded-lg bg-aviso-tenue px-3.5 py-3 text-sm">
            <b className="block">Lo que pidió el cliente</b>
            <span className="break-words whitespace-pre-wrap">{pieza.pedido}</span>
          </div>
        )}
        <div>
          <p className="mb-1.5 text-sm font-semibold">Imágenes o video</p>
          <div className="grid grid-cols-4 gap-2">
            {medios.map((m, i) => (
              <div key={m.path} className="relative aspect-[4/5] overflow-hidden rounded-lg bg-elevada">
                {esVideo(m.path) ? (
                  <video src={urlContenido(m.path)} muted playsInline className="size-full object-cover" />
                ) : (
                  <img src={urlContenido(m.path)} alt="" className="size-full object-cover" />
                )}
                <span className="absolute bottom-1 left-1 rounded bg-black/65 px-1.5 text-[11px] text-white">{reel ? (esVideo(m.path) ? 'Video' : 'Portada') : i + 1}</span>
                <button
                  type="button"
                  aria-label="Sacar"
                  onClick={() => setMedios((x) => x.filter((y) => y.path !== m.path))}
                  className="absolute top-1 right-1 inline-flex size-7 cursor-pointer items-center justify-center rounded-full bg-black/65 text-white hover:bg-black"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            ))}
            {(reel ? medios.length < 2 : medios.length < 10) && (
              <button
                type="button"
                onClick={() => archivo.current?.click()}
                disabled={subiendo}
                className="flex aspect-[4/5] cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-borde-fuerte text-xs text-tenue hover:border-acento hover:text-acento-texto"
              >
                {subiendo ? <Loader2 className="size-5 animate-spin" /> : <ImagePlus className="size-5" />}
                {subiendo ? 'Subiendo…' : reel ? 'Portada' : 'Agregar'}
              </button>
            )}
          </div>
          <p className="mt-1.5 text-[13px] text-tenue">Hasta 10 fotos, o un video MP4 de hasta 50 MB con su portada.</p>
          <input
            ref={archivo}
            type="file"
            accept={reel ? 'image/*' : 'image/*,video/mp4'}
            multiple={!reel}
            hidden
            onChange={(e) => {
              const l = Array.from(e.target.files ?? [])
              e.target.value = ''
              void agregar(l)
            }}
          />
        </div>
        <Field label="Título" ayuda="La frase que se lee primero.">
          <Input value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={200} />
        </Field>
        <Field label="De qué se trata">
          <span className="flex gap-2">
            <Input value={tema} onChange={(e) => setTema(e.target.value)} placeholder="Ej.: la promo de invierno" />
            <Button variant="secundario" onClick={escribir} disabled={escribiendo} title="Claude escribe el texto con la voz de la marca">
              {escribiendo ? <Loader2 className="size-4 animate-spin" /> : <Wand2 className="size-4" />} Escribir
            </Button>
          </span>
        </Field>
        <Field label={`Texto (${caption.length}/2200)`}>
          <Textarea rows={8} value={caption} onChange={(e) => setCaption(e.target.value.slice(0, 2200))} />
        </Field>
        <Field label="Día y hora (Argentina)">
          <Input type="datetime-local" value={fecha} onChange={(e) => setFecha(e.target.value)} className="sm:w-64" />
        </Field>
        {error && <ErrorBox mensaje={error} />}
      </div>
    </Modal>
  )
}

function ImportarFeed({ panelId, feed, guardar, onCerrar }: { panelId: string; feed: { piezas: PiezaFeed[]; faltan: string[] }; guardar: Guardar; onCerrar: () => void }) {
  const { miembro } = useAuth()
  const conArchivos = feed.piezas.filter((p) => p.archivos.length)
  const [van, setVan] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Si se corta, "Seguir" arranca en la que falló: no repite las que ya entraron
  const desde = useRef(0)
  const parar = useRef(false)
  useEffect(() => {
    parar.current = false
    return () => {
      parar.current = true
    }
  }, [])
  const importar = async () => {
    setError(null)
    try {
      while (desde.current < conArchivos.length && !parar.current) {
        const p = conArchivos[desde.current]
        setVan(desde.current)
        const medios = await subirPieza(panelId, p.archivos)
        try {
          await guardar({ panel_id: panelId, titulo: p.titulo, caption: p.caption, fecha: p.fecha, medios, estado: 'borrador', creado_por: miembro?.nombre ?? null }, null)
        } catch (e) {
          await borrarMedios(medios.map((m) => m.path))
          throw e
        }
        desde.current++
      }
      if (!parar.current) onCerrar()
    } catch (e) {
      setError(texto(e, 'Se cortó la importación.'))
      setVan(null)
    }
  }
  return (
    <Modal
      abierto
      onCerrar={onCerrar}
      titulo="Importar feed"
      subtitulo="Entran como borradores: el cliente no las ve hasta que se las mandes a revisar."
      pie={
        <Button onClick={importar} disabled={van != null || !conArchivos.length || feed.faltan.length > 0}>
          {van != null ? <Loader2 className="size-4 animate-spin" /> : <CalendarClock className="size-4" />}
          {van != null ? `Subiendo ${van + 1} de ${conArchivos.length}…` : error ? 'Seguir' : `Importar ${conArchivos.length}`}
        </Button>
      }
    >
      <div className="space-y-4">
        {error && <ErrorBox mensaje={error} />}
        {feed.faltan.length > 0 && <ErrorBox mensaje={`Faltan archivos en la carpeta: ${feed.faltan.slice(0, 8).join(', ')}${feed.faltan.length > 8 ? '…' : ''}`} />}
        <ul className="divide-y divide-borde">
          {feed.piezas.map((p, i) => (
            <li key={i} className="flex justify-between gap-4 py-2.5 text-sm">
              <span className="min-w-0 truncate font-medium">{p.titulo}</span>
              <span className="shrink-0 text-tenue">{p.fecha ? cuando(p.fecha) : 'sin fecha'}</span>
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  )
}

function MarcarPublicada({ guardar, onCerrar }: { guardar: (permalink: string | null) => Promise<unknown>; onCerrar: () => void }) {
  const [link, setLink] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [yendo, setYendo] = useState(false)
  const ok = async () => {
    const t = link.trim()
    if (t && !/^https:\/\/(www\.)?instagram\.com\//i.test(t)) return setError('Pegá el link de la publicación, empieza con https://www.instagram.com/')
    setYendo(true)
    try {
      await guardar(t ? t.replace(/[?#].*$/, '') : null)
      onCerrar()
    } catch (e) {
      setError(texto(e, 'No se pudo guardar.'))
      setYendo(false)
    }
  }
  return (
    <Modal
      abierto
      onCerrar={onCerrar}
      titulo="Ya la publiqué"
      pie={
        <Button onClick={ok} disabled={yendo}>
          {yendo ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />} Marcar como publicada
        </Button>
      }
    >
      <div className="space-y-4">
        <Field label="Link de la publicación (opcional)">
          <Input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://www.instagram.com/p/…" />
        </Field>
        {error && <ErrorBox mensaje={error} />}
      </div>
    </Modal>
  )
}
