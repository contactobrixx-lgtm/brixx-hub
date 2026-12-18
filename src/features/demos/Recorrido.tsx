import { useEffect, useMemo, useRef, useState } from 'react'
import type { MaterialDemo } from '../../types/db'
import { urlDemos } from './useDemos'
import { Medio } from './piezas'

/**
 * "Del dibujo a la obra" (sección con `recorrido`): un bloque que avanza con el scroll, etapa por etapa.
 * Cada etapa entra con su `efecto` (inspirado en videos de referencia de los socios):
 * - `dibujo`: se dibujan las líneas de la imagen (bordes sacados en el navegador, en el acento, como un plano que
 *   brilla), la foto se materializa por debajo y las líneas se apagan.
 * - `grietas`: la etapa anterior se raja con grietas que brillan y se cae a pedazos, y por detrás aparece esta.
 * - `entrar`: la cámara entra por la puerta de la anterior (se agranda y se desenfoca) y esta se acomoda.
 * - `alejar`: la anterior se achica hasta la ventana de esta (la cámara sale por la ventana y se ve el lugar).
 * - `viaje`: un paisaje dibujado con la paleta que se recorre de lado; la sauna va por el camino y pasa por las
 *   paradas del mapa (`lugares`).
 * Con `scrub`, el video avanza con el scroll en lugar de reproducirse solo (girar la sauna, caminar por dentro).
 * `origen` es el punto de la imagen por donde se entra o se sale ("50% 45%": la puerta, la ventana).
 * El texto de la izquierda cambia con cada etapa; las `etiquetas` (materiales) aparecen en la etapa `materiales`
 * o, si ninguna lo pide, al final.
 */
export type EfectoRecorrido = 'dibujo' | 'grietas' | 'entrar' | 'alejar' | 'viaje'
export interface PasoRecorrido {
  titulo: string
  texto: string
  m: MaterialDemo
  video: string | null
  efecto?: EfectoRecorrido | null
  scrub?: boolean | null
  origen?: string | null
  materiales?: boolean | null
}
export interface ParadaRecorrido {
  nombre: string
  detalle: string
  fechas: string
  estado: string
}

const recortar = (x: number) => Math.min(1, Math.max(0, x))
const suave = (x: number) => x * x * (3 - 2 * x)

/** Las líneas de una foto: Sobel sobre la imagen achicada, en el color dado y con el borde como transparencia */
function useLineas(src: string, color: string) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!src) return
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

/** Pedazos para las grietas: Voronoi de puntos al azar (con semilla) en un marco de 100 × 125 */
type Pedazo = { pts: [number, number][]; cx: number; cy: number; giro: number; demora: number }
function pedazos(): Pedazo[] {
  let semilla = 7
  const azar = () => ((semilla = (semilla * 16807) % 2147483647) / 2147483647)
  const sitios: [number, number][] = []
  const cols = 5
  const filas = 6
  for (let f = 0; f < filas; f++)
    for (let k = 0; k < cols; k++) sitios.push([((k + 0.15 + azar() * 0.7) * 100) / cols, ((f + 0.15 + azar() * 0.7) * 125) / filas])
  // Más pedazos chicos al centro, donde empieza a romperse
  for (let k = 0; k < 9; k++) sitios.push([35 + azar() * 30, 45 + azar() * 40])
  const mx = 50
  const my = 66
  const lejos = Math.hypot(60, 70)
  return sitios.map(([sx, sy], i) => {
    let poli: [number, number][] = [
      [0, 0],
      [100, 0],
      [100, 125],
      [0, 125],
    ]
    sitios.forEach(([ox, oy], j) => {
      if (i === j) return
      // Medio plano de los puntos más cerca de este sitio que del otro
      const nx = ox - sx
      const ny = oy - sy
      const c = (ox * ox + oy * oy - sx * sx - sy * sy) / 2
      const dentro = (p: [number, number]) => p[0] * nx + p[1] * ny <= c
      const out: [number, number][] = []
      poli.forEach((a, k) => {
        const b = poli[(k + 1) % poli.length]
        const da = dentro(a)
        const db = dentro(b)
        if (da) out.push(a)
        if (da !== db) {
          const ta = a[0] * nx + a[1] * ny - c
          const tb = b[0] * nx + b[1] * ny - c
          const t = ta / (ta - tb)
          out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
        }
      })
      poli = out
    })
    const cx = poli.reduce((s, p) => s + p[0], 0) / Math.max(1, poli.length)
    const cy = poli.reduce((s, p) => s + p[1], 0) / Math.max(1, poli.length)
    return { pts: poli, cx, cy, giro: (azar() - 0.5) * 140, demora: Math.hypot(cx - mx, cy - my) / lejos }
  })
}

