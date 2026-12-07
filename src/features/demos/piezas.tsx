import type { MaterialDemo } from '../../types/db'
import { urlDemos } from './useDemos'

/** Piezas que comparten las secciones de la demo armada (DemoArmada e Inmuebles) */

export function Titulo({ n, titulo, texto }: { n?: string; titulo: string; texto?: string }) {
  return (
    <div className="demo-titulo">
      {n && <span className="demo-indice">{n}</span>}
      <h2>{titulo}</h2>
      {texto && <p>{texto}</p>}
    </div>
  )
}

/** Una pieza del material: el video (sin sonido, en bucle) si lo hay; si no, la foto */
export function Medio({ m, video, alt = '' }: { m: MaterialDemo; video: string | null; alt?: string }) {
  return video ? (
    <video src={urlDemos(video)} poster={urlDemos(m.path)} autoPlay muted loop playsInline preload="metadata" />
  ) : (
    <img src={urlDemos(m.path)} alt={alt} loading="lazy" />
  )
}

/** Formato de plata del país (es → "$ 3.500" en pesos, it → "60 €") */
const LOCALES: Record<string, string> = { es: 'es-AR', it: 'it-IT', en: 'en-US', pt: 'pt-BR', de: 'de-DE', fr: 'fr-FR' }
export function plata(n: number, moneda: string, idioma: string) {
  try {
    return new Intl.NumberFormat(LOCALES[idioma] ?? idioma, { style: 'currency', currency: moneda, maximumFractionDigits: n % 1 ? 2 : 0 }).format(n)
  } catch {
    return `${n} ${moneda}`
  }
}
