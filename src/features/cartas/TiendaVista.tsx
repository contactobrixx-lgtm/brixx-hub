import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { ArrowRight, ArrowUpRight, X } from 'lucide-react'
import type { CartaPublica, PlatoPublico } from '../../types/db'
import { precioCarta, urlCartas } from './useCartas'
import { VideoEnVista } from './CartaVista'
import { Visor3D } from './Visor3D'
import './carta.css'
import './tienda.css'

type Vista = 'foto' | 'video' | '3d'

/**
 * La tienda 3D (e-commerce) tal como la ve el cliente (link /c/:token, QR al lado del producto).
 * Estilo de marca de lujo de deporte: editorial, blanco hueso y tinta, mucho aire, tipografía fina, etiquetas técnicas
 * en monoespaciada con números (01, 02…) y líneas finas. La marca es la de la tienda (nunca logos ni nombres de otras
 * marcas). Con `inicial` (?p=) abre ese producto.
 */
export function TiendaVista({ c, inicial }: { c: CartaPublica; inicial?: string | null }) {
  const [abierto, setAbierto] = useState<PlatoPublico | null>(() => c.platos.find((p) => p.id === inicial) ?? null)
  const categorias = useMemo(() => [...new Set(c.platos.map((p) => p.categoria))], [c.platos])
  const [filtro, setFiltro] = useState<string | null>(null)
  const visibles = filtro ? c.platos.filter((p) => p.categoria === filtro) : c.platos
  const portada = c.platos.find((p) => p.foto) ?? null
  const destacado = c.platos.find((p) => p.modelo && p.foto && p !== portada) ?? c.platos.find((p) => p.modelo && p.foto) ?? null
  const con3D = c.platos.some((p) => p.modelo)
  const acento = c.paleta[2] || '#c8ff3d'
  const estilo = { '--t-acento': acento, '--c-acento': '#141414', '--c-fondo': '#f5f4f0', '--c-texto': '#141414', '--c-tenue': '#6d6b66' } as CSSProperties
  const numero = (p: PlatoPublico) => String(Math.max(1, c.platos.findIndex((x) => x.id === p.id) + 1)).padStart(2, '0')

  const irAProductos = (cat?: string | null) => {
    if (cat !== undefined) setFiltro(cat)
    document.getElementById('productos')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="tienda3d" style={estilo}>
      <div className="tienda3d-aviso">
        <span>{con3D ? 'Cada producto en 3D, a tamaño real' : c.subtitulo || c.titulo}</span>
        <span className="tienda3d-aviso-extra">Compra directa por WhatsApp</span>
      </div>

      <header className="tienda3d-barra">
        <nav className="tienda3d-nav" aria-label="Categorías">
          {categorias.map((cat) => (
            <button key={cat} onClick={() => irAProductos(cat)}>
              {cat}
            </button>
          ))}
        </nav>
        <span className="tienda3d-marca">{c.titulo}</span>
        <button className="tienda3d-barra-ir" onClick={() => irAProductos(null)}>
          Colección <span className="tienda3d-mono">({c.platos.length})</span>
        </button>
      </header>

      <section className="tienda3d-hero">
        {portada?.foto && <img className="tienda3d-hero-img" src={urlCartas(portada.foto)} alt="" />}
        <div className="tienda3d-hero-texto">
          <p className="tienda3d-etiqueta">
            <span className="tienda3d-punto" /> Colección 01
          </p>
          <h1>{c.subtitulo || c.titulo}</h1>
          <button className="tienda3d-link" onClick={() => irAProductos(null)}>
            Ver la colección <ArrowRight className="size-4" />
          </button>
        </div>
        {portada && (
          <button className="tienda3d-hero-producto" onClick={() => setAbierto(portada)}>
            <span className="tienda3d-mono">{numero(portada)}</span>
            <span className="tienda3d-hero-nombre">{portada.nombre}</span>
            <ArrowUpRight className="size-4" />
          </button>
        )}
      </section>

      <section className="tienda3d-manifiesto">
        <p className="tienda3d-etiqueta">{c.titulo}</p>
        <p className="tienda3d-manifiesto-texto">
          Pensado para moverse. Hecho para durar. Miralo de cerca, giralo y ponelo en tu espacio antes de comprarlo.
        </p>
      </section>

      <main id="productos" className="tienda3d-cuerpo">
        <div className="tienda3d-cabecera">
          <h2>{filtro ?? 'Toda la colección'}</h2>
          <div className="tienda3d-filtros" role="tablist">
            <button role="tab" aria-selected={!filtro} className={!filtro ? 'activo' : ''} onClick={() => setFiltro(null)}>
              Todo <sup>{c.platos.length}</sup>
            </button>
            {categorias.map((cat) => (
              <button key={cat} role="tab" aria-selected={filtro === cat} className={filtro === cat ? 'activo' : ''} onClick={() => setFiltro(cat)}>
                {cat} <sup>{c.platos.filter((p) => p.categoria === cat).length}</sup>
              </button>
            ))}
          </div>
        </div>
        <div className="tienda3d-grilla">
          {visibles.map((p) => (
            <button key={p.id} className="tienda3d-tarjeta" onClick={() => setAbierto(p)}>
              <div className="tienda3d-imagen">
                {p.foto ? (
                  <img src={urlCartas(p.foto)} alt="" loading="lazy" />
                ) : p.video ? (
                  <VideoEnVista src={urlCartas(p.video)} />
                ) : (
                  <span className="tienda3d-inicial">{p.nombre.slice(0, 1)}</span>
                )}
                {p.video && p.foto && (
                  <span className="tienda3d-imagen-video">
                    <VideoEnVista src={urlCartas(p.video)} poster={urlCartas(p.foto)} />
                  </span>
                )}
                <span className="tienda3d-num tienda3d-mono">{numero(p)}</span>
                {p.modelo && <span className="tienda3d-insignia tienda3d-mono">3D</span>}
              </div>
              <div className="tienda3d-datos">
                <h3>{p.nombre}</h3>
                <span className="tienda3d-precio">{precioCarta(p.precio, c.moneda)}</span>
                <span className="tienda3d-cat">{p.categoria}</span>
              </div>
            </button>
          ))}
        </div>
      </main>

      {destacado?.foto && (
        <section className="tienda3d-editorial">
          <div className="tienda3d-editorial-img">
            <img src={urlCartas(destacado.foto)} alt="" loading="lazy" />
          </div>
          <div className="tienda3d-editorial-texto">
            <p className="tienda3d-etiqueta">Probalo antes de comprarlo</p>
            <h2>Tu próximo equipo, en tu espacio.</h2>
            <ol className="tienda3d-pasos">
              <li>
                <span className="tienda3d-mono">01</span>
                <div>
                  <strong>Giralo en 3D</strong>
                  <p>Cada costura y cada detalle, desde todos los ángulos.</p>
                </div>
              </li>
              <li>
                <span className="tienda3d-mono">02</span>
                <div>
                  <strong>A tamaño real</strong>
                  <p>Lo ves con su medida exacta, no una foto agrandada.</p>
                </div>
              </li>
              <li>
                <span className="tienda3d-mono">03</span>
                <div>
                  <strong>Ver en tu casa</strong>
                  <p>Con la cámara del celular, sobre tu piso o tu mesa.</p>
                </div>
              </li>
            </ol>
            <button className="tienda3d-boton" onClick={() => setAbierto(destacado)}>
              Probar con {destacado.nombre} <ArrowRight className="size-4" />
            </button>
          </div>
        </section>
      )}

      <footer className="tienda3d-pie">
        <div className="tienda3d-pie-filas">
          <div>
            <p className="tienda3d-etiqueta">Colección</p>
            {categorias.map((cat) => (
              <button key={cat} onClick={() => irAProductos(cat)}>
                {cat}
              </button>
            ))}
          </div>
          <div>
            <p className="tienda3d-etiqueta">Compras</p>
            <span>Atención por WhatsApp</span>
            <span>Envíos a todo el país</span>
          </div>
          <div>
            <p className="tienda3d-etiqueta">Demo</p>
            <span>Imágenes y modelos generados con IA</span>
            <span>Hecha por brixx</span>
          </div>
        </div>
        <p className="tienda3d-pie-marca">{c.titulo}</p>
      </footer>

      {abierto && <Producto p={abierto} c={c} numero={numero(abierto)} onCerrar={() => setAbierto(null)} />}
    </div>
  )
}

