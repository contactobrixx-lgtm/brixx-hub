import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Box, Image as ImagenIcono, MessageCircle, Play, X } from 'lucide-react'
import type { CartaPublica, PlatoPublico } from '../../types/db'
import { palabras, precioCarta, urlCartas } from './useCartas'
import { Visor3D } from './Visor3D'
import './carta.css'

type Vista = 'foto' | 'video' | '3d'

/**
 * La carta 3D tal como la ve el cliente del bar o de la tienda (link /c/:token, QR de la mesa o del producto).
 * Diseño propio (oscuro, con la paleta de la carta), no el del hub: es lo que se le muestra al bar o a la tienda.
 * Con `inicial` (el ?p= del link de un producto) abre ese producto directo.
 */
export function CartaVista({ c, ejemplo, inicial }: { c: CartaPublica; ejemplo?: boolean; inicial?: string | null }) {
  const [abierto, setAbierto] = useState<PlatoPublico | null>(() => c.platos.find((p) => p.id === inicial) ?? null)
  const w = palabras(c.tipo)
  const categorias = useMemo(() => [...new Set(c.platos.map((p) => p.categoria))], [c.platos])
  const [activa, setActiva] = useState<string | null>(null)
  const [fondo, superficie, acento, texto] = c.paleta
  const estilo = {
    '--c-fondo': fondo || '#141110',
    '--c-superficie': superficie || '#1f1a17',
    '--c-acento': acento || '#e8a33d',
    '--c-texto': texto || '#f4ede4',
  } as CSSProperties

  const irA = (cat: string) => {
    setActiva(cat)
    document.getElementById(`cat-${cat}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="carta3d" style={estilo}>
      <header className="carta3d-cabecera">
        <p className="carta3d-etiqueta">{w.Carta}</p>
        <h1 className="carta3d-titulo">{c.titulo}</h1>
        {c.subtitulo && <p className="carta3d-sub">{c.subtitulo}</p>}
        {c.platos.some((p) => p.modelo) && (
          <p className="carta3d-pista">
            <Box className="size-4" /> Tocá un {w.uno} para verlo en 3D y {w.donde}
          </p>
        )}
      </header>

      {categorias.length > 1 && (
        <nav className="carta3d-categorias" aria-label="Categorías">
          {categorias.map((cat) => (
            <button key={cat} className={activa === cat ? 'activa' : ''} onClick={() => irA(cat)}>
              {cat}
            </button>
          ))}
        </nav>
      )}

      <main className="carta3d-cuerpo">
        {categorias.map((cat) => (
          <section key={cat} id={`cat-${cat}`} className="carta3d-seccion">
            <h2>{cat}</h2>
            <div className="carta3d-grilla">
              {c.platos
                .filter((p) => p.categoria === cat)
                .map((p) => (
                  <Tarjeta key={p.id} p={p} moneda={c.moneda} onAbrir={() => setAbierto(p)} />
                ))}
            </div>
          </section>
        ))}
      </main>

      <footer className="carta3d-pie">
        {ejemplo ? `${w.Carta} de ejemplo · imágenes generadas con IA` : 'Imágenes generadas con IA'} · hecha por brixx
      </footer>

      {abierto && <Detalle p={abierto} c={c} onCerrar={() => setAbierto(null)} />}
    </div>
  )
}

function Tarjeta({ p, moneda, onAbrir }: { p: PlatoPublico; moneda: CartaPublica['moneda']; onAbrir: () => void }) {
  return (
    <button className="carta3d-tarjeta" onClick={onAbrir}>
      <div className="carta3d-miniatura">
        {p.video ? (
          <VideoEnVista src={urlCartas(p.video)} poster={p.foto ? urlCartas(p.foto) : undefined} />
        ) : p.foto ? (
          <img src={urlCartas(p.foto)} alt="" loading="lazy" />
        ) : (
          <span className="carta3d-inicial">{p.nombre.slice(0, 1)}</span>
        )}
        <span className="carta3d-insignias">
          {p.modelo && <span>3D</span>}
          {p.video && !p.modelo && <span>Video</span>}
        </span>
      </div>
      <div className="carta3d-datos">
        <div className="carta3d-fila">
          <h3>{p.nombre}</h3>
          <span className="carta3d-precio">{precioCarta(p.precio, moneda)}</span>
        </div>
        {p.descripcion && <p>{p.descripcion}</p>}
      </div>
    </button>
  )
}

/** Video en loop que solo corre mientras se ve (ahorra batería y datos en el celular) */
export function VideoEnVista({ src, poster }: { src: string; poster?: string }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const v = ref.current
    if (!v) return
    const io = new IntersectionObserver(([e]) => (e.isIntersecting ? v.play().catch(() => {}) : v.pause()), { threshold: 0.4 })
    io.observe(v)
    return () => io.disconnect()
  }, [])
  return <video ref={ref} src={src} poster={poster} muted loop playsInline preload="metadata" />
}

function Detalle({ p, c, onCerrar }: { p: PlatoPublico; c: CartaPublica; onCerrar: () => void }) {
  const vistas: Vista[] = [p.modelo ? '3d' : null, p.video ? 'video' : null, p.foto ? 'foto' : null].filter((x): x is Vista => !!x)
  const [vista, setVista] = useState<Vista | null>(vistas[0] ?? null)
  const w = palabras(c.tipo)

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onCerrar()
    document.addEventListener('keydown', esc)
    const antes = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', esc)
      document.body.style.overflow = antes
    }
  }, [onCerrar])

  const pedir = c.whatsapp
    ? `https://wa.me/${c.whatsapp}?text=${encodeURIComponent(`Hola! ${w.quiero}: ${p.nombre}`)}`
    : `https://wa.me/?text=${encodeURIComponent(`Hola! Vi ${c.tipo === 'tienda' ? 'la tienda' : 'la carta'} de ${c.titulo}. ${w.quiero}: ${p.nombre}`)}`

  return (
    <div className="carta3d-velo" onClick={onCerrar}>
      <div className="carta3d-detalle" role="dialog" aria-modal="true" aria-label={p.nombre} onClick={(e) => e.stopPropagation()}>
        <button className="carta3d-cerrar" onClick={onCerrar} aria-label="Cerrar">
          <X className="size-5" />
        </button>
        <div className="carta3d-escenario">
          {vista === '3d' && p.modelo ? (
            <Visor3D
              src={urlCartas(p.modelo)}
              ios={p.modelo_ios ? urlCartas(p.modelo_ios) : null}
              poster={p.foto ? urlCartas(p.foto) : null}
              alt={p.nombre}
              textoAR={w.verAR}
              medida={c.tipo === 'tienda' ? p.medida : null}
              oscuro={esOscuro(c.paleta[0] || '#141110')}
              textoSinAR={`Para verlo ${w.donde}, abrí ${c.tipo === 'tienda' ? 'la tienda' : 'la carta'} en Safari o Chrome`}
            />
          ) : vista === 'video' && p.video ? (
            <video src={urlCartas(p.video)} poster={p.foto ? urlCartas(p.foto) : undefined} autoPlay muted loop playsInline />
          ) : p.foto ? (
            <img src={urlCartas(p.foto)} alt={p.nombre} />
          ) : (
            <span className="carta3d-inicial grande">{p.nombre.slice(0, 1)}</span>
          )}
        </div>
        {vistas.length > 1 && (
          <div className="carta3d-vistas" role="tablist">
            {vistas.map((v) => (
              <button key={v} role="tab" aria-selected={vista === v} className={vista === v ? 'activa' : ''} onClick={() => setVista(v)}>
                {v === '3d' ? <Box className="size-4" /> : v === 'video' ? <Play className="size-4" /> : <ImagenIcono className="size-4" />}
                {v === '3d' ? '3D' : v === 'video' ? 'Video' : 'Foto'}
              </button>
            ))}
          </div>
        )}
        <div className="carta3d-info">
          <p className="carta3d-etiqueta">{p.categoria}</p>
          <div className="carta3d-fila">
            <h2>{p.nombre}</h2>
            <span className="carta3d-precio grande">{precioCarta(p.precio, c.moneda)}</span>
          </div>
          {p.descripcion && <p className="carta3d-desc">{p.descripcion}</p>}
          {c.tipo === 'tienda' && p.medida && p.modelo && <p className="carta3d-medida">En 3D a tamaño real: {p.medida.toLocaleString('es-AR')} cm de largo</p>}
          <a className="carta3d-pedir" href={pedir} target="_blank" rel="noreferrer">
            <MessageCircle className="size-5" /> {w.pedir}
          </a>
        </div>
      </div>
    </div>
  )
}

/** El fondo de la carta es oscuro (luminancia baja): la escena 3D ofrece fondos claros como alternativa */
function esOscuro(hex: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return true
  const n = parseInt(m[1], 16)
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 140
}
