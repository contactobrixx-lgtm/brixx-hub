import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Menu, Ruler, ShoppingBag, X } from 'lucide-react'
import type { CartaPublica, PlatoPublico } from '../../types/db'
import { precioCarta, urlCartas } from './useCartas'
import { VideoEnVista } from './CartaVista'
import { Visor3D } from './Visor3D'
import './carta.css'
import './tienda.css'

type Vista = 'foto' | 'video' | '3d'

/**
 * La tienda 3D (e-commerce) tal como la ve el cliente (link /c/:token, QR al lado del producto).
 * Estilo de marca premium de running: barra flotante con la marca y un botón con el acento, portada a pantalla completa
 * con el titular en mayúscula y botones de contorno redondeados, carrusel de productos, bloques de foto a todo el ancho
 * por categoría, carrusel "Probalo antes de comprarlo" y un bloque de marca oscuro con números grandes.
 * La marca es la de la tienda (nunca logos ni nombres de otras marcas). Con `inicial` (?p=) abre ese producto.
 */
export function TiendaVista({ c, inicial }: { c: CartaPublica; inicial?: string | null }) {
  const [abierto, setAbierto] = useState<PlatoPublico | null>(() => c.platos.find((p) => p.id === inicial) ?? null)
  const [menu, setMenu] = useState(false)
  const categorias = useMemo(() => [...new Set(c.platos.map((p) => p.categoria))], [c.platos])
  const [filtro, setFiltro] = useState<string | null>(null)
  const visibles = filtro ? c.platos.filter((p) => p.categoria === filtro) : c.platos
  const portada = c.platos.find((p) => p.video) ?? c.platos.find((p) => p.foto) ?? null
  const en3D = c.platos.filter((p) => p.modelo)
  // Fotos de campaña (persona usando el producto en un paisaje): mandan sobre las fotos de producto
  const campana = (clave: string) => c.campana?.find((e) => e.clave === clave && (e.ancha || e.alta)) ?? null
  const banners = categorias
    .map((cat) => ({
      cat,
      foto: campana(cat),
      p: c.platos.find((p) => p.categoria === cat && p.foto && p !== portada) ?? c.platos.find((p) => p.categoria === cat && p.foto) ?? null,
    }))
    .filter((b) => b.foto || b.p)
    .slice(0, 2)
  const acento = c.paleta[2] || '#e4ff3a'
  const estilo = { '--t-acento': acento, '--c-acento': '#111111', '--c-fondo': '#ffffff', '--c-texto': '#111111', '--c-tenue': '#6b6b6b' } as CSSProperties
  const whatsapp = c.whatsapp ? `https://wa.me/${c.whatsapp}` : null

  const irA = (cat: string | null) => {
    setFiltro(cat)
    setMenu(false)
    document.getElementById('productos')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="tienda3d" style={estilo}>
      <div className="tienda3d-aviso">Compra directa por WhatsApp · Envíos a todo el país</div>
      <div className="tienda3d-subaviso">{en3D.length ? 'Miralo en 3D. Probalo en tu casa.' : c.subtitulo || c.titulo}</div>

      <header className="tienda3d-barra">
        <button className="tienda3d-barra-boton" onClick={() => setMenu(true)} aria-label="Menú">
          <Menu className="size-6" />
        </button>
        <span className="tienda3d-marca">{c.titulo}</span>
        {whatsapp ? (
          <a className="tienda3d-barra-acento" href={whatsapp} target="_blank" rel="noreferrer" aria-label="Escribinos por WhatsApp">
            <ShoppingBag className="size-6" />
          </a>
        ) : (
          <button className="tienda3d-barra-acento" onClick={() => irA(null)} aria-label="Ver productos">
            <ShoppingBag className="size-6" />
          </button>
        )}
      </header>

      {menu && (
        <div className="tienda3d-menu-velo" onClick={() => setMenu(false)}>
          <nav className="tienda3d-menu" onClick={(e) => e.stopPropagation()} aria-label="Categorías">
            <button className="tienda3d-menu-cerrar" onClick={() => setMenu(false)} aria-label="Cerrar">
              <X className="size-6" />
            </button>
            <button onClick={() => irA(null)}>Todo</button>
            {categorias.map((cat) => (
              <button key={cat} onClick={() => irA(cat)}>
                {cat}
              </button>
            ))}
          </nav>
        </div>
      )}

      <section className="tienda3d-hero">
        {campana('portada') ? (
          <FotoCampana e={campana('portada')!} />
        ) : portada?.video ? (
          <VideoEnVista src={urlCartas(portada.video)} poster={portada.foto ? urlCartas(portada.foto) : undefined} />
        ) : portada?.foto ? (
          <img src={urlCartas(portada.foto)} alt="" />
        ) : null}
        <div className="tienda3d-hero-texto">
          <h1>{c.subtitulo || c.titulo}</h1>
          <p>{c.titulo} · Colección 01</p>
          <div className="tienda3d-pastillas">
            {(categorias.length > 1 ? categorias.slice(0, 3) : ['Ver todo']).map((cat) => (
              <button key={cat} className="tienda3d-pastilla clara" onClick={() => irA(cat === 'Ver todo' ? null : cat)}>
                {cat}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section id="productos" className="tienda3d-seccion">
        <div className="tienda3d-cabecera">
          <h2>{filtro ?? 'Novedades'}</h2>
          <div className="tienda3d-pastillas">
            <button className={`tienda3d-pastilla${!filtro ? ' activa' : ''}`} onClick={() => setFiltro(null)}>
              Todo
            </button>
            {categorias.map((cat) => (
              <button key={cat} className={`tienda3d-pastilla${filtro === cat ? ' activa' : ''}`} onClick={() => setFiltro(cat)}>
                {cat}
              </button>
            ))}
          </div>
        </div>
        <Carrusel clave={filtro ?? ''}>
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
                {p.modelo && <span className="tienda3d-insignia">3D</span>}
              </div>
              <h3>{p.nombre}</h3>
              <span className="tienda3d-precio">{precioCarta(p.precio, c.moneda)}</span>
            </button>
          ))}
        </Carrusel>
      </section>

      {banners.map(({ cat, p, foto }, i) => (
        // Sin foto de campaña, el producto va en su tarjeta al lado del texto (a todo el ancho se veía con demasiado zoom)
        <section key={cat} className={`tienda3d-banner${i % 2 ? ' inset' : ''}${foto ? '' : ' producto'}`}>
          {foto ? <FotoCampana e={foto} /> : p?.foto && <img src={urlCartas(p.foto)} alt="" loading="lazy" />}
          <div className="tienda3d-banner-texto">
            <h2>{cat}</h2>
            <p>{p?.descripcion || `Lo nuevo de ${cat.toLowerCase()}, en 3D y a tamaño real.`}</p>
            <div className="tienda3d-pastillas">
              <button className={`tienda3d-pastilla${foto ? ' clara' : ''}`} onClick={() => irA(cat)}>
                Ver {cat.toLowerCase()}
              </button>
              {p && (
                <button className={`tienda3d-pastilla${foto ? ' clara' : ''}`} onClick={() => setAbierto(p)}>
                  {p.nombre}
                </button>
              )}
            </div>
          </div>
        </section>
      ))}

      {en3D.length > 0 && (
        <section className="tienda3d-seccion">
          <div className="tienda3d-cabecera">
            <h2>Probalo antes de comprarlo</h2>
          </div>
          <Carrusel clave="guias" ancho>
            {[
              { t: 'Giralo en 3D', d: 'Cada costura y cada detalle, desde todos los ángulos.' },
              { t: 'A tamaño real', d: 'Lo ves con su medida exacta, no una foto agrandada.' },
              { t: 'En tu casa', d: 'Con la cámara del celular, sobre tu piso o tu mesa.' },
            ].map((g, i) => {
              const p = en3D[i % en3D.length]
              return (
                <button key={g.t} className="tienda3d-guia" onClick={() => setAbierto(p)}>
                  <div className="tienda3d-guia-img">{p.foto && <img src={urlCartas(p.foto)} alt="" loading="lazy" />}</div>
                  <h3>{g.t}</h3>
                  <p>{g.d}</p>
                  <span className="tienda3d-link">
                    Probar con {p.nombre} <ArrowRight className="size-4" />
                  </span>
                </button>
              )
            })}
          </Carrusel>
        </section>
      )}

      <section className="tienda3d-marca-bloque">
        <div className="tienda3d-marca-contenido">
          <p className="tienda3d-guion">— {c.titulo.toLowerCase()}</p>
          <h2>Hecho para moverse.</h2>
          <p className="tienda3d-marca-parrafo">
            Equipo pensado para correr más lejos y entrenar mejor. Miralo de cerca, giralo y ponelo en tu casa antes de comprarlo: lo que ves es lo
            que llega.
          </p>
          <div className="tienda3d-numeros">
            <div>
              <strong>{c.platos.length}</strong>
              <span>productos</span>
            </div>
            <div>
              <strong>{en3D.length || '—'}</strong>
              <span>en 3D</span>
            </div>
            <div>
              <strong>1:1</strong>
              <span>tamaño real</span>
            </div>
          </div>
        </div>
      </section>

      <footer className="tienda3d-pie">
        <p className="tienda3d-pie-marca">{c.titulo}</p>
        <div className="tienda3d-pie-filas">
          <div>
            <p>Colección</p>
            {categorias.map((cat) => (
              <button key={cat} onClick={() => irA(cat)}>
                {cat}
              </button>
            ))}
          </div>
          <div>
            <p>Compras</p>
            {whatsapp ? (
              <a href={whatsapp} target="_blank" rel="noreferrer">
                Atención por WhatsApp
              </a>
            ) : (
              <span>Atención por WhatsApp</span>
            )}
            <span>Envíos a todo el país</span>
          </div>
        </div>
        <p className="tienda3d-pie-nota">Tienda de demo · imágenes y modelos generados con IA · hecha por brixx</p>
      </footer>

      {abierto && <Producto p={abierto} c={c} onCerrar={() => setAbierto(null)} />}
    </div>
  )
}

