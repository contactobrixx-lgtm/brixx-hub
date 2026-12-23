import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
import { ArrowLeft, ArrowRight, Menu, Search, ShoppingBag, X } from 'lucide-react'
import type { CartaPublica, LookTienda, PlatoPublico } from '../../types/db'
import { precioCarta, urlCartas } from './useCartas'
import type { Prenda3D, motorPerchero } from './perchero3d'

type Motor3D = NonNullable<ReturnType<typeof motorPerchero>>
import { FotoCampana, Producto } from './TiendaVista'
import './carta.css'
import './tienda.css'
import './urbana.css'

/**
 * Tienda 3D con diseño "urbana" (ropa urbana y de moda), interactiva:
 * - Arriba, una franja de avisos que corre sola y la portada a pantalla completa (la foto de campaña o, si no hay, las
 *   fotos de los looks) con la barra encima, transparente y en blanco, y al centro abajo la colección, la marca y dos
 *   botones; al bajar, la barra vuelve a ser sólida. Menú lateral con búsqueda, secciones y categorías.
 * - Perchero: las prendas cuelgan de un caño; la elegida pasa adelante, más grande; las demás quedan atrás. Al entrar,
 *   la primera arranca sola y grande y las demás "caen" al perchero. Se elige tocando, con las flechas del teclado o,
 *   en el celular, deslizando (la del centro queda elegida).
 * - Probate el look: una fila de personas de cuerpo entero que se desliza con efecto de velocidad; la del centro queda
 *   destacada y, al costado, sus prendas (cada una abre su ficha con el 3D).
 * - Catálogo con filtros y la misma ficha de producto que la tienda deportiva (3D, "Ver en tu casa", WhatsApp).
 * Las fotos van sobre blanco puro y se funden con el fondo de la página (mix-blend-mode: multiply).
 */
