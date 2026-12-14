import { createElement, useCallback, useEffect, useState } from 'react'

/**
 * Modelo 3D del plato con <model-viewer> (se carga solo cuando hace falta: trae three.js).
 * Se gira con el dedo y, en el celular, "Ver en tu mesa" lo pone sobre la mesa con realidad aumentada
 * (Android: Scene Viewer / WebXR; iPhone: Quick Look, con el .usdz si el proveedor lo dio o generado al vuelo).
 *
 * Tamaño real: con `medida` (cm, el lado más largo del producto de una tienda) se lleva a esa medida. Si no, los modelos
 * hechos con IA (Meshy, Tripo) vienen de ~2 m de ancho: si mide más de 60 cm se lleva a ~20 cm (una tabla o un plato) con `scale`. model-viewer 4.4 falla si `scale` cambia con el modelo ya cargado, así que se
 * mide una vez y el visor se vuelve a armar con la escala puesta desde el principio (queda recordada por URL).
 * Con la escala cambiada no se usa el .usdz del proveedor (Quick Look no respeta `scale`): el del iPhone se
 * genera al vuelo desde el modelo ya achicado.
 */
const MAXIMO = 0.6
const PLATO = 0.2
const ESCALAS = new Map<string, number>()

type ModelViewer = HTMLElement & { getDimensions?: () => { x: number; y: number; z: number }; canActivateAR?: boolean }

/** Celular o tablet (donde tendría sentido la realidad aumentada) */
const tactil = () => typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches

export function Visor3D({
  src,
  ios,
  poster,
  alt,
  textoAR,
  medida,
  textoSinAR = 'Para verlo en tu mesa, abrí la carta en Safari o Chrome',
}: {
  src: string
  ios?: string | null
  poster?: string | null
  alt: string
  textoAR: string
  /** El lado más largo del objeto real, en cm */
  medida?: number | null
  textoSinAR?: string
}) {
  const [listo, setListo] = useState(false)
  const clave = `${src}|${medida ?? ''}`
  const [escala, setEscala] = useState<number | null>(() => ESCALAS.get(clave) ?? null)
  useEffect(() => setEscala(ESCALAS.get(clave) ?? null), [clave])
  useEffect(() => {
    let vivo = true
    import('@google/model-viewer').then(({ ModelViewerElement }) => {
      // Si la compu tarda en dibujar (gira todo el tiempo), model-viewer baja la resolución hasta la mitad
      // y el modelo se ve pixelado: siempre a resolución completa
      ModelViewerElement.minimumRenderScale = 1
      if (vivo) setListo(true)
    })
    return () => {
      vivo = false
    }
  }, [])

  // En un celular que no deja usar la realidad aumentada (navegador de Instagram o WhatsApp), se avisa
  const [sinAR, setSinAR] = useState(false)

  // Al cargar: ¿se puede ver en la mesa? Y, en la primera carga sin escala, mide el modelo (en metros) y decide
  const medir = useCallback(
    (el: ModelViewer | null) => {
      if (!el) return
      el.addEventListener('load', () => setSinAR(tactil() && el.canActivateAR === false), { once: true })
      if (escala != null) return
      el.addEventListener(
        'load',
        () => {
          const d = el.getDimensions?.()
          if (!d) return
          const lado = Math.max(d.x, d.y, d.z)
          if (!lado) return
          const e = medida ? medida / 100 / lado : lado > MAXIMO ? PLATO / lado : 1
          // Menos de 1% de diferencia: se deja tal cual
          const final = Math.abs(e - 1) < 0.01 ? 1 : e
          ESCALAS.set(clave, final)
          setEscala(final)
        },
        { once: true },
      )
    },
    [escala, clave, medida],
  )

  if (!listo) return <div className="carta3d-visor carta3d-cargando">Cargando 3D…</div>
  const achicado = escala != null && escala !== 1
  const visor = createElement(
    'model-viewer',
    {
      // Cambia de elemento cuando cambia la escala, así `scale` está puesto antes de cargar el modelo
      key: achicado ? `e-${escala}` : 'tal-cual',
      ref: medir,
      class: 'carta3d-visor',
      src,
      'ios-src': achicado ? undefined : ios || undefined,
      ...(achicado ? { scale: `${escala} ${escala} ${escala}` } : {}),
      poster: poster || undefined,
      alt,
      'camera-controls': '',
      'auto-rotate': '',
      'auto-rotate-delay': '0',
      'rotation-per-second': '24deg',
      'interaction-prompt': 'none',
      // Booleano de verdad: React 19 asigna la propiedad y `ar = ''` la deja apagada
      ar: true,
      'ar-modes': 'webxr scene-viewer quick-look',
      'ar-scale': 'fixed',
      'shadow-intensity': '1',
      'shadow-softness': '0.8',
      exposure: '1.05',
      'environment-image': 'neutral',
      'touch-action': 'pan-y',
    },
    createElement('button', { slot: 'ar-button', className: 'carta3d-ar' }, textoAR),
  )
  if (!sinAR) return visor
  return (
    <>
      {visor}
      <p className="carta3d-sin-ar">{textoSinAR}</p>
    </>
  )
}