/** Foto de campaña: la alta en el celular y la ancha en la compu (si falta una, va la otra) */
export function FotoCampana({ e }: { e: { ancha: string | null; alta: string | null } }) {
  const ancha = e.ancha ?? e.alta
  const alta = e.alta ?? e.ancha
  return (
    <picture>
      {alta && <source media="(max-width: 859px)" srcSet={urlCartas(alta)} />}
      {ancha && <img src={urlCartas(ancha)} alt="" />}
    </picture>
  )
}

/** Fila que se desliza hacia el costado (con flechas en la compu). `clave` vuelve al principio al cambiar el filtro. */
function Carrusel({ children, clave, ancho }: { children: ReactNode; clave: string; ancho?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.scrollTo({ left: 0 })
  }, [clave])
  const mover = (dir: number) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.8, behavior: 'smooth' })
  return (
    <div className="tienda3d-carrusel-caja">
      <div ref={ref} className={`tienda3d-carrusel${ancho ? ' ancho' : ''}`}>
        {children}
      </div>
      <button className="tienda3d-flecha izq" onClick={() => mover(-1)} aria-label="Anteriores">
        <ArrowLeft className="size-5" />
      </button>
      <button className="tienda3d-flecha der" onClick={() => mover(1)} aria-label="Siguientes">
        <ArrowRight className="size-5" />
      </button>
    </div>
  )
}