export function TiendaUrbana({ c, inicial }: { c: CartaPublica; inicial?: string | null }) {
  const [abierto, setAbierto] = useState<PlatoPublico | null>(() => c.platos.find((p) => p.id === inicial) ?? null)
  // La ficha abre con la foto de la prenda (y de ahí al 3D), salvo desde "Ver en 3D" del perchero o el link de un producto (QR)
  const [en3D, setEn3D] = useState(() => !!c.platos.find((p) => p.id === inicial))
  const abrir = (p: PlatoPublico, tres = false) => {
    setEn3D(tres)
    setAbierto(p)
  }
  const categorias = useMemo(() => [...new Set(c.platos.map((p) => p.categoria))], [c.platos])
  const [filtro, setFiltro] = useState<string | null>(null)
  const prendas = useMemo(() => c.platos.filter((p) => p.foto).slice(0, 14), [c.platos])
  const looks = useMemo(() => (c.looks ?? []).filter((l) => l.foto), [c.looks])
  const portada = c.campana?.find((e) => e.clave === 'portada' && (e.ancha || e.alta)) ?? null
  const whatsapp = c.whatsapp ? `https://wa.me/${c.whatsapp}` : null
  const estilo = {
    '--u-fondo': c.paleta[0] || '#f4f3ef',
    '--u-acento': c.paleta[2] || '#1f6b3a',
    '--u-tinta': c.paleta[3] || '#121212',
    '--t-acento': c.paleta[2] || '#1f6b3a',
  } as CSSProperties

  // Identidad oscura (fondo casi negro, como Reebs): grano, fotos en blanco y negro con un resplandor del acento y
  // las categorías en bloques grandes
  const oscura = luminancia(c.paleta[0] || '#f4f3ef') < 0.2
  const logo = c.logo ? urlCartas(c.logo) : null
  const logoAncho = useLogoAncho(logo)

  const ir = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  const [busqueda, setBusqueda] = useState('')
  const visibles = useMemo(() => {
    const q = comparable(busqueda.trim())
    return c.platos.filter(
      (p) => (!filtro || p.categoria === filtro) && (!q || comparable(`${p.nombre} ${p.categoria} ${p.descripcion ?? ''}`).includes(q)),
    )
  }, [c.platos, filtro, busqueda])

  // Portada a pantalla completa: la foto de campaña o, si no hay, las de los looks (en el celular, la primera)
  // Sin foto de campaña: las de los looks; si tampoco hay, la foto de su local y, si no, las de la tienda modelo
  // (Drip Store), así la portada siempre tiene una imagen de marca
  const fotosLooks = looks.slice(0, 3).map((l) => l.foto!)
  const fotosPortada = portada ? [] : fotosLooks.length ? fotosLooks : c.fondo ? [c.fondo] : PORTADA_MODELO
  const conPortada = true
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
    <div className={`urbana${oscura ? ' oscura' : ''}`} style={estilo}>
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
            {logo && logoAncho ? (
              // logo de letras (wordmark): va solo, en lugar del nombre
              <img className="urbana-logo-ancho" src={logo} alt={c.titulo ?? ''} />
            ) : (
              <>
                {logo && <img className="urbana-logo" src={logo} alt="" />}
                <span>{c.titulo}</span>
              </>
            )}
          </button>
        </div>
        <nav className="urbana-nav" aria-label="Secciones">
          {prendas.length > 0 && <button onClick={() => ir('coleccion')}>Colección</button>}
          {looks.length > 0 && <button onClick={() => ir('looks')}>Looks</button>}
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
            {logo && !logoAncho && <img className="urbana-portada-logo" src={logo} alt={c.titulo ?? ''} />}
            <p>{c.subtitulo ? `Nueva colección · ${c.subtitulo}` : 'Nueva colección'}</p>
            {logo && logoAncho ? <img className="urbana-portada-marca" src={logo} alt={c.titulo ?? ''} /> : <h2>{c.titulo}</h2>}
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
          <Perchero prendas={prendas} c={c} onAbrir={(p) => abrir(p, true)} />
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

      {looks.length > 0 && <Looks looks={looks} c={c} onAbrir={(p) => abrir(p)} />}

      {oscura && categorias.length > 1 && (
        <BloquesCategorias
          c={c}
          categorias={categorias}
          looks={looks}
          onElegir={(cat) => {
            setFiltro(cat)
            setBusqueda('')
            setTimeout(() => ir('catalogo'), 30)
          }}
        />
      )}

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
            <button key={p.id} className="urbana-tarjeta" onClick={() => abrir(p)}>
              <div className="urbana-tarjeta-img">
                {p.foto ? <FotoTarjeta src={urlCartas(p.foto)} /> : <span>{p.nombre.slice(0, 1)}</span>}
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
        {logo && logoAncho ? <img className="urbana-pie-logo" src={logo} alt={c.titulo ?? ''} /> : <p className="urbana-pie-marca">{c.titulo}</p>}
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
            abrir(p)
          }}
        />
      )}

      {abierto && (
        // La ficha del producto es la de la tienda deportiva (3D, "Ver en tu casa", WhatsApp), con sus estilos
        <div className="tienda3d tienda3d-solo" style={{ '--t-acento': c.paleta[2] || '#1f6b3a' } as CSSProperties}>
          <Producto p={abierto} c={c} onCerrar={() => setAbierto(null)} inicio={en3D ? '3d' : 'foto'} />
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
}: {
  prendas: PlatoPublico[]
  c: CartaPublica
  onAbrir: (p: PlatoPublico) => void
}) {
  const [elegida, setElegida] = useState(0)
  const [intro, setIntro] = useState(() => !sinMovimiento())
  const fila = useRef<HTMLDivElement>(null)
  const p = prendas[Math.min(elegida, prendas.length - 1)]

  // Las prendas con modelo 3D se dibujan en 3D de verdad (three.js, cargado recién acá); sin WebGL, quedan las fotos
  const [motor, setMotor] = useState<Motor3D | null>(null)
  const con3d = prendas.some((x) => x.modelo)
  useEffect(() => {
    if (!con3d) return
    let vivo = true
    import('./perchero3d').then((m) => vivo && setMotor(m.motorPerchero())).catch(() => null)
    return () => {
      vivo = false
    }
  }, [con3d])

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

  // Al pasar de una prenda a otra, las perchas se hamacan hacia donde va el recorrido: más las de al lado, menos las
  // lejanas, y se frenan solas (como al correr la ropa en un perchero de verdad)
  const anterior = useRef(elegida)
  useEffect(() => {
    const desde = anterior.current
    anterior.current = elegida
    if (desde === elegida || sinMovimiento()) return
    const dir = Math.sign(elegida - desde)
    fila.current?.querySelectorAll<HTMLElement>('.urbana-colgante').forEach((el, i) => {
      const d = Math.abs(i - elegida)
      const a = 9 * Math.exp(-d / 2.6) * (i === elegida ? 0.6 : 1)
      if (a < 0.4) return
      el.animate(
        [
          { transform: 'rotate(0deg)' },
          { transform: `rotate(${-dir * a}deg)` },
          { transform: `rotate(${dir * a * 0.55}deg)` },
          { transform: `rotate(${-dir * a * 0.22}deg)` },
          { transform: 'rotate(0deg)' },
        ],
        { duration: 1250, delay: d * 45, easing: 'cubic-bezier(0.3, 0.6, 0.4, 1)' },
      )
    })
  }, [elegida])

  // Deslizando (celular o rueda horizontal): la prenda más cerca del centro queda elegida. Mientras el perchero se
  // centra solo (flechas, toque), no se cuenta
  const alMover = useRef(0)
  const centrando = useRef(0)
  const enScroll = useCallback(() => {
    cancelAnimationFrame(alMover.current)
    alMover.current = requestAnimationFrame(() => {
      const el = fila.current
      if (!el || el.scrollWidth <= el.clientWidth + 4 || Date.now() < centrando.current) return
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
    if (el && item && el.scrollWidth > el.clientWidth + 4) {
      centrando.current = Date.now() + 700
      el.scrollTo({ left: item.offsetLeft + item.offsetWidth / 2 - el.clientWidth / 2, behavior: 'smooth' })
    }
  }

  // Con el mouse, la prenda que se recorre gira de frente (sin mover el perchero); el toque la abre
  const conMouse = useRef(0)
  const alPasar = (i: number) => (e: ReactPointerEvent) => {
    if (e.pointerType !== 'mouse' || i === elegida) return
    clearTimeout(conMouse.current)
    conMouse.current = window.setTimeout(() => setElegida(i), 70)
  }
  useEffect(() => () => clearTimeout(conMouse.current), [])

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
      <div ref={fila} className="urbana-fila" onScroll={enScroll} onPointerLeave={() => clearTimeout(conMouse.current)}>
        {prendas.map((x, i) => (
          <PrendaColgada
            key={x.id}
            x={x}
            i={i}
            elegida={elegida}
            motor={motor}
            onPasar={alPasar(i)}
            onClick={() => {
              if (i === elegida) onAbrir(x)
              else elegir(i)
            }}
          />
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
          <button className="urbana-flecha" onClick={() => elegir(elegida + 1)} disabled={elegida === prendas.length - 1} aria-label="Prenda siguiente">
            <ArrowRight className="size-4" />
          </button>
        </div>
      </div>
    </div>
  )
}

/** Capas de la prenda: la foto de adelante y copias más oscuras detrás, que de perfil le dan el volumen de la tela */
const CAPAS = 12

/**
 * Una prenda del perchero, en 3D: de perfil (como en un perchero de verdad, se ve su costado y su volumen) y, la
 * elegida, girada de frente. La percha de madera va adentro, entre la tela de adelante y la de atrás. Si la foto trae
 * fondo (todavía no se le sacó), cuelga como una foto enmarcada de un gancho, entera, en lugar de recortarla mal.
 */
function PrendaColgada({
  x,
  i,
  elegida,
  motor,
  onClick,
  onPasar,
}: {
  x: PlatoPublico
  i: number
  elegida: number
  motor: Motor3D | null
  onClick: () => void
  onPasar: (e: ReactPointerEvent) => void
}) {
  const src = urlCartas(x.foto!)
  const a = useFoto(src)
  const lado = Math.sign(i - elegida)

  // En 3D (si tiene modelo): el modelo con su percha de madera, en su lienzo; la foto queda hasta que carga
  const lienzo = useRef<HTMLCanvasElement>(null)
  const prenda3d = useRef<Prenda3D | null>(null)
  const [en3d, setEn3d] = useState(false)
  const cuelga = comoCuelga(x)
  const modelo = x.modelo
  useEffect(() => {
    if (!motor || !modelo || !lienzo.current) return
    const h = motor.agregar(lienzo.current, urlCartas(modelo), cuelga, () => setEn3d(true))
    prenda3d.current = h
    return () => {
      h.quitar()
      prenda3d.current = null
      setEn3d(false)
    }
  }, [motor, modelo, cuelga])
  useEffect(() => {
    prenda3d.current?.objetivo(((lado * -74) / 180) * Math.PI, i === elegida)
  }, [lado, i, elegida, motor, modelo, cuelga])

  const conFondo = !en3d && a !== null && !a.limpia
  const tipo: Cuelga = conFondo ? 'gancho' : comoCuelga(x)
  const foto = a ? (a.limpia && a.url) || src : null
  return (
    <button
      className={`urbana-prenda ${tipo}${conFondo ? ' enmarcada' : ''}${i === elegida ? ' elegida' : ''}${en3d ? ' en-3d' : ''}`}
      style={{ '--i': Math.abs(i - elegida), '--n': i, '--lado': lado } as CSSProperties}
      onClick={onClick}
      onPointerMove={onPasar}
      aria-label={i === elegida ? `Ver ${x.nombre}` : `Elegir ${x.nombre}`}
      aria-pressed={i === elegida}
    >
      <span className="urbana-colgante">
        {/* el gancho queda siempre de frente sobre el caño; la madera gira con la prenda, por dentro */}
        <Percha tipo={tipo} parte="gancho" />
        {x.modelo && motor && <canvas ref={lienzo} className="urbana-modelo3d" aria-hidden="true" />}
        <span className="urbana-capas">
          <Percha tipo={tipo} parte="cuerpo" />
          <span className="urbana-prenda-img">
            {foto ? (
              <>
                {!conFondo &&
                  Array.from({ length: CAPAS - 1 }, (_, k) => (
                    <img key={k} className="urbana-capa" style={{ '--k': CAPAS - 1 - k } as CSSProperties} src={foto} alt="" draggable={false} />
                  ))}
                <img className="urbana-frente" src={foto} alt="" draggable={false} />
              </>
            ) : (
              <span className="urbana-prenda-espera" />
            )}
          </span>
        </span>
      </span>
    </button>
  )
}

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
function Percha({ tipo, parte }: { tipo: Cuelga; parte: 'gancho' | 'cuerpo' }) {
  const gancho = 'M60 25 L60 16 C60 11.5 67.5 12 67.5 6.5 C67.5 1.6 61.5 0.2 57.6 2.2 C54.8 3.7 54.4 6.4 55.8 8.2'
  return (
    <svg className={`urbana-percha ${parte}`} viewBox="0 0 120 64" aria-hidden="true">
      <defs>
        <linearGradient id="percha-madera" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#d9ad78" />
          <stop offset="0.35" stopColor="#a8703c" />
          <stop offset="0.75" stopColor="#7a4a22" />
          <stop offset="1" stopColor="#4e2c12" />
        </linearGradient>
        <linearGradient id="percha-metal" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#5b6068" />
          <stop offset="0.45" stopColor="#f4f6f8" />
          <stop offset="1" stopColor="#7d838b" />
        </linearGradient>
      </defs>
      {parte === 'cuerpo' && tipo !== 'gancho' && (
        // en la prenda de arriba los brazos van más cortos: quedan adentro de los hombros; por el cuello se ve la madera
        <g transform={tipo === 'arriba' ? 'translate(60 0) scale(0.68 1) translate(-60 0)' : undefined}>
          {/* brazos curvos de madera, más gruesos al centro */}
          <path
            d="M60 22.5 C49 23.5 30 33 9 45.5 C5.5 47.6 4.6 51.2 7.6 52.4 C10 53.3 12.5 51.9 15.5 50.2 C33 40.4 50 30.8 60 30.6 C70 30.8 87 40.4 104.5 50.2 C107.5 51.9 110 53.3 112.4 52.4 C115.4 51.2 114.5 47.6 111 45.5 C90 33 71 23.5 60 22.5 Z"
            fill="url(#percha-madera)"
          />
          {/* brillo del barniz y veta de la madera */}
          <path d="M60 23.6 C49.5 24.6 31 34 10.5 46" fill="none" stroke="#f3d2a4" strokeWidth="1" strokeLinecap="round" opacity="0.85" />
          <path d="M60 23.6 C70.5 24.6 89 34 109.5 46" fill="none" stroke="#f3d2a4" strokeWidth="0.7" strokeLinecap="round" opacity="0.55" />
          <path d="M22 41.5 C34 34.5 46 28.6 56 27.6 M64 27.6 C74 28.6 86 34.5 98 41.5" fill="none" stroke="#5a3417" strokeWidth="0.45" opacity="0.5" />
          {/* travesaño para pantalones */}
          <path d="M9.5 51.5 L9.5 58 L110.5 58 L110.5 51.5" fill="none" stroke="url(#percha-metal)" strokeWidth="2.4" strokeLinejoin="round" />
          <rect x="56.5" y="21" width="7" height="4.6" rx="1.4" fill="url(#percha-metal)" />
        </g>
      )}
      {parte === 'gancho' && tipo === 'gancho' && <path d="M60 25 C60 31 66 31 66 35 C66 40 58 40 58 36" fill="none" stroke="#4a4e55" strokeWidth="2.6" strokeLinecap="round" />}
      {parte === 'gancho' && (
        <>
          <path d={gancho} fill="none" stroke="#3f434a" strokeWidth="2.8" strokeLinecap="round" />
          <path d={gancho} fill="none" stroke="#eef0f3" strokeWidth="1" strokeLinecap="round" />
        </>
      )}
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

/**
 * Cómo viene cada foto: limpia (fondo transparente, o blanco parejo que se vuelve transparente) o con fondo (una pared,
 * un piso: se deja entera). Nunca se borra un fondo con textura: se come la prenda. Se analiza una sola vez por foto.
 */
type FotoAnalizada = { url: string | null; limpia: boolean }
const analizadas = new Map<string, Promise<FotoAnalizada>>()

function analizarFoto(src: string): Promise<FotoAnalizada> {
  let p = analizadas.get(src)
  if (!p) {
    p = new Promise<FotoAnalizada>((ok) => {
      const img = new Image()
      img.crossOrigin = 'anonymous'
      img.onload = () => {
        try {
          ok(recortarFoto(img))
        } catch {
          ok({ url: null, limpia: false }) // sin permiso para leerla: queda tal cual
        }
      }
      img.onerror = () => ok({ url: null, limpia: false })
      img.src = src
    })
    analizadas.set(src, p)
  }
  return p
}

function useFoto(src: string | null): FotoAnalizada | null {
  const [a, setA] = useState<FotoAnalizada | null>(null)
  useEffect(() => {
    let vivo = true
    setA(null)
    if (src) analizarFoto(src).then((x) => vivo && setA(x))
    return () => {
      vivo = false
    }
  }, [src])
  return a
}

function recortarFoto(img: HTMLImageElement): FotoAnalizada {
  const W = img.naturalWidth
  const H = img.naturalHeight
  if (!W || !H) return { url: null, limpia: false }
  const k = Math.min(1, 1000 / Math.max(W, H))
  const w = Math.max(1, Math.round(W * k))
  const h = Math.max(1, Math.round(H * k))
  const lienzo = document.createElement('canvas')
  lienzo.width = w
  lienzo.height = h
  const cx = lienzo.getContext('2d', { willReadFrequently: true })!
  cx.drawImage(img, 0, 0, w, h)
  const datos = cx.getImageData(0, 0, w, h)
  const d = datos.data
  const borde: number[] = []
  for (let x = 0; x < w; x++) borde.push(x, (h - 1) * w + x)
  for (let y = 1; y < h - 1; y++) borde.push(y * w, y * w + w - 1)

  // 1) Ya viene transparente (el recorte del hub con OpenAI): solo se recorta justo
  const transparentes = borde.filter((p) => d[p * 4 + 3] < 16).length
  if (transparentes > borde.length * 0.6) return { url: recortarPorAlfa(lienzo, d, w, h), limpia: true }

  // 2) Fondo blanco (o casi) y parejo: se vuelve transparente rellenando desde los bordes, con tolerancia chica.
  // Cuenta la mayoría del borde (la prenda puede tocar algún lado, como un pantalón largo)
  const claros = borde.filter((p) => {
    const i = p * 4
    const mn = Math.min(d[i], d[i + 1], d[i + 2])
    return mn >= 232 && Math.max(d[i], d[i + 1], d[i + 2]) - mn <= 12
  })
  if (claros.length < borde.length * 0.6) return { url: null, limpia: false }
  let r = 0
  let g = 0
  let b = 0
  for (const p of claros) {
    r += d[p * 4]
    g += d[p * 4 + 1]
    b += d[p * 4 + 2]
  }
  r /= claros.length
  g /= claros.length
  b /= claros.length
  let desvio = 0
  for (const p of claros) desvio += Math.abs(d[p * 4] - r) + Math.abs(d[p * 4 + 1] - g) + Math.abs(d[p * 4 + 2] - b)
  desvio /= claros.length * 3
  if (desvio > 6) return { url: null, limpia: false }

  const tol = 14
  const dist = (i: number) => (Math.abs(d[i] - r) + Math.abs(d[i + 1] - g) + Math.abs(d[i + 2] - b)) / 3
  const fuera = new Uint8Array(w * h)
  const cola = new Int32Array(w * h)
  let ini = 0
  let fin = 0
  for (const p of borde)
    if (!fuera[p] && dist(p * 4) < tol) {
      fuera[p] = 1
      cola[fin++] = p
    }
  while (ini < fin) {
    const p = cola[ini++]
    const x = p % w
    for (const v of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w])
      if (v >= 0 && v < w * h && !fuera[v] && dist(v * 4) < tol) {
        fuera[v] = 1
        cola[fin++] = v
      }
  }
  if (fin < w * h * 0.05 || fin > w * h * 0.96) return { url: null, limpia: false }
  for (let p = 0; p < w * h; p++) {
    const i = p * 4
    if (fuera[p]) {
      d[i + 3] = 0
      continue
    }
    // borde suave: lo que toca el fondo y se le parece queda semitransparente
    const x = p % w
    const toca = (x > 0 && fuera[p - 1]) || (x < w - 1 && fuera[p + 1]) || (p >= w && fuera[p - w]) || (p < w * h - w && fuera[p + w])
    if (toca) d[i + 3] = Math.round(255 * Math.min(1, Math.max(0.3, dist(i) / (tol * 2.5))))
  }
  cx.putImageData(datos, 0, 0)
  return { url: recortarPorAlfa(lienzo, d, w, h), limpia: true }
}

/** Recorta justo lo que se ve (arriba sin margen, para que toque la percha) */
function recortarPorAlfa(lienzo: HTMLCanvasElement, d: Uint8ClampedArray, w: number, h: number): string {
  let x0 = w
  let y0 = h
  let x1 = -1
  let y1 = -1
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (d[(y * w + x) * 4 + 3] > 24) {
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        if (y > y1) y1 = y
      }
  if (x1 < 0) return lienzo.toDataURL('image/png')
  const c = document.createElement('canvas')
  c.width = x1 - x0 + 1
  c.height = y1 - y0 + 1
  c.getContext('2d')!.drawImage(lienzo, x0, y0, c.width, c.height, 0, 0, c.width, c.height)
  return c.toDataURL('image/png')
}

/** La foto de una tarjeta del catálogo: sin fondo, al centro; con fondo, ocupando la tarjeta entera */
function FotoTarjeta({ src }: { src: string }) {
  const a = useFoto(src)
  const limpia = !!a?.limpia
  return <img className={limpia ? 'limpia' : 'con-fondo'} src={(limpia && a?.url) || src} alt="" loading="lazy" draggable={false} />
}

/** Bloques grandes por categoría (identidad oscura): la foto en blanco y negro con grano, un resplandor del acento y
 * el nombre en blanco; el primero alto a la izquierda y los demás apilados. Llevan al catálogo filtrado. */
function BloquesCategorias({
  c,
  categorias,
  looks,
  onElegir,
}: {
  c: CartaPublica
  categorias: string[]
  looks: LookTienda[]
  onElegir: (cat: string) => void
}) {
  // como en su web: tres bloques (uno alto y dos apilados); el resto de las categorías está en los filtros del catálogo
  // cada bloque con una foto distinta: un look que lleve una prenda de la categoría, si no otro look que no se usó,
  // si no la del local y, al final, la prenda
  const usadas = new Set<string>()
  const bloques = categorias.slice(0, 3).map((cat) => {
    const prendas = c.platos.filter((p) => p.categoria === cat)
    const libres = looks.filter((l) => l.foto && !usadas.has(l.foto))
    const look = libres.find((l) => l.productos?.some((id) => prendas.some((p) => p.id === id))) ?? libres[0]
    const local = !look && c.fondo && !usadas.has(c.fondo) ? c.fondo : null
    const foto = look?.foto ?? local ?? prendas.find((p) => p.foto)?.foto ?? null
    if (foto) usadas.add(foto)
    return { cat, foto, producto: !look && !local }
  })
  return (
    <section className={`urbana-categorias n${bloques.length}`} aria-label="Categorías">
      {bloques.map((b, i) => (
        <button key={b.cat} className={`urbana-categoria${i === 0 ? ' grande' : ''}${b.producto ? ' producto' : ''}`} onClick={() => onElegir(b.cat)}>
          {b.foto && (b.producto ? <FotoTarjeta src={urlCartas(b.foto)} /> : <img src={urlCartas(b.foto)} alt="" loading="lazy" />)}
          <span className="urbana-categoria-luz" style={{ '--x': `${[30, 70, 45, 60, 35][i]}%`, '--y': `${[60, 30, 55, 40, 65][i]}%` } as CSSProperties} />
          <span className="urbana-categoria-nombre">{b.cat}</span>
        </button>
      ))}
    </section>
  )
}

/** ¿El logo es de letras (ancho)? Así va solo, en lugar del nombre, en vez de en un círculo */
function useLogoAncho(src: string | null) {
  const [ancho, setAncho] = useState(() => !!src && /\.svg(\?|$)/i.test(src))
  useEffect(() => {
    if (!src) return
    const img = new Image()
    img.onload = () => img.naturalWidth && img.naturalHeight && setAncho(img.naturalWidth / img.naturalHeight > 1.8)
    img.src = src
  }, [src])
  return ancho
}

function luminancia(hex: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return 1
  const n = parseInt(m[1], 16)
  return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255
}

/** Portada de reserva: las fotos de la tienda modelo (Drip Store) */
const PORTADA_MODELO = ['/material/tienda-drip/look-sastrero.jpg', '/material/tienda-drip/look-tapado.jpg', '/material/tienda-drip/look-puffer.jpg']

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
