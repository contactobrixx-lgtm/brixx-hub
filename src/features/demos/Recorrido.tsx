import { useEffect, useRef, useState } from 'react'
import type { MaterialDemo } from '../../types/db'
import { urlDemos } from './useDemos'
import { Medio } from './piezas'

/**
 * "Del dibujo a la obra" (sección con `recorrido`): un bloque que avanza con el scroll.
 * En cada paso primero se dibujan las líneas de la imagen (bordes sacados en el navegador, en el color de acento,
 * como un plano que brilla), después la foto real se materializa por debajo y las líneas se apagan.
 * El texto de la izquierda cambia con cada paso; al final aparecen los materiales en pastillas.
 */
export interface PasoRecorrido {
  titulo: string
  texto: string
  m: MaterialDemo
  video: string | null
}

const recortar = (x: number) => Math.min(1, Math.max(0, x))

/** Las líneas de una foto: Sobel sobre la imagen achicada, en el color dado y con el borde como transparencia */
function useLineas(src: string, color: string) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let vivo = true
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      try {
        const lado = 900
        const k = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight))
        const w = Math.max(2, Math.round(img.naturalWidth * k))
        const h = Math.max(2, Math.round(img.naturalHeight * k))
        const cv = document.createElement('canvas')
        cv.width = w
        cv.height = h
        const cx = cv.getContext('2d', { willReadFrequently: true })!
        cx.drawImage(img, 0, 0, w, h)
        const px = cx.getImageData(0, 0, w, h)
        const g = new Float32Array(w * h)
        for (let i = 0; i < w * h; i++) g[i] = px.data[i * 4] * 0.299 + px.data[i * 4 + 1] * 0.587 + px.data[i * 4 + 2] * 0.114
        const mag = new Float32Array(w * h)
        let max = 1
        for (let y = 1; y < h - 1; y++)
          for (let x = 1; x < w - 1; x++) {
            const i = y * w + x
            const gx = -g[i - w - 1] - 2 * g[i - 1] - g[i + w - 1] + g[i - w + 1] + 2 * g[i + 1] + g[i + w + 1]
            const gy = -g[i - w - 1] - 2 * g[i - w] - g[i - w + 1] + g[i + w - 1] + 2 * g[i + w] + g[i + w + 1]
            const v = Math.hypot(gx, gy)
            mag[i] = v
            if (v > max) max = v
          }
        // El acento aclarado, para que las líneas brillen sobre el fondo oscuro del marco
        const [r, gg, b] = [1, 3, 5].map((o) => Math.round((parseInt(color.slice(o, o + 2), 16) || 200) * 0.6 + 255 * 0.4))
        const out = cx.createImageData(w, h)
        for (let i = 0; i < w * h; i++) {
          // Umbral suave: solo los bordes claros, así se ve un dibujo y no ruido
          const a = recortar((mag[i] / max - 0.15) * 3.4)
          out.data[i * 4] = r
          out.data[i * 4 + 1] = gg
          out.data[i * 4 + 2] = b
          out.data[i * 4 + 3] = Math.round(a * 255)
        }
        cx.putImageData(out, 0, 0)
        if (vivo) setUrl(cv.toDataURL('image/png'))
      } catch {
        // Imagen de otro origen sin permiso: sin líneas, queda solo la foto
      }
    }
    img.src = src
    return () => {
      vivo = false
    }
  }, [src, color])
  return url
}

function Capa({ paso, avance, color }: { paso: PasoRecorrido; avance: number; color: string }) {
  const lineas = useLineas(urlDemos(paso.m.path), color)
  // avance: <0 todavía no llega, 0→1 su tramo, >1 ya pasó
  const dibujo = recortar(avance / 0.42) // las líneas se dibujan de arriba abajo
  const foto = recortar((avance - 0.3) / 0.35) // la foto se materializa
  const apaga = recortar((avance - 0.55) / 0.25) // las líneas se apagan
  const visible = avance > -0.02 && avance < 1.6
  const sale = recortar((avance - 1.05) / 0.35) // el paso se va cuando entra el siguiente
  return (
    <div className="demo-rec-capa" style={{ opacity: visible ? 1 - sale : 0, visibility: visible ? 'visible' : 'hidden' }}>
      <div className="demo-rec-foto" style={{ opacity: foto, transform: `scale(${1.06 - foto * 0.06})`, filter: `blur(${(1 - foto) * 8}px)` }}>
        <Medio m={paso.m} video={avance > 0 && avance < 1.4 ? paso.video : null} />
      </div>
      {lineas && (
        <img
          className="demo-rec-lineas"
          src={lineas}
          alt=""
          style={{ clipPath: `inset(0 0 ${(1 - dibujo) * 100}% 0)`, opacity: 1 - apaga * 0.92 }}
        />
      )}
      {dibujo > 0 && dibujo < 1 && <i className="demo-rec-barrido" style={{ top: `${dibujo * 100}%` }} />}
    </div>
  )
}

