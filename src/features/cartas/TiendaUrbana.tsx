import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { ArrowLeft, ArrowRight, Menu, Search, ShoppingBag, X } from 'lucide-react'
import type { CartaPublica, LookTienda, PlatoPublico } from '../../types/db'
import { precioCarta, urlCartas } from './useCartas'
import { FotoCampana, Producto } from './TiendaVista'
import { ProbadorTienda, sePuedeProbar } from './ProbadorTienda'
import './carta.css'
import './tienda.css'
import './urbana.css'

/**
 * Tienda 3D con diseño "urbana" (ropa urbana y de moda), interactiva:
 * - Arriba, una franja de avisos que corre sola y la portada a pantalla completa (la foto de campaña o, si no hay, las
 *   fotos de los looks) con la barra encima, transparente y en blanco, y al centro abajo la colección, la marca y dos
 *   botones; al bajar, la barra vuelve a ser sólida. Menú lateral con búsqueda, secciones y categorías.
 * - Perchero: las prendas cuelgan de un caño; la elegida pasa adelante, más grande, y es tela de verdad (se mueve con
 *   una brisa y se roza o se agarra con el mouse, `tela.ts`); las demás quedan atrás. Al entrar,
 *   la primera arranca sola y grande y las demás "caen" al perchero. Se elige tocando, con las flechas del teclado o,
 *   en el celular, deslizando (la del centro queda elegida).
 * - Probate el look: una fila de personas de cuerpo entero que se desliza con efecto de velocidad; la del centro queda
 *   destacada y, al costado, sus prendas (cada una abre su ficha con el 3D).
 * - Probador: maniquí con las medidas del cliente y la prenda puesta en su talle, con la holgura por zona y el talle
 *   recomendado (`ProbadorTienda` + `probador.ts`). "Probátela" en el perchero lleva ahí con esa prenda.
 * - Catálogo con filtros y la misma ficha de producto que la tienda deportiva (3D, "Ver en tu casa", WhatsApp).
 * Las fotos van sobre blanco puro y se funden con el fondo de la página (mix-blend-mode: multiply).
 */
