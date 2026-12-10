import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { ArrowRight, Box, Image as ImagenIcono, MessageCircle, Play, X } from 'lucide-react'
import type { CartaPublica, PlatoPublico } from '../../types/db'
import { precioCarta, urlCartas } from './useCartas'
import { VideoEnVista } from './CartaVista'
import { Visor3D } from './Visor3D'
import './carta.css'
import './tienda.css'

type Vista = 'foto' | 'video' | '3d'

/**
 * La tienda 3D (e-commerce) tal como la ve el cliente (link /c/:token, QR al lado del producto).
 * Estilo de tienda deportiva: fondo blanco, títulos en mayúscula y negrita, botones negros, productos sobre gris claro.
 * La marca es la de la tienda (nunca logos ni nombres de otras marcas). Con `inicial` (?p=) abre ese producto.
 */
export function TiendaVista({ c, inicial }: { c: CartaPublica; inicial?: string | null }) {
  const [abierto, setAbierto] = useState<PlatoPublico | null>(() => c.platos.find((p) => p.id === inicial) ?? null)
  const categorias = useMemo(() => [...new Set(c.platos.map((p) => p.categoria))], [c.platos])
  const [filtro, setFiltro] = useState<string | null>(null)
  const visibles = filtro ? c.platos.filter((p) => p.categoria === filtro) : c.platos
  const portada = c.platos.find((p) => p.foto) ?? null
  const acento = c.paleta[2] || '#ff2d6f'
  const estilo = { '--t-acento': acento, '--c-acento': '#111111', '--c-fondo': '#ffffff', '--c-texto': '#111111', '--c-tenue': '#767677' } as CSSProperties
  const con3D = c.platos.some((p) => p.modelo)

  const irAProductos = () => document.getElementById('productos')?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  return (
    <div className="tienda3d" style={estilo}>
      <div className="tienda3d-aviso">{con3D ? 'Mirá cada producto en 3D y probalo en tu casa con realidad aumentada' : c.subtitulo || c.titulo}</div>

      <header className="tienda3d-barra">
        <span className="tienda3d-marca">{c.titulo}</span>
        <nav className="tienda3d-nav" aria-label="Categorías">
          {categorias.map((cat) => (
            <button
              key={cat}
              onClick={() => {
                setFiltro(cat)
                irAProductos()
              }}
            >
              {cat}
            </button>
          ))}
        </nav>
      </header>

      <section className="tienda3d-hero">
        <div className="tienda3d-hero-texto">
          <h1>{c.titulo}</h1>
          {c.subtitulo && <p>{c.subtitulo}</p>}
          <button className="tienda3d-boton" onClick={irAProductos}>
            Ver productos <ArrowRight className="size-5" />
          </button>
        </div>
        {portada?.foto && (
          <button className="tienda3d-hero-foto" onClick={() => setAbierto(portada)} aria-label={`Ver ${portada.nombre}`}>
            <img src={urlCartas(portada.foto)} alt="" />
            {portada.modelo && (
              <span className="tienda3d-chip">
                <Box className="size-4" /> Ver en 3D
              </span>
            )}
          </button>
        )}
      </section>

      <main id="productos" className="tienda3d-cuerpo">
        <div className="tienda3d-filtros">
          <button className={!filtro ? 'activo' : ''} onClick={() => setFiltro(null)}>
            Todo
          </button>
          {categorias.map((cat) => (
            <button key={cat} className={filtro === cat ? 'activo' : ''} onClick={() => setFiltro(cat)}>
              {cat}
            </button>
          ))}
        </div>
        <p className="tienda3d-cuenta">
          {visibles.length} {visibles.length === 1 ? 'producto' : 'productos'}
        </p>
        <div className="tienda3d-grilla">
          {visibles.map((p) => (
            <button key={p.id} className="tienda3d-tarjeta" onClick={() => setAbierto(p)}>
              <div className="tienda3d-imagen">
                {p.video ? (
                  <VideoEnVista src={urlCartas(p.video)} poster={p.foto ? urlCartas(p.foto) : undefined} />
                ) : p.foto ? (
                  <img src={urlCartas(p.foto)} alt="" loading="lazy" />
                ) : (
                  <span className="tienda3d-inicial">{p.nombre.slice(0, 1)}</span>
                )}
                {p.modelo && <span className="tienda3d-insignia">3D</span>}
              </div>
              <div className="tienda3d-datos">
                <span className="tienda3d-precio">{precioCarta(p.precio, c.moneda)}</span>
                <h3>{p.nombre}</h3>
                <span className="tienda3d-cat">{p.categoria}</span>
              </div>
            </button>
          ))}
        </div>
      </main>

      <footer className="tienda3d-pie">
        <span className="tienda3d-marca">{c.titulo}</span>
        <span>Tienda de demo · imágenes generadas con IA · hecha por brixx</span>
      </footer>

      {abierto && <Producto p={abierto} c={c} onCerrar={() => setAbierto(null)} />}
    </div>
  )
}

