import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, IdCard, PackageCheck, Pencil, RefreshCw, Sparkles, X } from 'lucide-react'
import { FichasCliente } from '../features/fichas/FichasCliente'
import { ETAPAS_GANADAS, TIPOS_CLIENTE, type MediaCliente as Media, type PrecioSolucion as Precio, type Sintesis } from '../types/db'
import { useAuth } from '../auth/AuthProvider'
import { actualizarProspecto, useMiembros, useProspectos } from '../features/pipeline/useProspectos'
import { ProspectoForm } from '../features/pipeline/ProspectoForm'
import { ESTILO_ETAPA } from '../features/pipeline/etapas'
import { useDemosParaSelector } from '../features/fichas/useFichas'
import { useServicios } from '../features/cotizador/useCotizador'
import { useGrabaciones } from '../features/grabaciones/useGrabaciones'
import { IntervencionForm } from '../features/grabaciones/IntervencionForm'
import { ESTADO_GRABACION, lineaDeAnalisis, ORIGEN_GRABACION } from '../features/grabaciones/estados'
import {
  actualizarSintesis,
  buscarMediaCliente,
  dominio,
  esperarIntervencion,
  estimarPrecios,
  guardarSoluciones,
  leerMedia,
  leerSintesis,
  precioEnPropuestas,
  useHistoriaClientes,
  usuarioInstagram,
  useLogosClientes,
  sincronizarPropuestas,
} from '../features/clientes/useClientes'
import { LogoCliente } from '../features/clientes/LogoCliente'
import { PrecioSolucion } from '../features/clientes/PrecioSolucion'
import { LinksCliente } from '../features/clientes/LinksCliente'
import { MediaCliente } from '../features/clientes/MediaCliente'
import { Entregables } from '../features/clientes/Entregables'
import { SolucionesEtapas, sinEtapa } from '../features/clientes/SolucionesEtapas'
import { HacerAhora } from '../features/clientes/HacerAhora'
import { FaltaSaber, respondidasDe } from '../features/clientes/FaltaSaber'
import { AccionesSolucion } from '../features/clientes/AccionesSolucion'
import { useSoluciones } from '../features/clientes/useSoluciones'
import { InstagramCliente } from '../features/clientes/InstagramCliente'
import { AgentesCliente } from '../features/agentes/AgentesCliente'
import { VideosCliente } from '../features/videos/VideosCliente'
import { PropuestasCliente } from '../features/cotizador/PropuestasCliente'
import { useDemosCliente } from '../features/demos/useDemos'
import { BotonDemo } from '../features/demos/BotonDemo'
import { MaterialDemoForm } from '../features/demos/MaterialDemoForm'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { ErrorBox } from '../components/ui/ErrorBox'
import { PantallaCarga, Spinner } from '../components/ui/Spinner'
import { crearVideo, useVideosAutomaticos } from '../features/videos/useVideos'
import { ETAPA_LABEL, hoyISO, normalizarUrl, numeroCotizacion, precioServicio } from '../lib/format'

