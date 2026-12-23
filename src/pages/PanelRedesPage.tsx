import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Loader2, RefreshCw } from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import { armarHtmlPanel, usePanelPublico } from '../features/redes/panelRedes'
import { comoDemo, diaHora, estadoEnPanel, leerContenidoPublico, pedirIdea, responderPieza, sumarContenido, type ContenidoPublico } from '../features/redes/useContenido'
import { TOKEN_PANEL_BRIXX, usePanelBrixx } from '../features/redes/useRedes'
import { PantallaCarga } from '../components/ui/Spinner'
import { ConEnlaces } from '../components/ui/ConEnlaces'
import { errorLegible } from '../lib/format'

/**
 * /redes/:token — el panel de redes de una marca (herramienta "Estudio de contenido con IA"), sin iniciar sesión: el
 * link se le puede mandar al cliente. Es la plantilla de la skill panel-redes con su config. Si todavía no está
 * armado y entra un socio, el hub lo arma (lee el Instagram y Claude escribe potencial y hooks) y lo muestra al terminar.
 */
export function PanelRedesPage() {
  const { token } = useParams()
  const { session, miembro } = useAuth()
  const socio = !!session && !!miembro
  // El de brixx es fijo (sus posts-catálogo): no se arma desde Instagram
  const propio = token === TOKEN_PANEL_BRIXX
  const fijo = usePanelBrixx(propio)
  const publico = usePanelPublico(propio ? undefined : token, socio)
  const datos = propio ? (fijo.config ? { estado: 'listo' as const, config: fijo.config, actualizado: '' } : null) : publico.datos
  const cargando = propio ? !fijo.config && !fijo.error : publico.cargando
  const error = propio ? fijo.error : publico.error
  const rehacer = publico.rehacer
  const [doc, setDoc] = useState<string | null>(null)
  const [rehaciendo, setRehaciendo] = useState(false)
  const marco = useRef<HTMLIFrameElement>(null)
  // Lo que brixx le armó al cliente (0105): undefined mientras se lee, null si no hay
  const [contenido, setContenido] = useState<ContenidoPublico | null | undefined>(propio ? null : undefined)
  useEffect(() => {
    if (propio || !token) return
    let vivo = true
    leerContenidoPublico(token).then((c) => vivo && setContenido(c?.piezas.length ? c : null))
    return () => {
      vivo = false
    }
  }, [propio, token])

  // Lo que toca el cliente en su panel: aprobar, pedir un cambio o proponer una idea (en la demo, nada se guarda)
  useEffect(() => {
    const oir = async (e: MessageEvent) => {
      const ventana = marco.current?.contentWindow
      const m = e.data as { brixxCliente?: number; tipo?: string; pieza?: string; respuesta?: string; texto?: string }
      if (!ventana || e.source !== ventana || !m?.brixxCliente || !token) return
      const texto = String(m.texto ?? '')
      const decir = (d: Record<string, unknown>) => ventana.postMessage({ brixxCliente: 1, ...d }, '*')
      if (m.tipo === 'responder' && m.pieza) {
        const r = propio
          ? { estado: m.respuesta === 'aprobar' ? ('aprobada' as const) : ('cambios' as const), pedido: texto, fecha: undefined, error: undefined }
          : await responderPieza(token, m.pieza, String(m.respuesta), texto, contenido?.piezas.find((p) => p.id === m.pieza)?.version ?? null)
        decir({ tipo: 'respondida', pieza: m.pieza, ...r, ...(r.fecha ? diaHora(r.fecha) : {}), ...(r.estado ? { panel: estadoEnPanel(r.estado) } : {}) })
      } else if (m.tipo === 'idea') {
        const r = propio ? {} : await pedirIdea(token, texto)
        decir({ tipo: 'idea_enviada', ...r })
      }
    }
    window.addEventListener('message', oir)
    return () => window.removeEventListener('message', oir)
  }, [propio, token, contenido])

  useEffect(() => {
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex, nofollow'
    document.head.appendChild(meta)
    return () => meta.remove()
  }, [])

  // Con contenido para revisar, el panel se muestra aunque se esté rearmando o todavía no se haya leído su Instagram
  const armado = datos?.estado === 'listo' || contenido ? (datos?.config ?? null) : null
  useEffect(() => {
    if (contenido === undefined || (!armado && !contenido)) return
    const config = propio ? comoDemo(armado!) : contenido ? sumarContenido(armado, contenido) : armado!
    document.title = `${config.brand} · Panel de redes`
    let vivo = true
    const ideas = (contenido?.piezas ?? []).filter((p) => p.estado === 'idea').map((p) => p.titulo)
    armarHtmlPanel(config, propio || contenido ? { cliente: { demo: propio, ideas } } : {}).then((h) => vivo && setDoc(h))
    return () => {
      vivo = false
    }
  }, [armado, contenido, propio])

  if (cargando || contenido === undefined) return <PantallaCarga />
  if (!datos) return <Aviso titulo="Este panel no está disponible." texto="Puede que el link haya cambiado. Pedile uno nuevo a quien te lo mandó." />
  if (!doc) {
    const fallo = error ?? (datos.estado === 'error' ? 'No se pudo armar el panel.' : null)
    return fallo ? (
      <Aviso titulo="No se pudo armar el panel." texto={errorLegible(fallo)}>
        {socio && (
          <button type="button" onClick={rehacer} className="mt-4 rounded-xl bg-acento px-4 py-2.5 text-sm font-semibold text-white">
            Reintentar
          </button>
        )}
      </Aviso>
    ) : socio ? (
      <Aviso titulo="Armando el panel de redes…" texto="Leo el Instagram de la marca y armo el análisis. Tarda uno o dos minutos." cargando />
    ) : (
      <Aviso titulo="Este panel todavía no está listo." texto="Volvé a abrir el link en un rato." />
    )
  }

  return (
    <div className="fixed inset-0 bg-white">
      <iframe ref={marco} title="Panel de redes" srcDoc={doc} className="size-full border-0" />
      {socio && !propio && (
        <button
          type="button"
          title="Volver a leer el Instagram y rearmar el panel"
          disabled={rehaciendo}
          onClick={async () => {
            setRehaciendo(true)
            await rehacer()
            setDoc(null)
            setRehaciendo(false)
          }}
          className="fixed bottom-4 left-4 inline-flex size-10 items-center justify-center rounded-full bg-black/70 text-white shadow-lg hover:bg-black"
        >
          <RefreshCw className={`size-4 ${rehaciendo ? 'animate-spin' : ''}`} />
        </button>
      )}
    </div>
  )
}

function Aviso({ titulo, texto, cargando, children }: { titulo: string; texto: string; cargando?: boolean; children?: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh place-items-center bg-fondo p-6 text-center">
      <div className="max-w-md">
        {cargando && <Loader2 className="mx-auto mb-3 size-6 animate-spin text-acento-texto" />}
        <p className="text-lg font-semibold">{titulo}</p>
        <p className="mt-1 text-sm text-tenue">
          <ConEnlaces texto={texto} />
        </p>
        {children}
      </div>
    </div>
  )
}