function Producto({ p, c, numero, onCerrar }: { p: PlatoPublico; c: CartaPublica; numero: string; onCerrar: () => void }) {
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

  const ficha: [string, string][] = [
    ['Categoría', p.categoria],
    ...(p.medida ? [['Medida', `${p.medida.toLocaleString('es-AR')} cm`] as [string, string]] : []),
    ['Vistas', [p.modelo ? '3D' : null, p.foto ? 'Foto' : null, p.video ? 'Video' : null].filter(Boolean).join(' · ') || '—'],
    ['Compra', 'Directa por WhatsApp'],
  ]

  return (
    <div className="tienda3d-velo" onClick={onCerrar}>
      <div className="tienda3d-producto" role="dialog" aria-modal="true" aria-label={p.nombre} onClick={(e) => e.stopPropagation()}>
        <button className="tienda3d-cerrar" onClick={onCerrar} aria-label="Cerrar">
          <X className="size-5" />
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
                  {v === '3d' ? '3D' : v === 'video' ? 'Video' : 'Foto'}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="tienda3d-info">
          <p className="tienda3d-etiqueta">
            <span className="tienda3d-mono">{numero}</span> — {p.categoria}
          </p>
          <h2>{p.nombre}</h2>
          <p className="tienda3d-precio grande">{precioCarta(p.precio, c.moneda)}</p>
          {p.descripcion && <p className="tienda3d-desc">{p.descripcion}</p>}
          <a className="tienda3d-boton ancho" href={comprar} target="_blank" rel="noreferrer">
            Comprar por WhatsApp <ArrowRight className="size-4" />
          </a>
          {p.modelo && (
            <p className="tienda3d-ar-nota">
              <span className="tienda3d-punto" />
              {p.medida ? 'En 3D a tamaño real. ' : 'En 3D. '}Tocá «Ver en tu casa» para ponerlo en tu espacio con la cámara.
            </p>
          )}
          <dl className="tienda3d-ficha">
            {ficha.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </div>
  )
}