export function TiendaUrbana({ c, inicial }: { c: CartaPublica; inicial?: string | null }) {
  const [abierto, setAbierto] = useState<PlatoPublico | null>(() => c.platos.find((p) => p.id === inicial) ?? null)
  const categorias = useMemo(() => [...new Set(c.platos.map((p) => p.categoria))], [c.platos])
  const [filtro, setFiltro] = useState<string | null>(null)
  const prendas = useMemo(() => c.platos.filter((p) => p.foto).slice(0, 14), [c.platos])
  const looks = useMemo(() => (c.looks ?? []).filter((l) => l.foto), [c.looks])
  const probables = useMemo(() => c.platos.filter(sePuedeProbar), [c.platos])
  const [pedida, setPedida] = useState<{ id: string; vez: number } | null>(null)
  const portada = c.campana?.find((e) => e.clave === 'portada' && (e.ancha || e.alta)) ?? null
  const whatsapp = c.whatsapp ? `https://wa.me/${c.whatsapp}` : null
  const estilo = {
    '--u-fondo': c.paleta[0] || '#f4f3ef',
    '--u-acento': c.paleta[2] || '#1f6b3a',
    '--u-tinta': c.paleta[3] || '#121212',
    '--t-acento': c.paleta[2] || '#1f6b3a',
  } as CSSProperties

  const ir = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  const [busqueda, setBusqueda] = useState('')
  const visibles = useMemo(() => {
    const q = comparable(busqueda.trim())
    return c.platos.filter(
      (p) => (!filtro || p.categoria === filtro) && (!q || comparable(`${p.nombre} ${p.categoria} ${p.descripcion ?? ''}`).includes(q)),
    )
  }, [c.platos, filtro, busqueda])

  // Portada a pantalla completa: la foto de campaña o, si no hay, las de los looks (en el celular, la primera)
  const fotosPortada = portada ? [] : looks.slice(0, 3).map((l) => l.foto!)
  const conPortada = !!portada || fotosPortada.length > 0
  const refPortada = useRef<HTMLElement>(null)
  const refTextoPortada = useRef<HTMLDivElement>(null)
  const [sobre, setSobre] = useState(conPortada)
  useEffect(() => {
    if (!conPortada) return setSobre(false)
    const medir = () => {
      // La barra es transparente mientras el texto de la portada (con la marca en grande) está más abajo; cuando
      // llega a la barra, se vuelve sólida y lo tapa, así no se ven las dos marcas encimadas al bajar.
      const el = refTextoPortada.current ?? refPortada.current
      setSobre(!!el && el.getBoundingClientRect().top > 64)
    }
    medir()
    window.addEventListener('scroll', medir, { passive: true })
    window.addEventListener('resize', medir)
    return () => {
      window.removeEventListener('scroll', medir)
      window.removeEventListener('resize', medir)
    }
  }, [conPortada])
  const [menu, setMenu] = useState<null | 'menu' | 'buscar'>(null)

  const avisos = [
    'Envíos a todo el país',
    'Cambios fáciles',
    c.subtitulo ? `Nueva colección · ${c.subtitulo}` : 'Nueva colección',
    'Comprá directo por WhatsApp',
    ...(c.platos.some((p) => p.modelo) ? ['Probate cada prenda en 3D antes de comprar'] : []),
  ]

  return (
    <div className="urbana" style={estilo}>
      <div className="urbana-aviso" aria-label={avisos.join(' · ')}>
        <div className="urbana-aviso-pista" aria-hidden="true">
          {[0, 1].map((k) => (
            <span key={k}>
              {avisos.map((a) => (
                <span key={a} className="urbana-aviso-item">
                  {a}
                </span>
              ))}
            </span>
          ))}
        </div>
      </div>

      <header className={`urbana-barra${sobre ? ' sobre' : ''}`}>
        <div className="urbana-barra-izq">
          <button className="urbana-icono" onClick={() => setMenu('menu')} aria-label="Abrir el menú">
            <Menu className="size-6" strokeWidth={1.6} />
          </button>
          <button className="urbana-marca" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
            {c.logo && <img className="urbana-logo" src={urlCartas(c.logo)} alt="" />}
            <span>{c.titulo}</span>
          </button>
        </div>
        <nav className="urbana-nav" aria-label="Secciones">
          {prendas.length > 0 && <button onClick={() => ir('coleccion')}>Colección</button>}
          {looks.length > 0 && <button onClick={() => ir('looks')}>Looks</button>}
          {probables.length > 0 && <button onClick={() => ir('probador')}>Probador</button>}
          <button onClick={() => ir('catalogo')}>Catálogo</button>
        </nav>
        <div className="urbana-barra-der">
          <button className="urbana-icono" onClick={() => setMenu('buscar')} aria-label="Buscar">
            <Search className="size-[22px]" strokeWidth={1.6} />
          </button>
          {whatsapp ? (
            <a className="urbana-icono" href={whatsapp} target="_blank" rel="noreferrer" aria-label="Escribinos por WhatsApp">
              <ShoppingBag className="size-[22px]" strokeWidth={1.6} />
            </a>
          ) : (
            <button className="urbana-icono" onClick={() => ir('catalogo')} aria-label="Ver el catálogo">
              <ShoppingBag className="size-[22px]" strokeWidth={1.6} />
            </button>
          )}
        </div>
      </header>

      {conPortada && (
        <section ref={refPortada} className="urbana-portada">
          {portada ? (
            <FotoCampana e={portada} />
          ) : (
            <div className={`urbana-portada-fotos n${fotosPortada.length}`}>
              {fotosPortada.map((f) => (
                <img key={f} src={urlCartas(f)} alt="" />
              ))}
            </div>
          )}
          <div ref={refTextoPortada} className="urbana-portada-texto">
            <p>{c.subtitulo ? `Nueva colección · ${c.subtitulo}` : 'Nueva colección'}</p>
            <h2>{c.titulo}</h2>
            <div className="urbana-portada-botones">
              <button onClick={() => ir(prendas.length > 0 ? 'coleccion' : 'catalogo')}>Ver la colección</button>
              <button onClick={() => ir(looks.length > 0 ? 'looks' : 'catalogo')}>{looks.length > 0 ? 'Probate el look' : 'Catálogo'}</button>
            </div>
          </div>
        </section>
      )}

      {prendas.length > 0 ? (
        <section
          id="coleccion"
          className={`urbana-coleccion${c.fondo ? ' con-fondo' : ''}`}
          style={c.fondo ? ({ '--u-local': `url("${urlCartas(c.fondo)}")` } as CSSProperties) : undefined}
        >
          <p className="urbana-rotulo">
            <span>Nueva colección</span>
            {c.subtitulo && <span className="urbana-rotulo-tenue"> — {c.subtitulo}</span>}
          </p>
          <Perchero
            prendas={prendas}
            c={c}
            onAbrir={setAbierto}
            onProbar={
              probables.length
                ? (p) => {
                    setPedida({ id: p.id, vez: Date.now() })
                    setTimeout(() => ir('probador'), 30)
                  }
                : undefined
            }
          />
        </section>
      ) : (
        // todavía sin fotos: la portada es la marca, así la tienda no se ve vacía
        <section id="coleccion" className="urbana-sinfotos">
          <p className="urbana-rotulo">Nueva colección</p>
          <h1>{c.titulo}</h1>
          {c.subtitulo && <p className="urbana-sinfotos-bajada">{c.subtitulo}</p>}
          <button className="urbana-boton" onClick={() => ir('catalogo')}>
            Ver el catálogo
          </button>
        </section>
      )}

      {looks.length > 0 && <Looks looks={looks} c={c} onAbrir={setAbierto} />}

      {probables.length > 0 && <ProbadorTienda c={c} prendas={probables} pedida={pedida} onAbrir={setAbierto} />}

      <section id="catalogo" className="urbana-catalogo">
        <div className="urbana-cabecera">
          <h2>Catálogo</h2>
          <label className="urbana-buscador">
            <Search className="size-[18px]" strokeWidth={1.8} />
            <input type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar en el catálogo" aria-label="Buscar en el catálogo" />
            {busqueda && (
              <button onClick={() => setBusqueda('')} aria-label="Borrar la búsqueda">
                <X className="size-4" />
              </button>
            )}
          </label>
          <div className="urbana-filtros" role="tablist" aria-label="Categorías">
            <button role="tab" aria-selected={!filtro} className={`urbana-pastilla${!filtro ? ' activa' : ''}`} onClick={() => setFiltro(null)}>
              Todo
            </button>
            {categorias.map((cat) => (
              <button key={cat} role="tab" aria-selected={filtro === cat} className={`urbana-pastilla${filtro === cat ? ' activa' : ''}`} onClick={() => setFiltro(cat)}>
                {cat}
              </button>
            ))}
          </div>
        </div>
        {visibles.length === 0 && (
          <p className="urbana-vacio">
            No encontramos “{busqueda.trim()}”{filtro ? ` en ${filtro}` : ''}.{' '}
            <button
              onClick={() => {
                setBusqueda('')
                setFiltro(null)
              }}
            >
              Ver todo
            </button>
          </p>
        )}
        <div className="urbana-grilla">
          {visibles.map((p, i) => (
            <button key={p.id} className="urbana-tarjeta" onClick={() => setAbierto(p)}>
              <div className="urbana-tarjeta-img">
                {p.foto ? <img src={urlCartas(p.foto)} alt="" loading="lazy" /> : <span>{p.nombre.slice(0, 1)}</span>}
                {p.modelo && <span className="urbana-3d">3D</span>}
              </div>
              <span className="urbana-num">{String(i + 1).padStart(2, '0')}</span>
              <h3>{p.nombre}</h3>
              <span className="urbana-precio">{precioCarta(p.precio, c.moneda)}</span>
            </button>
          ))}
        </div>
      </section>

      <footer className="urbana-pie">
        <p className="urbana-pie-marca">{c.titulo}</p>
        <div className="urbana-pie-fila">
          <span>Compra directa por WhatsApp · Envíos a todo el país</span>
          <span>Tienda de demo · imágenes y modelos generados con IA · hecha por brixx</span>
        </div>
      </footer>

      {menu && (
        <MenuTienda
          c={c}
          categorias={categorias}
          buscar={menu === 'buscar'}
          secciones={[
            ...(prendas.length > 0 ? [['coleccion', 'Colección'] as const] : []),
            ...(looks.length > 0 ? [['looks', 'Probate el look'] as const] : []),
            ...(probables.length > 0 ? [['probador', 'Probador con tus medidas'] as const] : []),
            ['catalogo', 'Catálogo'] as const,
          ]}
          whatsapp={whatsapp}
          onCerrar={() => setMenu(null)}
          onIr={(id) => {
            setMenu(null)
            setTimeout(() => ir(id), 60)
          }}
          onCategoria={(cat) => {
            setMenu(null)
            setFiltro(cat)
            setTimeout(() => ir('catalogo'), 60)
          }}
          onAbrir={(p) => {
            setMenu(null)
            setAbierto(p)
          }}
        />
      )}

      {abierto && (
        // La ficha del producto es la de la tienda deportiva (3D, "Ver en tu casa", WhatsApp), con sus estilos
        <div className="tienda3d tienda3d-solo" style={{ '--t-acento': c.paleta[2] || '#1f6b3a' } as CSSProperties}>
          <Producto
            p={abierto}
            c={c}
            onCerrar={() => setAbierto(null)}
            onProbar={
              probables.some((x) => x.id === abierto.id)
                ? () => {
                    setAbierto(null)
                    setPedida({ id: abierto.id, vez: Date.now() })
                    setTimeout(() => ir('probador'), 60)
                  }
                : undefined
            }
          />
        </div>
      )}
    </div>
  )
}

