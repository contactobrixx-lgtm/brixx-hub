import { createElement, useEffect, useState } from 'react'

/**
 * Modelo 3D del plato con <model-viewer> (se carga solo cuando hace falta: trae three.js).
 * Se gira con el dedo y, en el celular, "Ver en tu mesa" lo pone sobre la mesa con realidad aumentada
 * (Android: Scene Viewer / WebXR; iPhone: Quick Look, con el .usdz si el proveedor lo dio o generado al vuelo).
 */
export function Visor3D({ src, ios, poster, alt, textoAR }: { src: string; ios?: string | null; poster?: string | null; alt: string; textoAR: string }) {
  const [listo, setListo] = useState(false)
  useEffect(() => {
    let vivo = true
    import('@google/model-viewer').then(() => vivo && setListo(true))
    return () => {
      vivo = false
    }
  }, [])
  if (!listo) return <div className="carta3d-visor carta3d-cargando">Cargando 3D…</div>
  return createElement(
    'model-viewer',
    {
      class: 'carta3d-visor',
      src,
      'ios-src': ios || undefined,
      poster: poster || undefined,
      alt,
      'camera-controls': '',
      'auto-rotate': '',
      'auto-rotate-delay': '0',
      'rotation-per-second': '24deg',
      'interaction-prompt': 'none',
      ar: '',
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
}
