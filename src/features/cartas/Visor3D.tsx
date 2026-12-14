import { createElement, useEffect, useRef, useState } from 'react'
import type { Ambiente, Estudio, Vista } from './estudio'

/**
 * Modelo 3D del plato o producto en una **escena de estudio** propia (three.js, `estudio.ts`, se carga solo cuando hace
 * falta): luz de estudio, sombra suave en el piso, cámara que entra con un vuelo y gira sola, vistas General / Frente /
 * Detalle y tres fondos (el de la carta o tienda + dos más).
 *
 * "Ver en tu mesa / casa" (solo en celular o tablet) lo sigue dando <model-viewer>, montado invisible cuando la escena
 * ya cargó: Android usa WebXR o Scene Viewer; iPhone, Quick Look con el .usdz del proveedor o, si hubo que cambiar la
 * escala, uno generado al vuelo desde el modelo achicado (Quick Look no respeta `scale`). model-viewer 4.4 falla si
 * `scale` cambia con el modelo ya cargado: se monta con la escala que midió la escena.
 *
 * Tamaño real: con `medida` (cm, el lado más largo del producto de una tienda) se lleva a esa medida. Si no, los modelos
 * hechos con IA (Meshy, Tripo) vienen de ~2 m: si miden más de 60 cm se llevan a ~20 cm (`escalaReal`).
 */

type ModelViewer = HTMLElement & { canActivateAR?: boolean; activateAR?: () => Promise<void> }

/** Celular o tablet (donde tendría sentido la realidad aumentada) */
const tactil = () => typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches

type Fondo = Ambiente & { nombre: string; muestra: string }
const FONDOS_CLARO: Fondo[] = [
  { nombre: 'Tienda', fondo: null, oscuro: false, muestra: 'var(--t-gris, #f1f1f1)' },
  { nombre: 'Arena', fondo: '#d9c3a5', oscuro: false, muestra: '#d9c3a5' },
  { nombre: 'Noche', fondo: '#18181a', oscuro: true, muestra: '#18181a' },
]
const FONDOS_OSCURO: Fondo[] = [
  { nombre: 'Carta', fondo: null, oscuro: true, muestra: 'var(--c-fondo, #141110)' },
  { nombre: 'Estudio', fondo: '#efebe4', oscuro: false, muestra: '#efebe4' },
  { nombre: 'Arena', fondo: '#d9c3a5', oscuro: false, muestra: '#d9c3a5' },
]
const VISTAS: [Vista, string][] = [
  ['general', 'General'],
  ['frente', 'Frente'],
  ['detalle', 'Detalle'],
]