const sinMovimiento = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** El perchero: la prenda elegida pasa adelante; en el celular se desliza y queda elegida la del centro */
function Perchero({
  prendas,
  c,
  onAbrir,
  onProbar,
}: {
  prendas: PlatoPublico[]
  c: CartaPublica
  onAbrir: (p: PlatoPublico) => void
  onProbar?: (p: PlatoPublico) => void
}) {
  const [elegida, setElegida] = useState(0)
  const [intro, setIntro] = useState(() => !sinMovimiento())
  const fila = useRef<HTMLDivElement>(null)
  const p = prendas[Math.min(elegida, prendas.length - 1)]
  // la elegida es tela de verdad (tela.ts); si se la arrastró, el soltar no abre la ficha
  const quieto = useMemo(sinMovimiento, [])
  const arrastro = useRef(false)

  // Cuando el perchero aparece en pantalla: la primera prenda sola y grande; a los 1,2 s las demás caen al perchero
  const caja = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!intro) return
    let t = 0
    const io = new IntersectionObserver(
      (es) => {
        if (es.some((e) => e.isIntersecting)) {
          io.disconnect()
          t = window.setTimeout(() => setIntro(false), 1200)
        }
      },
      { threshold: 0.35 },
    )
    if (caja.current) io.observe(caja.current)
    return () => {
      io.disconnect()
      clearTimeout(t)
    }
  }, [intro])

  // Deslizando (celular o rueda horizontal): la prenda más cerca del centro queda elegida
  const alMover = useRef(0)
  const enScroll = useCallback(() => {
    cancelAnimationFrame(alMover.current)
    alMover.current = requestAnimationFrame(() => {
      const el = fila.current
      if (!el || el.scrollWidth <= el.clientWidth + 4) return
      const centro = el.scrollLeft + el.clientWidth / 2
      let mejor = 0
      let distancia = Infinity
      el.querySelectorAll<HTMLElement>('.urbana-prenda').forEach((n, i) => {
        const d = Math.abs(n.offsetLeft + n.offsetWidth / 2 - centro)
        if (d < distancia) {
          distancia = d
          mejor = i
        }
      })
      setElegida(mejor)
    })
  }, [])

  const elegir = (i: number) => {
    const n = Math.max(0, Math.min(prendas.length - 1, i))
    setElegida(n)
    const el = fila.current
    const item = el?.querySelectorAll<HTMLElement>('.urbana-prenda')[n]
    if (el && item && el.scrollWidth > el.clientWidth + 4) el.scrollTo({ left: item.offsetLeft + item.offsetWidth / 2 - el.clientWidth / 2, behavior: 'smooth' })
  }

  return (
    <div
      ref={caja}
      className={`urbana-perchero${intro ? ' intro' : ''}`}
      tabIndex={0}
      aria-label="Perchero: elegí una prenda con las flechas"
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') elegir(elegida + 1)
        else if (e.key === 'ArrowLeft') elegir(elegida - 1)
        else if (e.key === 'Enter') onAbrir(p)
        else return
        e.preventDefault()
      }}
    >
      <div className="urbana-rack" aria-hidden="true">
        <span className="urbana-cano" />
      </div>
      <div ref={fila} className="urbana-fila" onScroll={enScroll}>
        {prendas.map((x, i) => (
          <button
            key={x.id}
            className={`urbana-prenda ${comoCuelga(x)}${i === elegida ? ' elegida' : ''}`}
            style={{ '--i': Math.abs(i - elegida) } as CSSProperties}
            onClick={() => {
              if (arrastro.current) {
                arrastro.current = false
                return
              }
              if (i === elegida) onAbrir(x)
              else elegir(i)
            }}
            aria-label={i === elegida ? `Ver ${x.nombre}` : `Elegir ${x.nombre}`}
            aria-pressed={i === elegida}
          >
            <Percha tipo={comoCuelga(x)} />
            <span className="urbana-prenda-img">
              <FotoColgada src={urlCartas(x.foto!)} eager={i < 6} />
              {i === elegida && !quieto && <TelaColgada key={x.id} src={urlCartas(x.foto!)} arrastro={arrastro} />}
            </span>
          </button>
        ))}
      </div>
      <div className="urbana-elegida" aria-live="polite">
        <span className="urbana-num">
          {String(elegida + 1).padStart(2, '0')} / {String(prendas.length).padStart(2, '0')}
        </span>
        <h1>{p.nombre}</h1>
        <p className="urbana-precio">{precioCarta(p.precio, c.moneda)}</p>
        <div className="urbana-acciones">
          <button className="urbana-flecha" onClick={() => elegir(elegida - 1)} disabled={elegida === 0} aria-label="Prenda anterior">
            <ArrowLeft className="size-4" />
          </button>
          <button className="urbana-boton" onClick={() => onAbrir(p)}>
            {p.modelo ? 'Ver en 3D' : 'Ver prenda'}
          </button>
          {onProbar && sePuedeProbar(p) && (
            <button className="urbana-pastilla" onClick={() => onProbar(p)}>
              Probátela
            </button>
          )}
          <button className="urbana-flecha" onClick={() => elegir(elegida + 1)} disabled={elegida === prendas.length - 1} aria-label="Prenda siguiente">
            <ArrowRight className="size-4" />
          </button>
        </div>
      </div>
    </div>
  )
}

