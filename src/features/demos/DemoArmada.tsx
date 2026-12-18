import { Fragment, lazy, Suspense, useEffect, useMemo, useState, type CSSProperties } from 'react'
import { videosVisibles, type ContenidoDemo, type EstiloDemo, type MaterialDemo, type VideoDemo } from '../../types/db'
import { urlDemos } from './useDemos'
import { Medio, plata, Titulo } from './piezas'
import { Avance, Obras, Unidades } from './Inmuebles'
import { ChatDemo } from './ChatDemo'
import { Recorrido } from './Recorrido'
import { EVENTO_RESERVA, HeroEscenas, Tappe, type PedidoReserva } from './Escenas'
import './demo.css'

// El mapa (MapLibre) pesa: se carga solo si la demo tiene mapa
const MapaDemo = lazy(() => import('./MapaDemo'))

/**
 * Dibuja una demo armada por Claude (ContenidoDemo) con el diseño fijo de brixx: aviso de demo, encabezado,
 * portada con fondo dibujado según el rubro, mapa, reservas con pago de mentira, catálogo, pasos,
 * preguntas y contacto. Todo en el idioma y con los colores de la demo. Lo usa /d/:token.
 */
export function DemoArmada({ c, material = [], videos: todos = [] }: { c: ContenidoDemo; material?: MaterialDemo[]; videos?: VideoDemo[] }) {
  // De los videos comparados (varios proveedores) se ve uno solo: el elegido o, mientras tanto, el primero listo
  const videos = videosVisibles(todos)
  const estilo = {
    '--d-primario': c.paleta.primario,
    '--d-acento': c.paleta.acento,
    '--d-fondo': c.paleta.fondo,
    '--d-texto': c.paleta.texto,
  } as CSSProperties
  const anclas = [
    c.obras?.items.length && { id: 'obras', label: c.obras.titulo },
    c.unidades?.items.length && { id: 'unidades', label: c.unidades.titulo },
    c.avance?.etapas.length && { id: 'avance', label: c.avance.titulo },
    c.chat?.conversaciones.length && { id: 'chat', label: c.chat.titulo },
    c.mapa && { id: 'mapa', label: c.mapa.titulo },
    c.reservas && { id: 'reservas', label: c.reservas.titulo },
    c.catalogo && { id: 'catalogo', label: c.catalogo.titulo },
    { id: 'pasos', label: c.pasos.titulo },
  ].filter(Boolean) as { id: string; label: string }[]
  const destino = c.reservas ? '#reservas' : c.catalogo ? '#catalogo' : c.chat?.conversaciones.length ? '#chat' : '#contacto'

  // Material del cliente (0039/0040): fotos y videos elegidos por Claude y videos 3D listos
  const foto = (path: string | null | undefined, i: number | null | undefined) =>
    path !== undefined ? (material.find((m) => m.path === path) ?? null) : i != null && material[i] ? material[i] : null
  /** El video de un material: el que subió el cliente o uno 3D hecho con IA a partir de esa foto */
  const videoDe = (m: MaterialDemo | null) =>
    m ? (m.video ?? videos.find((v) => v.estado === 'listo' && v.path && v.imagen === m.path)?.path ?? null) : null
  const galeria = (c.galeria ?? []).flatMap((g) => {
    const m = foto(g.path, g.indice)
    return m ? [{ ...g, m }] : []
  })
  const secciones = (c.secciones ?? []).map((x) => ({ ...x, m: foto(x.path, x.indice) }))
  const portada = foto(c.portada_path, c.portada) ?? galeria[0]?.m ?? null
  const vertical = (m: MaterialDemo | null) => !!m && (m.alto ?? 0) > (m.ancho ?? 0) * 1.1
  // Portada vertical (fotos o videos de celular): portada partida, con el texto a un lado y las piezas al otro
  const partida = vertical(portada)
  const segunda = partida
    ? [...secciones.map((x) => x.m), ...galeria.map((g) => g.m), ...material].find((m) => m && m.path !== portada!.path && vertical(m)) ?? null
    : null
  const videoPortada = videoDe(portada) ?? (portada ? null : (videos.find((v) => v.estado === 'listo' && v.path)?.path ?? null))
  const fotosCine = [portada, ...galeria.map((g) => g.m), ...secciones.map((x) => x.m)]
    .filter((m, i, a): m is MaterialDemo => !!m && a.findIndex((x) => x?.path === m.path) === i)
    .slice(0, 5)
  const usados = new Set([portada?.path, segunda?.path, ...galeria.map((g) => g.m.path), ...secciones.map((x) => x.m?.path)])
  const videosSueltos = videos.filter((v) => v.estado === 'listo' && v.path && !usados.has(v.imagen) && v.path !== videoPortada)
  const ahora = c.mapa?.lugares.find((l) => l.estado === 'ahora')
  if (galeria.length) anclas.unshift({ id: 'galeria', label: c.galeria_titulo || c.titulo })
  // Portada con escenas (opcional): necesita al menos una escena con su foto en el material
  const escenas = c.escenas?.items.some((e) => material.some((m) => m.path === e.path)) ? c.escenas : null
  let n = 0
  const numero = () => String(++n).padStart(2, '0')

  return (
    <div className={`demo${escenas ? ' con-escenas' : ''}`} style={estilo} lang={c.idioma}>
      <div className="demo-aviso">{c.textos.aviso_demo}</div>
      <header className="demo-cabecera">
        <div className="demo-ancho demo-cabecera-fila">
          <a href="#inicio" className="demo-marca">
            <span className="demo-logo" aria-hidden>
              {c.marca.nombre.slice(0, 1)}
            </span>
            {c.marca.nombre}
          </a>
          <nav className="demo-menu">
            {(escenas
              ? // Con escenas, el encabezado va sutil: sin lo que ya hace el botón ni los pasos (frases, no secciones)
                anclas.filter((a) => `#${a.id}` !== destino && a.id !== 'pasos').slice(0, 3)
              : anclas.slice(0, 5)
            ).map((a) => (
              <a key={a.id} href={`#${a.id}`}>
                {a.label}
              </a>
            ))}
          </nav>
          <a className="demo-boton" href={destino}>
            {c.hero.boton_principal}
          </a>
        </div>
      </header>

      {escenas ? (
        <>
          <HeroEscenas c={c} escenas={escenas} material={material} videoDe={videoDe} />
          <Tappe c={c} escenas={escenas} material={material} />
        </>
      ) : partida ? (
        <section className="demo-hero-partida" id="inicio">
          <div className="demo-ancho demo-hero-partida-fila">
            <div className="demo-hero-partida-texto">
              <p className="demo-eslogan">{c.marca.eslogan}</p>
              <h1>{c.hero.titulo}</h1>
              <p className="demo-sub">{c.hero.subtitulo}</p>
              <div className="demo-acciones">
                <a className="demo-boton" href={destino}>
                  {c.hero.boton_principal}
                </a>
                <a className="demo-boton demo-boton-claro" href={c.mapa ? '#mapa' : '#pasos'}>
                  {c.hero.boton_secundario}
                </a>
              </div>
              <div className="demo-pastillas">
                {c.hero.pastillas.map((x) => (
                  <span key={x}>{x}</span>
                ))}
              </div>
            </div>
            <div className={`demo-hero-piezas${segunda ? ' dos' : ''}`}>
              {[portada!, segunda].filter((m): m is MaterialDemo => !!m).map((m) => (
                <figure key={m.path}>
                  <Medio m={m} video={videoDe(m)} />
                </figure>
              ))}
              {ahora && (
                <div className="demo-hero-ahora">
                  <span>● {c.textos.ahora}</span>
                  <b>{ahora.nombre}</b>
                  <small>{ahora.detalle}</small>
                </div>
              )}
            </div>
          </div>
        </section>
      ) : (
        <section className={`demo-hero${videoPortada || fotosCine.length ? ' demo-hero-real' : ''}`} id="inicio">
          {videoPortada ? (
            <video className="demo-hero-media" src={urlDemos(videoPortada)} poster={portada ? urlDemos(portada.path) : undefined} autoPlay muted loop playsInline />
          ) : fotosCine.length ? (
            <Cine fotos={fotosCine} />
          ) : (
            <ArteHero estilo={c.estilo} />
          )}
          <div className="demo-ancho demo-hero-texto">
            <p className="demo-eslogan">{c.marca.eslogan}</p>
            <h1>{c.hero.titulo}</h1>
            <p className="demo-sub">{c.hero.subtitulo}</p>
            <div className="demo-pastillas">
              {c.hero.pastillas.map((x) => (
                <span key={x}>{x}</span>
              ))}
            </div>
            <div className="demo-acciones">
              <a className="demo-boton" href={destino}>
                {c.hero.boton_principal}
              </a>
              <a className="demo-boton demo-boton-claro" href={c.mapa ? '#mapa' : '#pasos'}>
                {c.hero.boton_secundario}
              </a>
            </div>
          </div>
        </section>
      )}

      {!!c.numeros?.length && (
        <div className="demo-numeros">
          <div className="demo-ancho">
            {c.numeros.map((x) => (
              <div key={x.etiqueta}>
                <b>{x.valor}</b>
                <span>{x.etiqueta}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {secciones.map((x, i) => {
        // "Del dibujo a la obra": una sección con recorrido avanza con el scroll
        const pasos = (x.recorrido?.pasos ?? []).flatMap((pp) => {
          const m = material.find((mm) => mm.path === pp.path)
          return m ? [{ ...pp, m, video: videoDe(m) }] : []
        })
        if (pasos.length >= 2)
          return (
            <Recorrido
              key={x.titulo}
              n={numero()}
              titulo={x.titulo}
              texto={x.texto}
              pasos={pasos}
              etiquetas={x.etiquetas}
              color={c.paleta.acento}
              paradas={c.mapa?.lugares ?? []}
              estados={{ ahora: c.textos.ahora, proximo: c.textos.proximo, pronto: c.textos.pronto }}
            />
          )
        return (
        <section key={x.titulo} className={`demo-bloque demo-seccion${i % 2 ? ' invertida' : ''}${x.m ? '' : ' sin-medio'}`}>
          <div className="demo-ancho demo-seccion-fila">
            {x.m && (
              <figure className={vertical(x.m) ? 'vertical' : undefined}>
                <Medio m={x.m} video={videoDe(x.m)} />
              </figure>
            )}
            <div className="demo-seccion-texto">
              <Titulo n={numero()} titulo={x.titulo} texto={x.texto} />
              {x.puntos.length > 0 && (
                <ol className="demo-puntos">
                  {x.puntos.map((pt, k) => (
                    <li key={pt.titulo}>
                      <span>{String(k + 1).padStart(2, '0')}</span>
                      <div>
                        <b>{pt.titulo}</b>
                        <p>{pt.texto}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
              {x.etiquetas.length > 0 && (
                <div className="demo-etiquetas">
                  {x.etiquetas.map((e) => (
                    <span key={e}>{e}</span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
        )
      })}

      {!!c.obras?.items.length && <Obras c={c} n={numero()} foto={foto} videoDe={videoDe} />}
      {!!c.unidades?.items.length && <Unidades c={c} n={numero()} foto={foto} videoDe={videoDe} />}

      {(galeria.length > 0 || videosSueltos.length > 0) && (
        <section className="demo-bloque" id="galeria">
          <div className="demo-ancho">
            <Titulo n={numero()} titulo={c.galeria_titulo || c.titulo} />
            <div className={`demo-galeria${galeria.length + videosSueltos.length <= 3 ? ' pocas' : ''}`}>
              {galeria.map((g) => (
                <figure key={g.m.path} className={vertical(g.m) ? 'vertical' : undefined}>
                  <Medio m={g.m} video={videoDe(g.m)} alt={g.titulo} />
                  <figcaption>
                    <b>{g.titulo}</b>
                    {g.texto && <span>{g.texto}</span>}
                  </figcaption>
                </figure>
              ))}
              {videosSueltos.map((v) => (
                <figure key={v.id}>
                  <video src={urlDemos(v.path!)} poster={urlDemos(v.imagen)} autoPlay muted loop playsInline />
                </figure>
              ))}
            </div>
          </div>
        </section>
      )}

      {!!c.avance?.etapas.length && <Avance c={c} n={numero()} />}

      {!!c.chat?.conversaciones.length && (
        <section className="demo-bloque" id="chat">
          <div className="demo-ancho">
            <Titulo n={numero()} titulo={c.chat.titulo} texto={c.chat.texto} />
            <ChatDemo chat={c.chat} />
          </div>
        </section>
      )}

      {c.mapa && (
        <section className="demo-bloque" id="mapa">
          <div className="demo-ancho">
            <Titulo n={numero()} titulo={c.mapa.titulo} texto={c.mapa.texto} />
            <Suspense fallback={<div className="demo-mapa-cargando" />}>
              <MapaDemo lugares={c.mapa.lugares} textos={c.textos} estilo={c.estilo} />
            </Suspense>
          </div>
        </section>
      )}

      {c.reservas && (
        <section className="demo-bloque" id="reservas">
          <div className="demo-ancho">
            <Titulo n={numero()} titulo={c.reservas.titulo} texto={c.reservas.texto} />
            <Reservas c={c} />
          </div>
        </section>
      )}

      {c.catalogo && (
        <section className="demo-bloque" id="catalogo">
          <div className="demo-ancho">
            <Titulo n={numero()} titulo={c.catalogo.titulo} texto={c.catalogo.texto} />
            <div className="demo-catalogo">
              {c.catalogo.categorias.map((cat) => (
                <div key={cat.nombre} className="demo-tarjeta">
                  <h3>{cat.nombre}</h3>
                  <ul>
                    {cat.items.map((it) => (
                      <li key={it.nombre}>
                        <span>
                          <b>{it.nombre}</b>
                          {it.descripcion && <small>{it.descripcion}</small>}
                        </span>
                        <em>{it.precio != null ? plata(it.precio, c.catalogo!.moneda, c.idioma) : c.textos.consultar}</em>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="demo-bloque" id="pasos">
        <div className="demo-ancho">
          <Titulo n={numero()} titulo={c.pasos.titulo} />
          <div className="demo-pasos">
            {c.pasos.items.map((p, i) => (
              <div key={p.titulo} className="demo-tarjeta">
                <span className="demo-numero">{i + 1}</span>
                <h3>{p.titulo}</h3>
                <p>{p.texto}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="demo-bloque">
        <div className="demo-ancho demo-angosto">
          <Titulo n={numero()} titulo={c.preguntas.titulo} />
          {c.preguntas.items.map((q) => (
            <details key={q.pregunta} className="demo-pregunta">
              <summary>{q.pregunta}</summary>
              <p>{q.respuesta}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="demo-bloque demo-contacto" id="contacto">
        <div className="demo-ancho demo-angosto">
          <h2>{c.contacto.titulo}</h2>
          <p>{c.contacto.texto}</p>
          <a className="demo-boton" href="#inicio">
            {c.contacto.boton}
          </a>
        </div>
      </section>

      <footer className="demo-pie">
        <div className="demo-ancho">
          <b>{c.marca.nombre}</b> · {c.marca.eslogan} <span>· brixx</span>
        </div>
      </footer>
    </div>
  )
}

/**
 * Efecto "cine" (gratis, en código): las fotos del cliente con un movimiento lento de cámara (acercarse y desplazarse,
 * cada una en otra dirección) y fundido entre una y otra. Es la alternativa al video 3D con IA.
 */
function Cine({ fotos }: { fotos: MaterialDemo[] }) {
  const [actual, setActual] = useState(0)
  useEffect(() => {
    if (fotos.length < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = setInterval(() => setActual((a) => (a + 1) % fotos.length), 7000)
    return () => clearInterval(t)
  }, [fotos.length])
  return (
    <div className="demo-cine" aria-hidden>
      {fotos.map((f, i) => (
        <img key={f.path} src={urlDemos(f.path)} alt="" className={`mov-${i % 4}${i === actual ? ' activa' : ''}`} />
      ))}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Reservas: día y hora → personas y extras → pago → confirmación (nada se cobra ni se guarda)
// ---------------------------------------------------------------------------
function Reservas({ c }: { c: ContenidoDemo }) {
  const r = c.reservas!
  const t = c.textos
  const idioma = c.idioma
  const dias = useMemo(() => {
    const hoy = new Date()
    hoy.setHours(0, 0, 0, 0)
    return Array.from({ length: 14 }, (_, i) => new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + i))
  }, [])
  const duraciones = r.duraciones.length ? r.duraciones : [1]
  const [paso, setPaso] = useState(1)
  const [dia, setDia] = useState(0)
  const [durac, setDurac] = useState(duraciones[Math.min(1, duraciones.length - 1)])
  const [hora, setHora] = useState<number | null>(null)
  const [personas, setPersonas] = useState(Math.min(2, Math.max(1, r.capacidad)))
  const [extras, setExtras] = useState<Set<number>>(new Set())
  const [metodo, setMetodo] = useState(0)
  const [pagando, setPagando] = useState(false)
  const [codigo, setCodigo] = useState('')

  // La barra de la portada con escenas manda el día, el tiempo y las personas ya elegidos
  useEffect(() => {
    const elegir = (e: Event) => {
      const p = (e as CustomEvent<PedidoReserva>).detail
      if (!p) return
      setDia(Math.max(0, Math.min(13, p.dia)))
      if ((r.duraciones.length ? r.duraciones : [1]).includes(p.durac)) setDurac(p.durac)
      setPersonas(Math.max(1, Math.min(r.capacidad, p.personas)))
      setHora(null)
      setPaso(1)
    }
    window.addEventListener(EVENTO_RESERVA, elegir)
    return () => window.removeEventListener(EVENTO_RESERVA, elegir)
  }, [r.duraciones, r.capacidad])

  const fecha = dias[dia]
  // Turnos ya tomados de ejemplo: siempre los mismos para el mismo día
  const ocupados = useMemo(() => {
    const s = new Set<number>()
    const semilla = fecha.getDate() * 7 + fecha.getMonth() * 13
    const rango = Math.max(1, r.hasta - r.desde)
    for (let i = 0; i < 3; i++) s.add(r.desde + ((semilla * (i + 3)) % rango))
    return s
  }, [fecha, r.desde, r.hasta])
  const libre = (h: number) => {
    for (let k = 0; k < durac; k++) if (h + k >= r.hasta || ocupados.has(h + k)) return false
    return true
  }
  const base = r.precio * durac * (r.precio_por === 'persona' ? personas : 1)
  const sumaExtras = r.extras.reduce((s, e, i) => s + (extras.has(i) ? e.precio * (e.por_persona ? personas : 1) : 0), 0)
  const total = base + sumaExtras
  const $ = (n: number) => plata(n, r.moneda, idioma)
  const fechaLarga = fecha.toLocaleDateString(idioma, { weekday: 'long', day: 'numeric', month: 'long' })
  const pasos = [t.elegir_dia, t.personas, t.metodo_pago, t.confirmado]
  const metodos = r.metodos_pago.length ? r.metodos_pago : [t.tarjeta]

  const pagar = () => {
    setPagando(true)
    setTimeout(() => {
      setCodigo(`${c.marca.nombre.replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase() || 'BX'}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`)
      setPagando(false)
      setPaso(4)
    }, 1300)
  }

  return (
    <div className="demo-reserva">
      <div className="demo-reserva-cuerpo">
        <div className="demo-pasos-barra">
          {pasos.map((p, i) => (
            <span key={p} className={i + 1 < paso ? 'hecho' : i + 1 === paso ? 'actual' : ''}>
              {i + 1 < paso ? '✓ ' : ''}
              {p}
            </span>
          ))}
        </div>

        {paso === 1 && (
          <>
            <p className="demo-etiqueta">{t.elegir_dia}</p>
            <div className="demo-dias">
              {dias.map((d, i) => (
                <button key={i} className={i === dia ? 'elegido' : ''} onClick={() => (setDia(i), setHora(null))}>
                  <small>{d.toLocaleDateString(idioma, { weekday: 'short' })}</small>
                  <b>{d.getDate()}</b>
                  <small>{d.toLocaleDateString(idioma, { month: 'short' })}</small>
                </button>
              ))}
            </div>
            {duraciones.length > 1 && (
              <>
                <p className="demo-etiqueta">{t.cuanto_tiempo}</p>
                <div className="demo-segmentado">
                  {duraciones.map((n) => (
                    <button key={n} className={n === durac ? 'elegido' : ''} onClick={() => (setDurac(n), setHora(null))}>
                      {n} {n === 1 ? t.hora : t.horas}
                    </button>
                  ))}
                </div>
              </>
            )}
            <p className="demo-etiqueta">{t.a_que_hora}</p>
            <div className="demo-horas">
              {r.preparacion && (
                <button disabled className="preparacion" title={r.preparacion.explicacion}>
                  {r.desde - 1}:00<small>{r.preparacion.etiqueta}</small>
                </button>
              )}
              {Array.from({ length: Math.max(0, r.hasta - r.desde) }, (_, k) => r.desde + k).map((h) => {
                const ok = libre(h)
                return (
                  <button key={h} disabled={!ok} className={hora === h ? 'elegido' : ''} onClick={() => setHora(h)}>
                    {h}:00<small>{ok ? `${t.hasta} ${h + durac}:00` : t.ocupado}</small>
                  </button>
                )
              })}
            </div>
            <div className="demo-navegacion">
              <span />
              <button className="demo-boton" disabled={hora == null} onClick={() => setPaso(2)}>
                {t.continuar}
              </button>
            </div>
          </>
        )}

        {paso === 2 && (
          <>
            <p className="demo-etiqueta">
              {t.personas} <small>(max {r.capacidad})</small>
            </p>
            <div className="demo-contador">
              <button onClick={() => setPersonas(Math.max(1, personas - 1))} aria-label="−">−</button>
              <b>{personas}</b>
              <button onClick={() => setPersonas(Math.min(r.capacidad, personas + 1))} aria-label="+">+</button>
            </div>
            {r.extras.length > 0 && (
              <>
                <p className="demo-etiqueta">{t.extras}</p>
                <div className="demo-extras">
                  {r.extras.map((e, i) => (
                    <label key={e.nombre}>
                      <input
                        type="checkbox"
                        checked={extras.has(i)}
                        onChange={() => {
                          const s = new Set(extras)
                          if (s.has(i)) s.delete(i)
                          else s.add(i)
                          setExtras(s)
                        }}
                      />
                      <span>
                        {e.nombre}
                        <small>
                          {e.detalle} · {$(e.precio)}
                          {e.por_persona ? ` ${t.por_persona}` : ''}
                        </small>
                      </span>
                    </label>
                  ))}
                </div>
              </>
            )}
            <div className="demo-navegacion">
              <button className="demo-boton demo-boton-borde" onClick={() => setPaso(1)}>
                {t.atras}
              </button>
              <button className="demo-boton" onClick={() => (total === 0 ? pagar() : setPaso(3))}>
                {t.continuar}
              </button>
            </div>
          </>
        )}

        {paso === 3 && (
          <>
            <label className="demo-campo">
              {t.telefono}
              <input inputMode="tel" autoComplete="off" placeholder="+00 000 000 0000" />
            </label>
            <p className="demo-etiqueta">{t.metodo_pago}</p>
            <div className="demo-metodos">
              {metodos.map((m, i) => (
                <button key={m} className={i === metodo ? 'elegido' : ''} onClick={() => setMetodo(i)}>
                  {m}
                </button>
              ))}
            </div>
            {metodo === 0 && (
              <>
                <label className="demo-campo">
                  {t.numero_tarjeta}
                  <input inputMode="numeric" autoComplete="off" placeholder="4242 4242 4242 4242" maxLength={19} />
                </label>
                <label className="demo-campo">
                  {t.vencimiento}
                  <input inputMode="numeric" autoComplete="off" placeholder="MM/AA" maxLength={5} />
                </label>
              </>
            )}
            <div className="demo-navegacion">
              <button className="demo-boton demo-boton-borde" onClick={() => setPaso(2)}>
                {t.atras}
              </button>
              <button className="demo-boton" disabled={pagando} onClick={pagar}>
                {pagando ? t.procesando : `${t.pagar} ${$(total)}`}
              </button>
            </div>
            <p className="demo-nota">🔒 {t.aviso_demo}</p>
          </>
        )}

        {paso === 4 && (
          <div className="demo-confirmacion">
            <div className="demo-tilde">✓</div>
            <h3>{t.confirmado}</h3>
            <p className="demo-fecha">
              {fechaLarga} · {hora}:00–{(hora ?? 0) + durac}:00
            </p>
            <div className="demo-codigo">{codigo}</div>
            <p className="demo-etiqueta">{t.que_sigue}</p>
            <ul className="demo-despues">
              {r.despues.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
            {r.mensaje_whatsapp && (
              <div className="demo-whatsapp">
                <p>{r.mensaje_whatsapp}</p>
                <small>{c.marca.nombre} ✓✓</small>
              </div>
            )}
            <button className="demo-boton" onClick={() => (setPaso(1), setHora(null))}>
              {t.nueva_reserva}
            </button>
          </div>
        )}
      </div>

      <aside className="demo-resumen">
        <h3>{t.tu_reserva}</h3>
        <dl>
          <dt>{t.elegir_dia}</dt>
          <dd>
            {fecha.toLocaleDateString(idioma, { weekday: 'short', day: 'numeric', month: 'short' })}
            {hora != null && `, ${hora}:00–${hora + durac}:00`}
          </dd>
          <dt>{t.personas}</dt>
          <dd>{personas}</dd>
          <dt>
            {durac} {durac === 1 ? t.hora : t.horas}
          </dt>
          <dd>{$(base)}</dd>
          {r.extras.map((e, i) =>
            extras.has(i) ? (
              <Fragment key={e.nombre}>
                <dt>{e.nombre}</dt>
                <dd>{$(e.precio * (e.por_persona ? personas : 1))}</dd>
              </Fragment>
            ) : null,
          )}
        </dl>
        <div className="demo-total">
          <span>{t.total}</span>
          <b>{$(total)}</b>
        </div>
      </aside>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Fondo dibujado de la portada según el rubro (SVG liviano con un movimiento lento)
// ---------------------------------------------------------------------------
function ArteHero({ estilo }: { estilo: EstiloDemo }) {
  return (
    <svg className={`demo-arte demo-arte-${estilo}`} viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <defs>
        <linearGradient id="cielo" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--d-cielo-1)" />
          <stop offset="1" stopColor="var(--d-cielo-2)" />
        </linearGradient>
      </defs>
      <rect width="1600" height="900" fill="url(#cielo)" />
      {(estilo === 'montana' || estilo === 'mar' || estilo === 'natural') && <circle className="demo-sol" cx="1180" cy="240" r="64" />}
      {estilo === 'montana' && (
        <>
          <path className="capa-3" d="M0 560 L180 380 L300 470 L470 260 L620 430 L760 330 L930 500 L1100 300 L1260 450 L1420 340 L1600 480 L1600 900 L0 900Z" />
          <path className="nieve" d="M470 260 L420 320 L455 310 L480 330 L510 300 L530 312Z M1100 300 L1060 350 L1090 342 L1115 360 L1140 336Z" />
          <path className="capa-2" d="M0 650 L220 500 L380 600 L560 470 L760 620 L980 480 L1180 610 L1380 500 L1600 620 L1600 900 L0 900Z" />
          <path className="capa-1" d="M0 760 Q400 660 800 740 T1600 720 L1600 900 L0 900Z" />
          <g className="nubes">
            <ellipse cx="300" cy="200" rx="120" ry="26" />
            <ellipse cx="900" cy="150" rx="160" ry="30" />
          </g>
        </>
      )}
      {estilo === 'mar' && (
        <>
          <path className="capa-3" d="M0 560 Q400 520 800 560 T1600 560 L1600 900 L0 900Z" />
          <path className="ola ola-1" d="M-200 640 Q0 600 200 640 T600 640 T1000 640 T1400 640 T1800 640 L1800 900 L-200 900Z" />
          <path className="ola ola-2" d="M-200 720 Q0 680 200 720 T600 720 T1000 720 T1400 720 T1800 720 L1800 900 L-200 900Z" />
          <path className="capa-1" d="M0 820 Q800 760 1600 830 L1600 900 L0 900Z" />
        </>
      )}
      {estilo === 'ciudad' && (
        <>
          <g className="capa-3">
            {[0, 120, 260, 380, 520, 640, 800, 920, 1060, 1200, 1340, 1460].map((x, i) => (
              <rect key={x} x={x} y={420 + ((i * 53) % 160)} width={110} height={500} />
            ))}
          </g>
          <g className="capa-2">
            {[60, 230, 430, 600, 760, 990, 1160, 1390].map((x, i) => (
              <rect key={x} x={x} y={520 + ((i * 71) % 120)} width={140} height={400} />
            ))}
          </g>
          <g className="ventanas">
            {Array.from({ length: 40 }, (_, i) => (
              <rect key={i} x={80 + ((i * 137) % 1440)} y={560 + ((i * 59) % 260)} width={14} height={18} />
            ))}
          </g>
        </>
      )}
      {(estilo === 'natural' || estilo === 'calido' || estilo === 'minimal') && (
        <>
          <circle className="mancha mancha-1" cx="300" cy="700" r="320" />
          <circle className="mancha mancha-2" cx="1300" cy="300" r="260" />
          {estilo === 'natural' && (
            <>
              <path className="capa-2" d="M0 700 Q300 600 600 680 T1200 660 T1600 700 L1600 900 L0 900Z" />
              <path className="capa-1" d="M0 800 Q400 720 800 790 T1600 780 L1600 900 L0 900Z" />
            </>
          )}
        </>
      )}
    </svg>
  )
}