/** La etapa anterior rajándose y cayéndose a pedazos (x: 0 → 1) */
function Grietas({ src, x }: { src: string; x: number }) {
  const lista = useMemo(pedazos, [])
  const raja = recortar(x / 0.3)
  return (
    <div className="demo-rec-grietas">
      {lista.map((pz, i) => {
        const f = recortar((x - 0.22 - pz.demora * 0.42) / 0.42)
        const cae = f * f
        return (
          <div
            key={i}
            className="demo-rec-pedazo"
            style={{
              backgroundImage: `url("${src}")`,
              clipPath: `polygon(${pz.pts.map(([a, b]) => `${a}% ${b / 1.25}%`).join(',')})`,
              transform: `translate(${(pz.cx - 50) * f * 0.5}%, ${cae * 130}%) rotate(${pz.giro * f}deg) scale(${1 - f * 0.12})`,
              transformOrigin: `${pz.cx}% ${pz.cy / 1.25}%`,
              opacity: 1 - recortar((f - 0.75) / 0.25),
              filter: `brightness(${1 - f * 0.35})`,
            }}
          />
        )
      })}
      <svg className="demo-rec-grietas-lineas" viewBox="0 0 100 125" preserveAspectRatio="none" style={{ opacity: 1 - recortar((x - 0.3) / 0.2) }}>
        {lista.map((pz, i) => (
          <polygon key={i} points={pz.pts.map((p) => p.join(',')).join(' ')} pathLength={1} strokeDasharray="1" strokeDashoffset={1 - recortar(raja * 1.6 - pz.demora * 0.9)} />
        ))}
      </svg>
    </div>
  )
}

/** Video que avanza con el scroll (s: 0 → 1) */
function VideoScrub({ src, poster, s }: { src: string; poster: string; s: number }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const v = ref.current
    if (!v || !v.duration || Number.isNaN(v.duration)) return
    const t = s * (v.duration - 0.05)
    if (Math.abs(v.currentTime - t) > 0.03) v.currentTime = t
  }, [s])
  return <video ref={ref} src={src} poster={poster} muted playsInline preload="auto" onLoadedMetadata={(e) => (e.currentTarget.currentTime = s * (e.currentTarget.duration - 0.05))} />
}