/**
 * La prenda elegida como tela: cuelga del gancho, la mueve una brisa y se puede rozar o agarrar con el mouse
 * (tela.ts, con three.js, se carga solo cuando hace falta). Mientras carga, o sin WebGL, queda la foto de abajo.
 */
function TelaColgada({ src, arrastro }: { src: string; arrastro: { current: boolean } }) {
  const caja = useRef<HTMLSpanElement>(null)
  const [lista, setLista] = useState(false)
  useEffect(() => {
    let vivo = true
    let destruir = () => {}
    import('./tela').then(({ crearTela }) => {
      if (!vivo || !caja.current) return
      const t = crearTela(caja.current, src, {
        lista: () => vivo && setLista(true),
        alArrastrar: () => {
          arrastro.current = true
          // si el clic no llega (se soltó afuera), que no quede marcado
          window.setTimeout(() => (arrastro.current = false), 400)
        },
      })
      destruir = t.destruir
    })
    return () => {
      vivo = false
      destruir()
    }
  }, [src, arrastro])
  return <span ref={caja} className={`urbana-tela${lista ? ' lista' : ''}`} aria-hidden="true" />
}

/** El gancho de la percha, sobre el caño */
/** Cómo cuelga: la prenda de arriba en una percha de madera, el pantalón o la pollera del travesaño, un bolso de un gancho */
type Cuelga = 'arriba' | 'abajo' | 'gancho'
function comoCuelga(p: PlatoPublico): Cuelga {
  const t = comparable(`${p.nombre} ${p.categoria}`)
  if (/bolso|cartera|mochila|morral|rinonera|\bbag\b|tote|accesorio|gorra|sombrero|bufanda|cinturon/.test(t)) return 'gancho'
  if (/pantal|jean|jogger|cargo|short|bermuda|pollera|falda|calza|legging/.test(t)) return 'abajo'
  return 'arriba'
}