function Producto({ p, c, onCerrar }: { p: PlatoPublico; c: CartaPublica; onCerrar: () => void }) {
  const vistas: Vista[] = [p.modelo ? '3d' : null, p.foto ? 'foto' : null, p.video ? 'video' : null].filter((x): x is Vista => !!x)
  const [vista, setVista] = useState<Vista | null>(vistas[0] ?? null)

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

  const comprar = c.whatsapp
    ? `https://wa.me/${c.whatsapp}?text=${encodeURIComponent(`Hola! Quiero comprar: ${p.nombre}`)}`
    : `https://wa.me/?text=${encodeURIComponent(`Hola! Vi la tienda de ${c.titulo}. Quiero comprar: ${p.nombre}`)}`

  return (
    <div className="tienda3d-velo" onClick={onCerrar}>
      <div className="tienda3d-producto" role="dialog" aria-modal="true" aria-label={p.nombre} onClick={(e) => e.stopPropagation()}>
        <button className="tienda3d-cerrar" onClick={onCerrar} aria-label="Cerrar">
          <X className="size-6" />
        </button>
        <div className="tienda3d-galeria">
          <div className="carta3d-escenario tienda3d-escenario">
            {vista === '3d' && p.modelo ? (
              <Visor3D
                src={urlCartas(p.modelo)}
                ios={p.modelo_ios ? urlCartas(p.modelo_ios) : null}
                poster={p.foto ? urlCartas(p.foto) : null}
                alt={p.nombre}
                textoAR="Ver en tu casa"
                medida={p.medida}
                textoSinAR="Para verlo en tu casa, abrí la tienda en Safari o Chrome"
              />
            ) : vista === 'video' && p.video ? (
              <video src={urlCartas(p.video)} poster={p.foto ? urlCartas(p.foto) : undefined} autoPlay muted loop playsInline />
            ) : p.foto ? (
              <img src={urlCartas(p.foto)} alt={p.nombre} />
            ) : (
              <span className="tienda3d-inicial grande">{p.nombre.slice(0, 1)}</span>
            )}
          </div>
          {vistas.length > 1 && (
            <div className="tienda3d-vistas" role="tablist">
              {vistas.map((v) => (
                <button key={v} role="tab" aria-selected={vista === v} className={vista === v ? 'activo' : ''} onClick={() => setVista(v)}>
                  {v === '3d' ? <Box className="size-4" /> : v === 'video' ? <Play className="size-4" /> : <ImagenIcono className="size-4" />}
                  {v === '3d' ? '3D' : v === 'video' ? 'Video' : 'Foto'}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="tienda3d-info">
          <p className="tienda3d-cat">{p.categoria}</p>
          <h2>{p.nombre}</h2>
          <p className="tienda3d-precio grande">{precioCarta(p.precio, c.moneda)}</p>
          {p.descripcion && <p className="tienda3d-desc">{p.descripcion}</p>}
          {p.modelo && (
            <p className="tienda3d-ar-nota">
              <Box className="size-4" /> {p.medida ? `En 3D a tamaño real (${p.medida.toLocaleString('es-AR')} cm). ` : ''}Tocá «Ver en tu casa» en el 3D para ponerlo en tu casa.
            </p>
          )}
          <a className="tienda3d-boton ancho" href={comprar} target="_blank" rel="noreferrer">
            <MessageCircle className="size-5" /> Comprar por WhatsApp <ArrowRight className="ml-auto size-5" />
          </a>
        </div>
      </div>
    </div>
  )
}