/** El viaje: un paisaje con la paleta que se recorre de lado, la sauna por el camino y las paradas del mapa */
function Viaje({ v, paradas, etiquetas }: { v: number; paradas: ParadaRecorrido[]; etiquetas: Record<string, string> }) {
  const n = Math.max(1, paradas.length)
  const ancho = 400 * n
  const xs = paradas.map((_, i) => 200 + i * 400)
  const cam = v * (ancho - 400) // de la primera parada a la última
  const camino = (x: number) => 410 + Math.sin(x / 140) * 18 + Math.sin(x / 47) * 4
  let d = ''
  for (let x = 0; x <= ancho; x += 10) d += `${x ? 'L' : 'M'}${x} ${camino(x).toFixed(1)}`
  const sauna = cam + 200
  const pendiente = (camino(sauna + 4) - camino(sauna - 4)) / 8
  const cresta = (alto: number, amp: number, periodo: number, fase: number, largo: number) => {
    let p = `M0 500 L0 ${alto}`
    for (let x = 0; x <= largo; x += 20)
      p += ` L${x} ${(alto - Math.abs(Math.sin(x / periodo + fase)) * amp - Math.sin(x / (periodo * 0.37) + fase * 2) * amp * 0.18).toFixed(1)}`
    return `${p} L${largo} 500Z`
  }
  const actual = Math.min(n - 1, Math.round(v * (n - 1)))
  return (
    <div className="demo-rec-viaje">
      <svg viewBox="0 0 400 500" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="rec-cielo" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--d-primario)" />
            <stop offset="1" stopColor="color-mix(in srgb, var(--d-primario) 62%, var(--d-acento))" />
          </linearGradient>
        </defs>
        <rect width="400" height="500" fill="url(#rec-cielo)" />
        <circle cx={300 - cam * 0.03} cy="96" r="26" className="demo-rec-luna" />
        <path d={cresta(250, 120, 90, 0.4, ancho + 400)} className="demo-rec-monte-3" transform={`translate(${-cam * 0.25} 0)`} />
        <path d={cresta(320, 90, 70, 1.7, ancho + 400)} className="demo-rec-monte-2" transform={`translate(${-cam * 0.55} 0)`} />
        <g transform={`translate(${-cam} 0)`}>
          <path d={`${d} L${ancho} 500 L0 500Z`} className="demo-rec-monte-1" />
          <path d={d} className="demo-rec-camino" />
          <path d={d} className="demo-rec-ruta" pathLength={1} strokeDasharray="1" strokeDashoffset={1 - sauna / ancho} />
          {xs.map((x, i) => (
            <g key={i} transform={`translate(${x} ${camino(x)})`} className={i <= actual ? 'demo-rec-parada pasada' : 'demo-rec-parada'}>
              <line y1="-8" y2="-66" />
              <circle r="5" />
            </g>
          ))}
          <g transform={`translate(${sauna} ${camino(sauna) - 2}) rotate(${(Math.atan(pendiente) * 180) / Math.PI}) scale(1.5)`} className="demo-rec-cabina">
            <rect x="-17" y="-24" width="34" height="20" rx="2" />
            <rect x="-6" y="-19" width="12" height="9" rx="1" className="vidrio" />
            <rect x="8" y="-33" width="4" height="10" />
            <circle cx="-9" cy="-2" r="4" className="rueda" />
            <circle cx="9" cy="-2" r="4" className="rueda" />
          </g>
        </g>
      </svg>
      {paradas.map((pa, i) => {
        const x = ((xs[i] - cam) / 400) * 100
        const cerca = 1 - recortar(Math.abs(xs[i] - cam - 200) / 260)
        return (
          <div key={pa.nombre} className="demo-rec-cartel" style={{ left: `${x}%`, opacity: 0.25 + cerca * 0.75, transform: `translate(-50%, ${(1 - cerca) * 10}px)` }}>
            <span className={`demo-rec-estado ${pa.estado}`}>{etiquetas[pa.estado] ?? pa.estado}</span>
            <b>{pa.nombre}</b>
            <small>
              {pa.detalle} · {pa.fechas}
            </small>
          </div>
        )
      })}
    </div>
  )
}