/**
 * Percha de verdad (viewBox 120 × 64): gancho cromado que pasa por encima del caño (su curva queda a la altura del
 * caño) y el cuerpo de madera con el travesaño. El cuerpo va detrás de la prenda: se ven el gancho, el cuello y, en
 * los pantalones, los hombros de la percha. Un bolso cuelga solo del gancho.
 */
function Percha({ tipo }: { tipo: Cuelga }) {
  const gancho = 'M60 25 L60 16 C60 11.5 67.5 12 67.5 6.5 C67.5 1.6 61.5 0.2 57.6 2.2 C54.8 3.7 54.4 6.4 55.8 8.2'
  return (
    <svg className="urbana-percha" viewBox="0 0 120 64" aria-hidden="true">
      <defs>
        <linearGradient id="percha-madera" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c99a66" />
          <stop offset="0.45" stopColor="#a8743f" />
          <stop offset="1" stopColor="#6e4724" />
        </linearGradient>
        <linearGradient id="percha-metal" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#5b6068" />
          <stop offset="0.45" stopColor="#f4f6f8" />
          <stop offset="1" stopColor="#7d838b" />
        </linearGradient>
      </defs>
      {tipo !== 'gancho' && (
        <g>
          {/* brazos curvos de madera, más gruesos al centro */}
          <path
            d="M60 22.5 C49 23.5 30 33 9 45.5 C5.5 47.6 4.6 51.2 7.6 52.4 C10 53.3 12.5 51.9 15.5 50.2 C33 40.4 50 30.8 60 30.6 C70 30.8 87 40.4 104.5 50.2 C107.5 51.9 110 53.3 112.4 52.4 C115.4 51.2 114.5 47.6 111 45.5 C90 33 71 23.5 60 22.5 Z"
            fill="url(#percha-madera)"
          />
          <path d="M60 23.6 C49.5 24.6 31 34 10.5 46" fill="none" stroke="#e2bd8f" strokeWidth="0.9" strokeLinecap="round" opacity="0.8" />
          {/* travesaño para pantalones */}
          <path d="M9.5 51.5 L9.5 58 L110.5 58 L110.5 51.5" fill="none" stroke="url(#percha-metal)" strokeWidth="2.4" strokeLinejoin="round" />
          <rect x="56.5" y="21" width="7" height="4.6" rx="1.4" fill="url(#percha-metal)" />
        </g>
      )}
      {tipo === 'gancho' && <path d="M60 25 C60 31 66 31 66 35 C66 40 58 40 58 36" fill="none" stroke="#4a4e55" strokeWidth="2.6" strokeLinecap="round" />}
      <path d={gancho} fill="none" stroke="#3f434a" strokeWidth="2.8" strokeLinecap="round" />
      <path d={gancho} fill="none" stroke="#eef0f3" strokeWidth="1" strokeLinecap="round" />
    </svg>
  )
}

// Safari no aplica bien los filtros SVG sobre HTML: ahí el efecto de velocidad es un desenfoque común
const esSafari = () => typeof navigator !== 'undefined' && /^((?!chrome|android|crios|fxios).)*safari/i.test(navigator.userAgent)