export function Visor3D({
  src,
  ios,
  poster,
  alt,
  textoAR,
  medida,
  oscuro = false,
  textoSinAR = 'Para verlo en tu mesa, abrí la carta en Safari o Chrome',
}: {
  src: string
  ios?: string | null
  poster?: string | null
  alt: string
  textoAR: string
  /** El lado más largo del objeto real, en cm */
  medida?: number | null
  /** La página es oscura (cartas de bares): cambia los fondos que se ofrecen y la luz */
  oscuro?: boolean
  textoSinAR?: string
}) {
  const fondos = oscuro ? FONDOS_OSCURO : FONDOS_CLARO
  const caja = useRef<HTMLDivElement>(null)
  const estudio = useRef<Estudio | null>(null)
  const [progreso, setProgreso] = useState(0)
  const [escala, setEscala] = useState<number | null>(null)
  const [error, setError] = useState(false)
  const [vista, setVista] = useState<Vista>('general')
  const [fondo, setFondo] = useState(0)
  const [tocado, setTocado] = useState(false)

  useEffect(() => {
    const el = caja.current
    if (!el) return
    let vivo = true
    setEscala(null)
    setProgreso(0)
    setError(false)
    setVista('general')
    setFondo(0)
    setTocado(false)
    import('./estudio').then(({ crearEstudio }) => {
      if (!vivo) return
      estudio.current = crearEstudio(el, {
        src,
        medida,
        ambiente: fondos[0],
        onProgreso: (p) => vivo && setProgreso(p),
        onListo: (e) => vivo && setEscala(e),
        onError: () => vivo && setError(true),
        onInteraccion: () => vivo && setTocado(true),
      })
    })
    return () => {
      vivo = false
      estudio.current?.destruir()
      estudio.current = null
    }
    // `fondos` sale de `oscuro`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src, medida, oscuro])

  // Realidad aumentada: model-viewer invisible, solo en celular y con la escala ya medida
  const [mvListo, setMvListo] = useState(false)
  useEffect(() => {
    if (escala == null || !tactil()) return
    let vivo = true
    import('@google/model-viewer').then(() => vivo && setMvListo(true))
    return () => {
      vivo = false
    }
  }, [escala])
  const mv = useRef<ModelViewer | null>(null)
  const [ar, setAr] = useState<'esperando' | 'si' | 'no'>('esperando')
  useEffect(() => setAr('esperando'), [src, escala])
  const conectar = (el: ModelViewer | null) => {
    mv.current = el
    if (!el) return
    el.addEventListener('load', () => setAr(el.canActivateAR ? 'si' : 'no'), { once: true })
  }

  const achicado = escala != null && escala !== 1
  const visorAR =
    mvListo && escala != null
      ? createElement('model-viewer', {
          key: `${src}|${escala}`,
          ref: conectar,
          class: 'estudio3d-ar',
          src,
          'ios-src': achicado ? undefined : ios || undefined,
          ...(achicado ? { scale: `${escala} ${escala} ${escala}` } : {}),
          alt,
          loading: 'eager',
          // Booleano de verdad: React 19 asigna la propiedad y `ar = ''` la deja apagada
          ar: true,
          'ar-modes': 'webxr scene-viewer quick-look',
          'ar-scale': 'fixed',
          'environment-image': 'neutral',
          'shadow-intensity': '1',
          'interaction-prompt': 'none',
        })
      : null

  const cargando = escala == null && !error
  return (
    <div ref={caja} className={`estudio3d${oscuro ? ' oscuro' : ''}${fondos[fondo].oscuro ? ' fondo-oscuro' : ''}`}>
      {cargando && (
        <div className="estudio3d-carga" aria-label="Cargando 3D">
          {poster && <img src={poster} alt="" />}
          <div className="estudio3d-progreso">
            <i style={{ width: `${Math.round(progreso * 100)}%` }} />
          </div>
        </div>
      )}
      {error && <div className="estudio3d-carga estudio3d-error">No se pudo cargar el 3D</div>}
      {escala != null && (
        <>
          <div className="estudio3d-barra">
            <div className="estudio3d-grupo" role="radiogroup" aria-label="Fondo">
              {fondos.map((f, i) => (
                <button
                  key={f.nombre}
                  role="radio"
                  aria-checked={fondo === i}
                  title={f.nombre}
                  aria-label={f.nombre}
                  className={`estudio3d-fondo${fondo === i ? ' activo' : ''}`}
                  onClick={() => {
                    setFondo(i)
                    estudio.current?.ambiente(f)
                  }}
                >
                  <i style={{ background: f.muestra }} />
                </button>
              ))}
            </div>
            <div className="estudio3d-grupo" role="tablist" aria-label="Vista">
              {VISTAS.map(([v, nombre]) => (
                <button
                  key={v}
                  role="tab"
                  aria-selected={vista === v}
                  className={`estudio3d-vista${vista === v ? ' activa' : ''}`}
                  onClick={() => {
                    setVista(v)
                    estudio.current?.vista(v)
                  }}
                >
                  {nombre}
                </button>
              ))}
            </div>
          </div>
          {!tocado && <p className="estudio3d-ayuda">Arrastrá para girar · pellizcá para acercar</p>}
        </>
      )}
      {visorAR}
      {ar === 'si' && (
        <button className="carta3d-ar" onClick={() => mv.current?.activateAR?.()}>
          {textoAR}
        </button>
      )}
      {ar === 'no' && <p className="carta3d-sin-ar">{textoSinAR}</p>}
    </div>
  )
}