function Bloque({ titulo, children, acciones, className = '' }: { titulo: string; children: React.ReactNode; acciones?: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-borde bg-superficie p-4 sm:p-5 ${className}`}>
      <div className="mb-3 flex items-center gap-2">
        <h2 className="min-w-0 flex-1 text-[19px] font-bold">{titulo}</h2>
        {acciones}
      </div>
      {children}
    </section>
  )
}

function Dato({ label, valor }: { label: string; valor: React.ReactNode }) {
  return (
    <div className="flex gap-3 py-1.5 text-sm">
      <span className="w-24 shrink-0 text-tenue">{label}</span>
      <span className="min-w-0 flex-1 break-words">{valor || <span className="text-tenue">—</span>}</span>
    </div>
  )
}

export function ClientePage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { miembro } = useAuth()
  const { prospectos, cargando, guardar, eliminar, ordenAlFinal, recargar: recargarProspectos } = useProspectos()
  const { porCliente, cargando: cargandoHistoria, recargar: recargarHistoria } = useHistoriaClientes()
  const { filas: servicios } = useServicios()
  const { crearIntervencion } = useGrabaciones()
  const miembros = useMiembros()
  const demos = useDemosParaSelector()
  const armadas = useDemosCliente(id)
  const soluciones = useSoluciones(id)
  const [materialDe, setMaterialDe] = useState<string | null>(null)
  const demoMaterial = armadas.demos.find((d) => d.id === materialDe)

  const [editando, setEditando] = useState(false)
  const [intervencion, setIntervencion] = useState(false)
  const [sintesisNueva, setSintesisNueva] = useState<Sintesis | null>(null)
  const [actualizando, setActualizando] = useState(false)
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null)
  const [datosAbierto, setDatosAbierto] = useState(false)
  const [mediaNueva, setMediaNueva] = useState<Media[] | null>(null)
  const { activo: videosAuto } = useVideosAutomaticos()
  const [buscandoMedia, setBuscandoMedia] = useState(false)
  const mediaPedida = useRef<string | null>(null)
  // El logo de la marca para el encabezado (sigue a la media aunque se acabe de cambiar)
  const actualLogo = prospectos.find((x) => x.id === id)
  const logos = useLogosClientes(actualLogo ? [{ ...actualLogo, media: mediaNueva ?? actualLogo.media }] : [])
  const datosRef = useRef<HTMLDivElement>(null)

  // Carpetas armadas antes del plan por etapas: si alguna solución no tiene "Etapa N:", la síntesis se rearma sola
  // una vez (Claude las ordena y agrupa por etapa según las intervenciones), así todas se ven por etapas
  const ordenando = useRef<string | null>(null)
  useEffect(() => {
    const q = prospectos.find((x) => x.id === id)
    const sol = q?.sintesis?.soluciones ?? []
    if (!q || cargandoHistoria || sintesisNueva || ordenando.current === q.id) return
    if (!sol.length || sol.every((x) => /^\s*etapa\s+\d+/i.test(x.solucion))) return
    ordenando.current = q.id
    setActualizando(true)
    actualizarSintesis(q.id)
      .then(setSintesisNueva)
      .catch(() => {}) // si falla (por ejemplo sin crédito de Claude), queda como estaba
      .finally(() => setActualizando(false))
  }, [id, prospectos, cargandoHistoria, sintesisNueva])

  // Costos de las soluciones: si alguna no tiene, el hub los estima solo (mercado + tipo de intervención), una vez por
  // carpeta; mientras trabaja (`precios_estimando`), se relee la carpeta cada 6 s hasta que termina (tope 4 min)
  const [estimando, setEstimando] = useState(false)
  const estimada = useRef<string | null>(null)
  useEffect(() => {
    const q = prospectos.find((x) => x.id === id)
    const sin = sintesisNueva ?? q?.sintesis
    if (!q || !sin || actualizando || estimada.current === q.id) return
    const recientes = sin.precios_estimando && Date.now() - Date.parse(sin.precios_estimando) < 4 * 60_000
    if (!recientes && !(sin.soluciones ?? []).some((x) => !x.precio)) return
    estimada.current = q.id
    setEstimando(true)
    ;(recientes ? Promise.resolve() : estimarPrecios(q.id)).catch(() => setEstimando(false))
  }, [id, prospectos, sintesisNueva, actualizando])
  useEffect(() => {
    if (!estimando || !id) return
    const desde = Date.now()
    const t = window.setInterval(async () => {
      const fresca = await leerSintesis(id).catch(() => null)
      if (fresca && !fresca.precios_estimando) {
        setSintesisNueva(fresca)
        setEstimando(false)
      } else if (Date.now() - desde > 4 * 60_000) setEstimando(false)
    }, 6000)
    return () => window.clearInterval(t)
  }, [estimando, id])
  useEffect(() => setEstimando(false), [id])

  // El box de datos se cierra con Esc, tocando afuera o al cambiar de cliente
  useEffect(() => {
    setDatosAbierto(false)
    setMediaNueva(null)
    setBuscandoMedia(false)
  }, [id])
  useEffect(() => setSintesisNueva(null), [id]) // la síntesis recién rearmada es de este cliente, no del siguiente
  useEffect(() => {
    if (!datosAbierto) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setDatosAbierto(false)
    const onClick = (e: PointerEvent) => {
      if (datosRef.current && !datosRef.current.contains(e.target as Node)) setDatosAbierto(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onClick)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onClick)
    }
  }, [datosAbierto])

  // Media del cliente: si la carpeta no tiene ninguna y el hub nunca la buscó, la busca solo (una vez) en su Instagram,
  // su web y Google Maps; mientras tanto se relee cada 6 s (hasta 2 min) y aparece en Datos → Media
  const buscarMedia = useCallback(
    async (pid: string, forzar: boolean) => {
      setBuscandoMedia(true)
      try {
        await buscarMediaCliente(pid, forzar)
        const antes = (forzar ? (mediaNueva ?? []) : []).length
        for (let i = 0; i < 20; i++) {
          await new Promise((r) => setTimeout(r, 6000))
          if (mediaPedida.current !== pid) return
          const m = await leerMedia(pid)
          if (m.length > antes) {
            setMediaNueva(m)
            if (i > 3) break
          }
        }
      } catch {
        // sin media nueva: queda para subirla a mano
      } finally {
        if (mediaPedida.current === pid) setBuscandoMedia(false)
      }
    },
    [mediaNueva],
  )
  useEffect(() => {
    const q = prospectos.find((x) => x.id === id)
    if (!q || mediaPedida.current === q.id) return
    if ((q.media ?? []).length || q.media_buscada || !(q.instagram || q.web || q.empresa || q.nombre)) return
    mediaPedida.current = q.id
    buscarMedia(q.id, false)
  }, [id, prospectos, buscarMedia])

  // Después de todos los hooks: si se corta antes, el render siguiente llama más hooks y React tira la pantalla entera
  if (cargando || cargandoHistoria) return <PantallaCarga />
  const p = prospectos.find((x) => x.id === id)
  if (!p) return <p className="p-10 text-center text-tenue">No se encontró el cliente.</p>

  const historia = porCliente.get(p.id) ?? []
  const respondidas = respondidasDe(historia)
  const s = sintesisNueva ?? p.sintesis
  const porId = new Map(servicios.map((x) => [x.id, x]))
  const estilo = ESTILO_ETAPA[p.etapa]
  const procesando = historia.some((g) => g.estado === 'transcribiendo' || g.estado === 'analizando')

  const rearmar = async () => {
    setActualizando(true)
    setMensaje(null)
    try {
      setSintesisNueva(await actualizarSintesis(p.id))
    } catch (e) {
      setMensaje({ tipo: 'error', texto: e instanceof Error ? e.message : 'No se pudo actualizar.' })
    } finally {
      setActualizando(false)
    }
  }

  const aPipeline = async (accion: string, fecha: string | null) => {
    setMensaje(null)
    try {
      await actualizarProspecto(p.id, { proxima_accion: accion, fecha_proxima_accion: fecha })
      setMensaje({ tipo: 'ok', texto: `Listo: "${accion}" quedó como próxima acción en el pipeline.` })
    } catch (e) {
      setMensaje({ tipo: 'error', texto: e instanceof Error ? e.message : 'No se pudo guardar.' })
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1100px] px-4 pt-6 pb-16 md:px-10 md:pt-8">
      <Link to="/clientes" className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-acento-texto hover:underline">
        <ArrowLeft className="size-4" /> Clientes
      </Link>

      <header className="mb-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded-md px-[9px] py-[3px] text-xs font-semibold ${estilo.fondo} ${estilo.texto}`}>{ETAPA_LABEL[p.etapa]}</span>
          {p.tipo_cliente && (
            <span className="rounded-md border border-borde-fuerte px-2 py-0.5 text-xs font-medium text-suave">
              {TIPOS_CLIENTE.find((t) => t.valor === p.tipo_cliente)?.label}
            </span>
          )}
          {[p.rubro, p.industria].filter(Boolean).length > 0 && (
            <span className="text-sm text-tenue">{[p.rubro, p.industria].filter(Boolean).join(' · ')}</span>
          )}
        </div>
        <div className="mt-2 flex items-center gap-3">
          <LogoCliente url={logos[p.id]} nombre={p.empresa || p.nombre} className="size-14" />
          <div className="min-w-0">
            <h1 className="text-[28px] leading-tight font-bold sm:text-[32px]">{p.empresa || p.nombre}</h1>
            {p.empresa && <p className="text-suave">{p.nombre}</p>}
          </div>
        </div>
        {p.descripcion && <p className="mt-2 max-w-[70ch] text-sm text-suave">{p.descripcion}</p>}
        <div ref={datosRef} className="relative mt-3 flex flex-wrap items-center gap-x-2 gap-y-1.5">
          <button
            type="button"
            onClick={() => setDatosAbierto((v) => !v)}
            aria-expanded={datosAbierto}
            aria-controls="datos-cliente"
            title="Datos del cliente"
            className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-[10px] border px-2.5 text-sm font-semibold transition-colors ${
              datosAbierto ? 'border-acento bg-acento-tenue text-acento-texto' : 'border-borde text-suave hover:bg-elevada hover:text-texto'
            }`}
          >
            <IdCard className="size-4" /> Datos
          </button>
          <LinksCliente p={p} iconos />

          {datosAbierto && (
            <div
              id="datos-cliente"
              role="dialog"
              aria-label="Datos del cliente"
              className="absolute top-full right-0 left-0 z-30 mt-2 max-h-[78vh] overflow-y-auto rounded-2xl border border-borde-fuerte bg-superficie p-4 shadow-2xl animate-aparecer sm:right-auto sm:w-[380px] sm:p-5"
            >
              <div className="mb-2 flex items-center gap-2">
                <h2 className="min-w-0 flex-1 text-[19px] font-bold">Datos</h2>
                <Button
                  size="sm"
                  variant="fantasma"
                  onClick={() => {
                    setDatosAbierto(false)
                    setEditando(true)
                  }}
                >
                  <Pencil className="size-4" /> Editar
                </Button>
                <Button size="icono" variant="fantasma" onClick={() => setDatosAbierto(false)} aria-label="Cerrar datos">
                  <X className="size-4" />
                </Button>
              </div>
              <Dato label="Contacto" valor={p.nombre} />
              <Dato label="Empresa" valor={p.empresa} />
              <Dato label="Mail" valor={p.email} />
              <Dato label="Teléfono" valor={p.telefono} />
              <Dato
                label="Instagram"
                valor={
                  p.instagram && (
                    <a href={normalizarUrl(p.instagram)} target="_blank" rel="noreferrer" className="text-acento-texto hover:underline">
                      {usuarioInstagram(p.instagram)}
                    </a>
                  )
                }
              />
              <Dato
                label="Web"
                valor={
                  p.web && (
                    <a href={normalizarUrl(p.web)} target="_blank" rel="noreferrer" className="text-acento-texto hover:underline">
                      {dominio(p.web)}
                    </a>
                  )
                }
              />
              <Dato label="Rubro" valor={p.rubro} />
              <Dato label="Industria" valor={p.industria} />
              <MediaCliente
                prospectoId={p.id}
                media={mediaNueva ?? p.media ?? []}
                cambio={setMediaNueva}
                buscando={buscandoMedia}
                onBuscar={() => {
                  mediaPedida.current = p.id
                  buscarMedia(p.id, true)
                }}
              />
            </div>
          )}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button onClick={() => setIntervencion(true)}>
            <Sparkles className="size-4" /> Nueva intervención
          </Button>
        </div>
      </header>

      {mensaje && (
        <div className="mb-5">
          {mensaje.tipo === 'error' ? (
            <ErrorBox mensaje={mensaje.texto} />
          ) : (
            <p className="rounded-[10px] bg-ok-tenue px-3.5 py-3 text-sm text-ok">{mensaje.texto}</p>
          )}
        </div>
      )}

      {/* Lo primero de la carpeta: qué quiere el cliente y qué le proponemos (lado a lado en la compu) */}
      <div className="mb-4 flex flex-col gap-4">
        {procesando && (
          <div className="flex items-center gap-3 rounded-2xl border border-borde bg-superficie p-4">
            <Spinner />
            <p className="text-sm text-suave">Hay una intervención analizándose. Cuando termine, se actualiza este resumen.</p>
          </div>
        )}
        {s ? (
          // En la compu: Objetivos y Hacé ahora apilados a la izquierda y las soluciones a la derecha, a la misma altura
          // (Hacé ahora se estira hasta el fondo de las soluciones); debajo, Falta saber a todo el ancho, así no deja
          // espacio en blanco al costado. En el celular, uno abajo del otro.
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2 lg:grid-rows-[auto_1fr_auto]">
            <Bloque
              className="lg:col-start-1"
              titulo="Objetivos del cliente"
              acciones={
                <Button size="sm" variant="fantasma" onClick={rearmar} disabled={actualizando} title="Volver a armar con todo lo del cliente">
                  <RefreshCw className={`size-4 ${actualizando ? 'animate-spin' : ''}`} /> {actualizando ? 'Actualizando…' : 'Actualizar'}
                </Button>
              }
            >
              <ul className="flex flex-col gap-1.5">
                {s.objetivos.map((o, i) => (
                  <li key={i} className="flex gap-2 leading-snug">
                    <span className="mt-[9px] size-1.5 shrink-0 rounded-full bg-acento-texto" aria-hidden />
                    {o}
                  </li>
                ))}
              </ul>
            </Bloque>
            <Bloque titulo="Soluciones que le proponemos" className="lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-stretch">
              <SolucionesEtapas
                soluciones={s.soluciones}
                onReordenar={async (soluciones) => {
                  const nueva = { ...s, soluciones }
                  try {
                    await guardarSoluciones(p.id, nueva)
                    setSintesisNueva(nueva)
                  } catch (e) {
                    setMensaje({ tipo: 'error', texto: e instanceof Error ? e.message : 'No se pudo guardar el orden.' })
                    throw e
                  }
                  // Las propuestas abiertas siguen a la carpeta (etapas y precios; los textos se reescriben solos)
                  // y, si su video es del hub y están prendidos los automáticos, se arma uno nuevo
                  try {
                    const cambiadas = await sincronizarPropuestas(p.id)
                    if (!cambiadas.length) return
                    const nums = cambiadas.map((c) => numeroCotizacion(c.numero)).join(', ')
                    const delHub = cambiadas.some((c) => c.video === 'hub')
                    const aMano = cambiadas.some((c) => c.video === 'a_mano')
                    if (delHub && videosAuto !== false) await crearVideo({ prospecto_id: p.id }, 'cliente').catch(() => null)
                    setMensaje({
                      tipo: 'ok',
                      texto: `Actualicé ${cambiadas.length === 1 ? 'la propuesta' : 'las propuestas'} ${nums} con las etapas nuevas; los textos se reescriben en un minuto.${
                        delHub && videosAuto !== false ? ' Estoy armando el video nuevo (queda en Videos; guardalo para que vaya en la propuesta).' : ''
                      }${aMano ? ' El video de la propuesta está hecho a mano: hay que rehacerlo con las etapas nuevas.' : ''}`,
                    })
                  } catch (e) {
                    setMensaje({ tipo: 'error', texto: e instanceof Error ? e.message : 'No se pudieron actualizar las propuestas.' })
                  }
                }}
                servicio={(x) => {
                  const cat = x.servicio_id ? porId.get(x.servicio_id) : undefined
                  // El costo de esta solución (estimado por el hub o puesto a mano); se edita tocándolo
                  const cambiarPrecio = async (precio: Precio | null) => {
                    const nueva = { ...s, soluciones: s.soluciones.map((y) => (y.solucion === x.solucion ? { ...y, precio } : y)) }
                    setSintesisNueva(nueva)
                    await guardarSoluciones(p.id, nueva)
                    // Editado a mano: pasa también a las propuestas abiertas del cliente (borrador o enviada)
                    if (precio?.manual && x.servicio_id) {
                      const numeros = await precioEnPropuestas(p.id, x.servicio_id, precio.implementacion, precio.mensual)
                      if (numeros.length)
                        setMensaje({
                          tipo: 'ok',
                          texto: `Actualicé el precio en ${numeros.length === 1 ? 'la propuesta' : 'las propuestas'} ${numeros.map(numeroCotizacion).join(', ')}.`,
                        })
                    }
                  }
                  return (
                    <>
                      <Badge tono="neutro" className="max-w-full border border-acento text-texto! @max-md:whitespace-normal!">
                        {cat?.nombre ?? x.servicio}
                      </Badge>
                      <PrecioSolucion
                        precio={x.precio}
                        estimando={estimando}
                        catalogo={cat ? precioServicio(cat) : null}
                        guardar={cambiarPrecio}
                        reestimar={async () => {
                          await cambiarPrecio(null)
                          await estimarPrecios(p.id)
                          setEstimando(true)
                        }}
                      />
                    </>
                  )
                }}
                acciones={(x) => {
                  const cat = x.servicio_id ? porId.get(x.servicio_id) : undefined
                  // Las demos se vinculan por el texto de la solución sin "Etapa N:", así no se pierden al renumerar
                  const demo = armadas.demos.find((d) => sinEtapa(d.solucion) === sinEtapa(x.solucion))
                  return (
                    <>
                      {/* "Armar demo" solo para los servicios con demo web (o si ya tiene una); el resto, "Ver" el flujo */}
                      {cat?.demo || demo ? (
                        <BotonDemo
                          demo={demo}
                          onMaterial={() => setMaterialDe(demo?.id ?? null)}
                          onArmar={() =>
                            armadas.armar(x.solucion, cat?.nombre ?? x.servicio ?? null).catch((e) => {
                              setMensaje({ tipo: 'error', texto: e instanceof Error ? e.message : 'No se pudo armar la demo.' })
                            })
                          }
                        />
                      ) : null}
                      <AccionesSolucion
                        solucion={sinEtapa(x.solucion)}
                        servicio={cat?.nombre ?? x.servicio ?? null}
                        ver={!(cat?.demo || demo)}
                        empezar={ETAPAS_GANADAS.includes(p.etapa)}
                        soluciones={soluciones}
                      />
                    </>
                  )
                }}
              />
            </Bloque>
            <Bloque titulo="Hacé ahora" className="lg:col-start-1 lg:self-stretch">
              <HacerAhora
                tareas={s.hacer_ahora}
                guardar={async (hacer_ahora) => {
                  const nueva = { ...s, hacer_ahora }
                  setSintesisNueva(nueva)
                  await guardarSoluciones(p.id, nueva)
                }}
                alPipeline={(h) => aPipeline(h.accion, h.fecha)}
                agendar={(h) => navigate(`/inicio?${new URLSearchParams({ agendar: '1', titulo: h.accion, fecha: h.fecha ?? hoyISO(), prospecto: p.id })}`)}
              />
            </Bloque>

            {(s.falta_saber.length > 0 || respondidas.length > 0) && (
              // Solo preguntas para el cliente (las tareas nuestras van en "Hacé ahora"); se responden acá y el hub
              // rearma la carpeta con las respuestas. Las ya respondidas se ven y se corrigen desde su ícono.
              <FaltaSaber
                  className="lg:col-span-2"
                  respondidas={respondidas}
                  prospectoId={p.id}
                  para={p.empresa || p.nombre}
                  preguntas={s.falta_saber}
                  enviar={async (texto) => {
                    const gid = await crearIntervencion({
                      archivo: null,
                      mime: null,
                      segundos: null,
                      texto,
                      urls: [],
                      titulo: 'Respuestas a Falta saber',
                      prospecto_id: p.id,
                      grabado_por: miembro?.email ?? null,
                    })
                    await esperarIntervencion(gid)
                    const fresca = await leerSintesis(p.id)
                    if (fresca) setSintesisNueva(fresca)
                    await Promise.all([recargarProspectos(), recargarHistoria()])
                    setMensaje({ tipo: 'ok', texto: 'Listo: la carpeta se actualizó con tus respuestas.' })
                  }}
                />
            )}
          </div>
        ) : (
          <section className="rounded-2xl border border-dashed border-borde-fuerte px-6 py-8 text-center">
            <p className="font-semibold">Todavía no hay objetivos ni soluciones</p>
            <p className="mx-auto mt-1 max-w-md text-sm text-tenue">
              Cargá una intervención (un audio, el chat o tus notas) y Claude arma los objetivos del cliente y las soluciones que le podemos proponer.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Button onClick={() => setIntervencion(true)}>
                <Sparkles className="size-4" /> Nueva intervención
              </Button>
              {historia.some((g) => g.analisis) && (
                <Button variant="secundario" onClick={rearmar} disabled={actualizando}>
                  <RefreshCw className={`size-4 ${actualizando ? 'animate-spin' : ''}`} /> Armar con lo que hay
                </Button>
              )}
            </div>
          </section>
        )}
      </div>

      {/* Entregables: todo lo que le armamos al cliente, a todo el ancho. Un bloque por tipo, repartidos en
          columnas sin huecos (3 en la compu, 2 en tablet; en el celular, deslizando) y arrastrables (Entregables.tsx). */}
      <section aria-labelledby="titulo-entregables" className="mb-4 rounded-2xl border border-borde bg-superficie p-3 sm:p-4">
        <div className="mb-3 flex items-center gap-2 px-1">
          <PackageCheck className="size-5 text-acento-texto" />
          <h2 id="titulo-entregables" className="text-[19px] font-bold">
            Entregables
          </h2>
          <span className="ml-auto text-xs text-tenue md:hidden">Deslizá para ver más →</span>
        </div>
        <Entregables
          bloques={[
            { id: 'propuestas', titulo: 'Propuestas', contenido: <PropuestasCliente prospectoId={p.id} nombre={p.empresa || p.nombre} /> },
            { id: 'fichas', titulo: 'Demos y sistemas', contenido: <FichasCliente p={p} /> },
            { id: 'agentes', titulo: 'Agentes', contenido: <AgentesCliente p={p} /> },
            {
              id: 'videos',
              titulo: 'Videos',
              contenido: <VideosCliente prospectoId={p.id} compacto puedeGenerar={historia.some((g) => g.analisis)} />,
            },
          ]}
        />
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex flex-col gap-4">
          <Bloque titulo="Intervenciones">
            {historia.length === 0 ? (
              <p className="text-sm text-tenue">Todavía no hay audios, chats ni reuniones de este cliente.</p>
            ) : (
              <ul className="-mx-1 flex flex-col">
                {historia.map((g) => {
                  const e = ESTADO_GRABACION[g.estado]
                  const linea = lineaDeAnalisis(g.analisis)
                  return (
                    <li key={g.id}>
                      <Link to={`/grabaciones/${g.id}`} className="flex gap-3 rounded-xl px-1 py-2.5 transition-colors hover:bg-elevada">
                        <span className="w-14 shrink-0 pt-0.5 text-[13px] text-tenue">
                          {new Date(g.created_at).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-2">
                            <Badge>{ORIGEN_GRABACION[g.origen ?? 'reunion']}</Badge>
                            <span className="truncate font-semibold">{g.titulo}</span>
                            {g.estado !== 'lista' && <Badge tono={e.tono}>{e.label}</Badge>}
                          </span>
                          {linea && <span className="mt-0.5 line-clamp-2 block text-sm text-suave">{linea}</span>}
                        </span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            )}
          </Bloque>
        </div>

        <aside className="flex min-w-0 flex-col gap-4">
          <InstagramCliente p={p} />
          {p.notas && (
            <Bloque titulo="Notas">
              <p className="text-sm whitespace-pre-line text-suave">{p.notas}</p>
            </Bloque>
          )}
          <Link to="/pipeline" className="text-center text-sm font-semibold text-acento-texto hover:underline">
            Ver en el pipeline
          </Link>
        </aside>
      </div>

      <ProspectoForm
        abierto={editando}
        prospecto={p}
        etapaInicial={p.etapa}
        miembros={miembros}
        demos={demos}
        emailActual={miembro?.email ?? ''}
        ordenAlFinal={ordenAlFinal}
        onCerrar={() => setEditando(false)}
        onGuardar={guardar}
        onEliminar={async (pid) => {
          await eliminar(pid)
          navigate('/clientes')
        }}
      />
      <IntervencionForm
        abierto={intervencion}
        prospectos={prospectos}
        prospectoInicial={p.id}
        onCerrar={() => setIntervencion(false)}
        onGuardar={async (d) => {
          const gid = await crearIntervencion({ ...d, grabado_por: miembro?.email ?? null })
          setIntervencion(false)
          navigate(`/grabaciones/${gid}`)
        }}
      />
      {demoMaterial && <MaterialDemoForm key={demoMaterial.id} demo={demoMaterial} acciones={armadas} onCerrar={() => setMaterialDe(null)} />}
    </div>
  )
}