/** Probate el look: la fila de personas se desliza con efecto de velocidad; la del centro muestra sus prendas al costado */
function Looks({ looks, c, onAbrir }: { looks: LookTienda[]; c: CartaPublica; onAbrir: (p: PlatoPublico) => void }) {
  const [actual, setActual] = useState(0)
  const fila = useRef<HTMLDivElement>(null)
  const desenfoque = useRef<SVGFEGaussianBlurElement>(null)
  const estado = useRef({ x: 0, t: 0, v: 0, cuadro: 0 })
  const safari = useMemo(esSafari, [])
  const quieto = useMemo(sinMovimiento, [])
  const look = looks[Math.min(actual, looks.length - 1)]
  const prendas = look.productos.map((id) => c.platos.find((p) => p.id === id)).filter((p): p is PlatoPublico => !!p)
  const total = prendas.reduce((s, p) => s + (p.precio ?? 0), 0)

  // El efecto de velocidad: cuanto más rápido se desliza, más se estira la imagen hacia los costados; después vuelve sola
  const aplicar = (v: number) => {
    const el = fila.current
    if (!el) return
    const n = Math.min(18, v * 0.9)
    if (n < 0.4) {
      el.style.filter = ''
      return
    }
    if (safari) el.style.filter = `blur(${(n / 4).toFixed(1)}px)`
    else {
      desenfoque.current?.setAttribute('stdDeviation', `${n.toFixed(1)} 0`)
      el.style.filter = 'url(#urbana-velocidad)'
    }
  }
  const calmar = () => {
    const s = estado.current
    s.v *= 0.82
    aplicar(s.v)
    if (s.v > 0.4) s.cuadro = requestAnimationFrame(calmar)
  }
  const enScroll = () => {
    const el = fila.current
    if (!el) return
    const s = estado.current
    const ahora = performance.now()
    const dt = Math.max(8, ahora - s.t)
    if (!quieto) {
      s.v = Math.max(s.v * 0.6, (Math.abs(el.scrollLeft - s.x) / dt) * 6)
      aplicar(s.v)
      cancelAnimationFrame(s.cuadro)
      s.cuadro = requestAnimationFrame(calmar)
    }
    s.x = el.scrollLeft
    s.t = ahora
    const centro = el.scrollLeft + el.clientWidth / 2
    let mejor = 0
    let distancia = Infinity
    el.querySelectorAll<HTMLElement>('.urbana-look').forEach((n, i) => {
      const d = Math.abs(n.offsetLeft + n.offsetWidth / 2 - centro)
      if (d < distancia) {
        distancia = d
        mejor = i
      }
    })
    setActual(mejor)
  }
  useEffect(() => () => cancelAnimationFrame(estado.current.cuadro), [])

  const ir = (i: number) => {
    const el = fila.current
    const item = el?.querySelectorAll<HTMLElement>('.urbana-look')[Math.max(0, Math.min(looks.length - 1, i))]
    if (el && item) el.scrollTo({ left: item.offsetLeft + item.offsetWidth / 2 - el.clientWidth / 2, behavior: quieto ? 'auto' : 'smooth' })
  }

  const comprar = whatsappLook(c, look, prendas)

  return (
    <section id="looks" className="urbana-looks">
      <svg width="0" height="0" className="urbana-svg" aria-hidden="true">
        <filter id="urbana-velocidad" x="-20%" y="0" width="140%" height="100%">
          <feGaussianBlur ref={desenfoque} stdDeviation="0 0" />
        </filter>
      </svg>
      <div className="urbana-cabecera">
        <h2>Probate el look</h2>
        <span className="urbana-num">
          {String(actual + 1).padStart(2, '0')} / {String(looks.length).padStart(2, '0')}
        </span>
      </div>
      <div className="urbana-looks-cuerpo">
        <div className="urbana-looks-pista">
          <div ref={fila} className="urbana-looks-fila" onScroll={enScroll}>
            {looks.map((l, i) => (
              <button
                key={l.id}
                className={`urbana-look${i === actual ? ' actual' : ''}`}
                onClick={() => ir(i)}
                aria-label={`Look ${l.nombre || i + 1}`}
                aria-pressed={i === actual}
              >
                <img src={urlCartas(l.foto)} alt="" loading={i < 5 ? 'eager' : 'lazy'} draggable={false} />
              </button>
            ))}
          </div>
          <button className="urbana-flecha izq" onClick={() => ir(actual - 1)} disabled={actual === 0} aria-label="Look anterior">
            <ArrowLeft className="size-4" />
          </button>
          <button className="urbana-flecha der" onClick={() => ir(actual + 1)} disabled={actual === looks.length - 1} aria-label="Look siguiente">
            <ArrowRight className="size-4" />
          </button>
        </div>
        <aside className="urbana-looks-panel" aria-live="polite">
          <p className="urbana-rotulo-tenue">El look</p>
          <h3>{look.nombre || `Look ${actual + 1}`}</h3>
          {prendas.length ? (
            <ul>
              {prendas.map((p) => (
                <li key={p.id}>
                  <button onClick={() => onAbrir(p)}>
                    <span className="urbana-mini">{p.foto && <img src={urlCartas(p.foto)} alt="" loading="lazy" />}</span>
                    <span className="urbana-mini-texto">
                      <strong>{p.nombre}</strong>
                      <span>
                        {precioCarta(p.precio, c.moneda)}
                        {p.modelo ? ' · 3D' : ''}
                      </span>
                    </span>
                    <ArrowRight className="size-4 shrink-0" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="urbana-vacio">Consultanos por las prendas de este look.</p>
          )}
          <a className="urbana-boton ancho" href={comprar} target="_blank" rel="noreferrer">
            {prendas.length > 1 && total > 0 ? `Comprar el look · ${precioCarta(total, c.moneda)}` : 'Comprar el look'}
          </a>
        </aside>
      </div>
    </section>
  )
}

function whatsappLook(c: CartaPublica, look: LookTienda, prendas: PlatoPublico[]) {
  const texto = `Hola! Quiero comprar el ${look.nombre || 'look'}${prendas.length ? `: ${prendas.map((p) => p.nombre).join(', ')}` : ''}`
  return c.whatsapp ? `https://wa.me/${c.whatsapp}?text=${encodeURIComponent(texto)}` : `https://wa.me/?text=${encodeURIComponent(`${texto} (de ${c.titulo})`)}`
}

/** Recorta el blanco de alrededor de la prenda, así cuelga justo del gancho aunque la foto venga con margen. */
function FotoColgada({ src, eager }: { src: string; eager: boolean }) {
  const [recorte, setRecorte] = useState<string | null>(null)
  useEffect(() => {
    let vivo = true
    setRecorte(null)
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      try {
        const url = sinFondo(img)
        if (vivo && url) setRecorte(url)
      } catch {
        /* sin permiso para leer la imagen (CORS): queda la foto tal cual */
      }
    }
    img.src = src
    return () => {
      vivo = false
    }
  }, [src])
  return <img src={recorte ?? src} alt="" loading={eager ? 'eager' : 'lazy'} draggable={false} />
}

/**
 * La prenda sin fondo, para que cuelgue sola en el perchero: el fondo (blanco o de un color parejo, como el que deja
 * el hub al pasar las fotos de su web a fondo blanco) se vuelve transparente rellenando desde los bordes, así no se
 * come los blancos de adentro de la prenda; después se recorta justo (arriba sin margen, para que toque el gancho).
 */
function sinFondo(img: HTMLImageElement): string | null {
  const W = img.naturalWidth
  const H = img.naturalHeight
  if (!W || !H) return null
  const k = Math.min(1, 900 / Math.max(W, H))
  const w = Math.max(1, Math.round(W * k))
  const h = Math.max(1, Math.round(H * k))
  const lienzo = document.createElement('canvas')
  lienzo.width = w
  lienzo.height = h
  const cx = lienzo.getContext('2d', { willReadFrequently: true })
  if (!cx) return null
  cx.drawImage(img, 0, 0, w, h)
  const datos = cx.getImageData(0, 0, w, h)
  const d = datos.data

  // El color del fondo: el promedio del borde. Si el borde no es parejo (una foto con ambiente), no se toca.
  let r = 0
  let g = 0
  let b = 0
  let n = 0
  const borde: number[] = []
  for (let x = 0; x < w; x++) borde.push(x, (h - 1) * w + x)
  for (let y = 1; y < h - 1; y++) borde.push(y * w, y * w + w - 1)
  for (const p of borde) {
    r += d[p * 4]
    g += d[p * 4 + 1]
    b += d[p * 4 + 2]
    n++
  }
  r /= n
  g /= n
  b /= n
  let desvio = 0
  for (const p of borde) desvio += Math.abs(d[p * 4] - r) + Math.abs(d[p * 4 + 1] - g) + Math.abs(d[p * 4 + 2] - b)
  desvio /= n * 3
  if (desvio > 14) return null
  const tolerancia = 30 + desvio * 1.5
  const distancia = (i: number) => (Math.abs(d[i] - r) + Math.abs(d[i + 1] - g) + Math.abs(d[i + 2] - b)) / 3

  // Relleno desde los bordes
  const fuera = new Uint8Array(w * h)
  const cola = new Int32Array(w * h)
  let ini = 0
  let fin = 0
  for (const p of borde)
    if (!fuera[p] && distancia(p * 4) < tolerancia) {
      fuera[p] = 1
      cola[fin++] = p
    }
  while (ini < fin) {
    const p = cola[ini++]
    const x = p % w
    const y = (p - x) / w
    const vecinos = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]
    for (const v of vecinos)
      if (v >= 0 && !fuera[v] && distancia(v * 4) < tolerancia) {
        fuera[v] = 1
        cola[fin++] = v
      }
  }
  // casi todo fondo o casi nada: no es una prenda sobre un fondo parejo
  if (fin < w * h * 0.04 || fin > w * h * 0.97) return null

  let x0 = w
  let y0 = h
  let x1 = -1
  let y1 = -1
  for (let p = 0; p < w * h; p++) {
    const i = p * 4
    if (fuera[p]) {
      d[i + 3] = 0
      continue
    }
    // el contorno, suave: lo que toca el fondo y se le parece queda semitransparente
    const x = p % w
    const y = (p - x) / w
    const toca = (x > 0 && fuera[p - 1]) || (x < w - 1 && fuera[p + 1]) || (y > 0 && fuera[p - w]) || (y < h - 1 && fuera[p + w])
    if (toca) d[i + 3] = Math.round(255 * Math.min(1, Math.max(0.35, distancia(i) / (tolerancia * 2))))
    if (x < x0) x0 = x
    if (x > x1) x1 = x
    if (y < y0) y0 = y
    if (y > y1) y1 = y
  }
  if (x1 < 0) return null
  cx.putImageData(datos, 0, 0)
  const recorte = document.createElement('canvas')
  recorte.width = x1 - x0 + 1
  recorte.height = y1 - y0 + 1
  recorte.getContext('2d')!.drawImage(lienzo, x0, y0, recorte.width, recorte.height, 0, 0, recorte.width, recorte.height)
  return recorte.toDataURL('image/png')
}

const comparable = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

/** Menú lateral: búsqueda de productos, secciones, categorías y WhatsApp */
function MenuTienda({
  c,
  categorias,
  secciones,
  buscar,
  whatsapp,
  onCerrar,
  onIr,
  onCategoria,
  onAbrir,
}: {
  c: CartaPublica
  categorias: string[]
  secciones: readonly (readonly [string, string])[]
  buscar: boolean
  whatsapp: string | null
  onCerrar: () => void
  onIr: (id: string) => void
  onCategoria: (cat: string) => void
  onAbrir: (p: PlatoPublico) => void
}) {
  const [q, setQ] = useState('')
  const campo = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (buscar) campo.current?.focus()
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onCerrar()
    window.addEventListener('keydown', esc)
    const antes = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', esc)
      document.body.style.overflow = antes
    }
  }, [buscar, onCerrar])
  const t = comparable(q.trim())
  const encontrados = t ? c.platos.filter((p) => comparable(`${p.nombre} ${p.categoria} ${p.descripcion ?? ''}`).includes(t)) : []

  return (
    <div className="urbana-menu" role="dialog" aria-modal="true" aria-label="Menú" onClick={onCerrar}>
      <div className="urbana-menu-panel" onClick={(e) => e.stopPropagation()}>
        <div className="urbana-menu-cabeza">
          <span className="urbana-marca">{c.titulo}</span>
          <button className="urbana-icono" onClick={onCerrar} aria-label="Cerrar">
            <X className="size-6" strokeWidth={1.6} />
          </button>
        </div>
        <label className="urbana-menu-buscar">
          <Search className="size-5" strokeWidth={1.6} />
          <input ref={campo} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar prendas" aria-label="Buscar prendas" />
        </label>
        {t ? (
          <div className="urbana-menu-lista">
            {encontrados.length === 0 && <p className="urbana-menu-vacio">No encontramos “{q.trim()}”.</p>}
            {encontrados.map((p) => (
              <button key={p.id} className="urbana-menu-item" onClick={() => onAbrir(p)}>
                <span className="urbana-mini">{p.foto && <img src={urlCartas(p.foto)} alt="" />}</span>
                <span className="urbana-mini-texto">
                  <strong>{p.nombre}</strong>
                  <span>{precioCarta(p.precio, c.moneda)}</span>
                </span>
                <ArrowRight className="size-4" />
              </button>
            ))}
          </div>
        ) : (
          <>
            <nav className="urbana-menu-secciones" aria-label="Secciones">
              {secciones.map(([id, nombre]) => (
                <button key={id} onClick={() => onIr(id)}>
                  {nombre}
                </button>
              ))}
            </nav>
            {categorias.length > 1 && (
              <div className="urbana-menu-categorias">
                <p className="urbana-rotulo-tenue">Categorías</p>
                {categorias.map((cat) => (
                  <button key={cat} onClick={() => onCategoria(cat)}>
                    {cat}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
        {whatsapp && (
          <a className="urbana-boton urbana-menu-wa" href={whatsapp} target="_blank" rel="noreferrer">
            Escribinos por WhatsApp
          </a>
        )}
      </div>
    </div>
  )
}