export function Recorrido({
  n,
  titulo,
  texto,
  pasos,
  etiquetas,
  color,
}: {
  n: string
  titulo: string
  texto: string
  pasos: PasoRecorrido[]
  etiquetas: string[]
  color: string
}) {
  const caja = useRef<HTMLElement>(null)
  const [p, setP] = useState(0)
  const quieto = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

  useEffect(() => {
    if (quieto) return
    let raf = 0
    const medir = () => {
      raf = 0
      const el = caja.current
      if (!el) return
      const r = el.getBoundingClientRect()
      const recorrido = r.height - window.innerHeight
      // 0 al llegar arriba, pasos.length al terminar (un poco antes, así el último queda quieto un rato)
      setP(0.14 + recortar(-r.top / Math.max(1, recorrido)) * (pasos.length + 0.2))
    }
    const pedir = () => {
      if (!raf) raf = requestAnimationFrame(medir)
    }
    medir()
    window.addEventListener('scroll', pedir, { passive: true })
    window.addEventListener('resize', pedir)
    return () => {
      window.removeEventListener('scroll', pedir)
      window.removeEventListener('resize', pedir)
      if (raf) cancelAnimationFrame(raf)
    }
  }, [pasos.length, quieto])

  const actual = Math.min(pasos.length - 1, Math.floor(p))
  const fin = recortar((p - (pasos.length - 1) - 0.6) / 0.4)

  if (quieto)
    return (
      <section className="demo-bloque demo-rec-quieto">
        <div className="demo-ancho">
          <span className="demo-indice">{n}</span>
          <h2 className="demo-titulo">{titulo}</h2>
          <div className="demo-rec-quieto-grilla">
            {pasos.map((x) => (
              <figure key={x.m.path}>
                <Medio m={x.m} video={null} />
                <figcaption>
                  <b>{x.titulo}</b>
                  <span>{x.texto}</span>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>
    )

  return (
    <section ref={caja} className="demo-rec" style={{ height: `${(pasos.length + 0.8) * 100}svh` }}>
      <div className="demo-rec-escenario">
        <div className="demo-ancho demo-rec-fila">
          <div className="demo-rec-texto">
            <span className="demo-indice">{n}</span>
            <h2 className="demo-rec-titulo">{titulo}</h2>
            <p className="demo-rec-bajada">{texto}</p>
            <ol className="demo-rec-pasos">
              {pasos.map((x, i) => (
                <li key={x.m.path} className={i === actual ? 'activo' : i < actual ? 'hecho' : undefined}>
                  <span>{String(i + 1).padStart(2, '0')}</span>
                  <div>
                    <b>{x.titulo}</b>
                    <p>{x.texto}</p>
                  </div>
                  <i style={{ transform: `scaleX(${recortar(p - i)})` }} />
                </li>
              ))}
            </ol>
          </div>
          <div className="demo-rec-marco">
            {pasos.map((x, i) => (
              <Capa key={x.m.path} paso={x} avance={p - i} color={color} />
            ))}
            <div className="demo-rec-contador">
              <b>{String(actual + 1).padStart(2, '0')}</b> / {String(pasos.length).padStart(2, '0')}
              <span>{pasos[actual].titulo}</span>
            </div>
            {etiquetas.length > 0 && (
              <div className="demo-rec-materiales">
                {etiquetas.map((e, k) => (
                  <span
                    key={e}
                    style={{ opacity: recortar(fin * etiquetas.length - k), transform: `translateY(${(1 - recortar(fin * etiquetas.length - k)) * 14}px)` }}
                  >
                    {e}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