function Capa({
  paso,
  avance,
  color,
  sigue,
  primera,
  z,
  paradas,
  etiquetas,
}: {
  paso: PasoRecorrido
  avance: number
  color: string
  sigue: PasoRecorrido | null
  primera: boolean
  z: number
  paradas: ParadaRecorrido[]
  etiquetas: Record<string, string>
}) {
  const efecto = paso.efecto ?? (primera ? 'dibujo' : 'entrar')
  const lineas = useLineas(efecto === 'dibujo' ? urlDemos(paso.m.path) : '', color)
  // avance: <0 todavía no llega, 0→1 su tramo, >1 ya pasó (la siguiente entra en los primeros 0,4 de su tramo)
  const entra = primera ? 1 : recortar(avance / 0.4)
  const sale = sigue ? recortar((avance - 1) / 0.4) : 0
  const efSig = sigue ? (sigue.efecto ?? 'entrar') : null
  const visible = avance > (primera ? -0.02 : -0.001) && sale < 1
  if (!visible) return <div className="demo-rec-capa" style={{ visibility: 'hidden', zIndex: z }} />

  // Lo que pasa adentro de la etapa una vez que entró
  const dentro = recortar((avance - (primera ? 0 : 0.3)) / (primera ? 0.9 : 0.65))
  const dibujo = recortar(avance / 0.42)
  const fotoDibujo = recortar((avance - 0.3) / 0.35)
  const apaga = recortar((avance - 0.55) / 0.25)

  // Cómo entra
  const e = suave(entra)
  let estilo: React.CSSProperties = {}
  let foto: React.CSSProperties = {}
  if (efecto === 'dibujo') foto = { opacity: fotoDibujo, transform: `scale(${1.06 - fotoDibujo * 0.06})`, filter: `blur(${(1 - fotoDibujo) * 8}px)` }
  else if (efecto === 'grietas') foto = { transform: `scale(${1.05 - e * 0.05})`, filter: `brightness(${0.55 + e * 0.45})` }
  else if (efecto === 'entrar') foto = { opacity: recortar(entra * 2.2), transform: `scale(${1.3 - e * 0.3})`, filter: `blur(${(1 - e) * 10}px)` }
  else if (efecto === 'alejar')
    foto = { transform: `scale(${1 + (1 - e) * 2.4})`, transformOrigin: paso.origen ?? '50% 50%', filter: `blur(${(1 - e) * 4}px)` }
  else if (efecto === 'viaje') estilo = { transform: `translateX(${(1 - e) * 100}%)` }

  // Cómo sale (según el efecto de la siguiente)
  const s = suave(sale)
  if (efSig === 'entrar')
    estilo = { ...estilo, transform: `scale(${1 + s * 2.2})`, transformOrigin: paso.origen ?? '50% 50%', filter: `blur(${s * 12}px)`, opacity: 1 - recortar((sale - 0.35) / 0.55) }
  else if (efSig === 'alejar')
    estilo = {
      ...estilo,
      transform: `scale(${1 - s * 0.88})`,
      transformOrigin: sigue?.origen ?? '50% 50%',
      borderRadius: `${s * 60}px`,
      opacity: 1 - recortar((sale - 0.75) / 0.25),
    }
  else if (efSig === 'viaje') estilo = { ...estilo, transform: `translateX(${-s * 35}%)`, filter: `brightness(${1 - s * 0.5})` }
  const rajando = efSig === 'grietas' && sale > 0

  const src = urlDemos(paso.m.path)
  return (
    <div className="demo-rec-capa" style={{ zIndex: z, ...estilo }}>
      {efecto === 'viaje' ? (
        <Viaje v={dentro} paradas={paradas} etiquetas={etiquetas} />
      ) : (
        <div className="demo-rec-foto" style={{ ...foto, visibility: rajando ? 'hidden' : 'visible' }}>
          {paso.scrub && paso.video ? (
            <VideoScrub src={urlDemos(paso.video)} poster={src} s={dentro} />
          ) : (
            <Medio m={paso.m} video={avance > 0 && avance < 1.4 ? paso.video : null} />
          )}
        </div>
      )}
      {efecto === 'grietas' && entra < 1 && <i className="demo-rec-brillo" style={{ opacity: (1 - e) * 0.9 }} />}
      {efecto === 'dibujo' && lineas && !rajando && (
        <img className="demo-rec-lineas" src={lineas} alt="" style={{ clipPath: `inset(0 0 ${(1 - dibujo) * 100}% 0)`, opacity: 1 - apaga * 0.92 }} />
      )}
      {efecto === 'dibujo' && dibujo > 0 && dibujo < 1 && <i className="demo-rec-barrido" style={{ top: `${dibujo * 100}%` }} />}
      {rajando && <Grietas src={src} x={sale} />}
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
  paradas = [],
  estados = {},
}: {
  n: string
  titulo: string
  texto: string
  pasos: PasoRecorrido[]
  etiquetas: string[]
  color: string
  /** Las paradas del mapa, para la etapa `viaje` */
  paradas?: ParadaRecorrido[]
  /** Cómo se dice cada estado de una parada (ahora / proximo / pronto) en el idioma de la demo */
  estados?: Record<string, string>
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
      // 0 al llegar arriba, pasos.length al terminar (un poco antes, así la última queda quieta un rato)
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

  // La etapa del texto cambia a mitad de la transición
  const actual = Math.max(0, Math.min(pasos.length - 1, Math.floor(p - 0.2)))
  const conMateriales = pasos.findIndex((x) => x.materiales)
  const fin =
    conMateriales >= 0
      ? recortar((p - conMateriales - 0.55) / 0.3) * (1 - recortar((p - conMateriales - 1) / 0.15))
      : recortar((p - (pasos.length - 1) - 0.6) / 0.4)

  if (quieto)
    return (
      <section className="demo-bloque demo-rec-quieto">
        <div className="demo-ancho">
          <span className="demo-indice">{n}</span>
          <h2 className="demo-titulo">{titulo}</h2>
          <div className="demo-rec-quieto-grilla">
            {pasos.map((x, i) => (
              <figure key={i}>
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
                <li key={i} className={i === actual ? 'activo' : i < actual ? 'hecho' : undefined}>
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
              <Capa
                key={i}
                paso={x}
                avance={p - i}
                color={color}
                sigue={pasos[i + 1] ?? null}
                primera={i === 0}
                // Arriba la que sale (se rompe, se agranda o se achica encima de la otra); el viaje entra por encima
                z={x.efecto === 'viaje' ? 50 : pasos.length - i}
                paradas={paradas}
                etiquetas={estados}
              />
            ))}
            <div className="demo-rec-contador">
              <b>{String(actual + 1).padStart(2, '0')}</b> / {String(pasos.length).padStart(2, '0')}
              <span>{pasos[actual].titulo}</span>
            </div>
            {etiquetas.length > 0 && fin > 0 && (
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