/** `onProbar`: la prenda se puede probar (tienda urbana): va el tag "Probador" junto a las vistas */
export function Producto({ p, c, onCerrar, onProbar }: { p: PlatoPublico; c: CartaPublica; onCerrar: () => void; onProbar?: () => void }) {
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
          {(vistas.length > 1 || onProbar) && (
            <div className="tienda3d-vistas tienda3d-pastillas" role="tablist">
              {vistas.length > 1 &&
                vistas.map((v) => (
                  <button key={v} role="tab" aria-selected={vista === v} className={`tienda3d-pastilla${vista === v ? ' activa' : ''}`} onClick={() => setVista(v)}>
                    {v === '3d' ? '3D' : v === 'video' ? 'Video' : 'Foto'}
                  </button>
                ))}
              {onProbar && (
                <button className="tienda3d-pastilla tienda3d-probador" onClick={onProbar}>
                  <Ruler className="size-4" /> Probador
                </button>
              )}
            </div>
          )}
        </div>
        <div className="tienda3d-info">
          <p className="tienda3d-info-cat">{p.categoria}</p>
          <h2>{p.nombre}</h2>
          <p className="tienda3d-precio grande">{precioCarta(p.precio, c.moneda)}</p>
          {p.descripcion && <p className="tienda3d-desc">{p.descripcion}</p>}
          <a className="tienda3d-boton" href={comprar} target="_blank" rel="noreferrer">
            Comprar por WhatsApp <ArrowRight className="size-5" />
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
