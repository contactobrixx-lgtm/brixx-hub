import { useEffect, useMemo, useRef, useState } from 'react'
import type { ContenidoDemo, EscenasDemo, MaterialDemo } from '../../types/db'
import { urlDemos } from './useDemos'
import { plata } from './piezas'
import { diaCompleto, diasReserva, horaLibre, turnosOcupados } from './disponibilidad'

/** Lo que manda la barra de reserva de la portada al módulo de reservas (lo prellena) */
export interface PedidoReserva {
  dia: number
  durac: number
  personas: number
  /** Hora elegida en el calendario de la barra (si se eligió) */
  hora?: number | null
}
export const EVENTO_RESERVA = 'demo-reservar'

const reducido = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

interface EscenaLista {
  grande: string
  titulo: string
  texto: string
  m: MaterialDemo
  video: string | null
}

/**
 * Portada con escenas: el fondo a todo el ancho cambia de escena (foto o video del material) con un título gigante
 * translúcido, niebla abajo que se funde con la página y, a la derecha, las escenas en círculos; la elegida va más
 * grande, con órbitas y una línea a su título y texto. Cambia sola cada 7 s (salvo movimiento reducido o con el
 * mouse encima). Abajo, la barra de reserva flotante.
 */
export function HeroEscenas({
  c,
  escenas,
  material,
  videoDe,
}: {
  c: ContenidoDemo
  escenas: EscenasDemo
  material: MaterialDemo[]
  videoDe: (m: MaterialDemo | null) => string | null
}) {
  const lista = useMemo<EscenaLista[]>(
    () =>
      escenas.items.flatMap((e) => {
        const m = material.find((x) => x.path === e.path)
        return m ? [{ ...e, m, video: videoDe(m) }] : []
      }),
    [escenas.items, material, videoDe],
  )
  const [activa, setActiva] = useState(0)
  const [quieta, setQuieta] = useState(false)
  const videos = useRef<(HTMLVideoElement | null)[]>([])

  useEffect(() => {
    if (quieta || lista.length < 2 || reducido()) return
    const t = window.setTimeout(() => setActiva((a) => (a + 1) % lista.length), 7000)
    return () => window.clearTimeout(t)
  }, [activa, quieta, lista.length])

  // Solo se reproduce el video de la escena que se ve
  useEffect(() => {
    videos.current.forEach((v, i) => {
      if (!v) return
      if (i === activa) void v.play().catch(() => {})
      else v.pause()
    })
  }, [activa])

  if (!lista.length) return null
  const e = lista[activa]

  return (
    <section className="demo-escenas" id="inicio" onMouseEnter={() => setQuieta(true)} onMouseLeave={() => setQuieta(false)}>
      <div className="demo-escenas-fondos" aria-hidden>
        {lista.map((x, i) =>
          x.video ? (
            <video
              key={x.m.path}
              ref={(el) => {
                videos.current[i] = el
              }}
              className={i === activa ? 'activa' : ''}
              src={urlDemos(x.video)}
              poster={urlDemos(x.m.path)}
              muted
              loop
              playsInline
              preload={i === 0 ? 'auto' : 'metadata'}
              autoPlay={i === 0}
            />
          ) : (
            <img key={x.m.path} className={i === activa ? 'activa' : ''} src={urlDemos(x.m.path)} alt="" />
          ),
        )}
      </div>
      <div className="demo-escenas-niebla" aria-hidden>
        <i />
        <i />
        <i />
      </div>

      <div className="demo-ancho demo-escenas-capa">
        <div className="demo-escenas-titulo">
          <h1 key={`t-${activa}`} className="demo-escenas-grande">
            {e.grande}
          </h1>
          <p className="demo-escenas-eslogan">{c.marca.eslogan}</p>
        </div>

        <div className="demo-escenas-orbita">
          <div key={`c-${activa}`} className="demo-escenas-leyenda">
            <b>{e.titulo}</b>
            <span>{e.texto}</span>
          </div>
          <span className="demo-escenas-linea" aria-hidden />
          <div className="demo-escenas-circulos">
            {lista.map((x, i) => (
              <button
                key={x.m.path}
                type="button"
                className={i === activa ? 'activa' : ''}
                onClick={() => setActiva(i)}
                aria-label={x.titulo}
                aria-pressed={i === activa}
              >
                <img src={urlDemos(x.m.path)} alt="" />
              </button>
            ))}
          </div>
        </div>
      </div>

      {c.reservas && <BarraReserva c={c} lugar={escenas.lugar} />}
    </section>
  )
}

/** Barra blanca flotante: dónde, qué día, cuánto tiempo y cuántos; el botón lleva a reservas con todo elegido */
function BarraReserva({ c, lugar }: { c: ContenidoDemo; lugar: string }) {
  const r = c.reservas!
  const t = c.textos
  const lugares = c.mapa?.lugares ?? []
  const dias = useMemo(diasReserva, [])
  const duraciones = r.duraciones.length ? r.duraciones : [1]
  const [donde, setDonde] = useState(Math.max(0, lugares.findIndex((l) => l.estado === 'ahora')))
  const [durac, setDurac] = useState(duraciones[Math.min(1, duraciones.length - 1)])
  // El primer día con algún turno libre
  const [dia, setDia] = useState(() => Math.max(0, dias.findIndex((d) => !diaCompleto(d, r.desde, r.hasta, durac))))
  const [hora, setHora] = useState<number | null>(null)
  const [calendario, setCalendario] = useState(false)
  const [personas, setPersonas] = useState(Math.min(2, Math.max(1, r.capacidad)))
  const fecha = (d: Date) => d.toLocaleDateString(c.idioma, { weekday: 'short', day: 'numeric', month: 'short' })
  const horas = (n: number) => `${n} ${n === 1 ? t.hora : t.horas}`

  const ir = () => {
    window.dispatchEvent(new CustomEvent<PedidoReserva>(EVENTO_RESERVA, { detail: { dia, durac, personas, hora } }))
    document.getElementById('reservas')?.scrollIntoView({ behavior: reducido() ? 'auto' : 'smooth' })
  }

  return (
    <div className="demo-ancho demo-rbarra">
      <div className="demo-rbarra-fila">
        {lugares.length > 0 && (
          <Campo etiqueta={lugar} valor={lugares[donde]?.nombre ?? ''} icono="📍">
            <select value={donde} onChange={(e) => setDonde(Number(e.target.value))} aria-label={lugar}>
              {lugares.map((l, i) => (
                <option key={l.nombre} value={i}>
                  {l.nombre} · {l.fechas}
                </option>
              ))}
            </select>
          </Campo>
        )}
        <button
          type="button"
          className={`demo-rbarra-campo${calendario ? ' abierto' : ''}`}
          onClick={() => setCalendario((x) => !x)}
          aria-expanded={calendario}
          aria-label={t.elegir_dia}
        >
          <span className="demo-rbarra-icono" aria-hidden>
            🗓
          </span>
          <span className="demo-rbarra-texto">
            <b>{t.elegir_dia}</b>
            <small>
              {fecha(dias[dia])}
              {hora != null ? ` · ${hora}:00` : ''}
            </small>
          </span>
        </button>
        <Campo etiqueta={t.cuanto_tiempo} valor={horas(durac)} icono="⏱">
          <select
            value={durac}
            onChange={(e) => {
              const d = Number(e.target.value)
              setDurac(d)
              // Si con la nueva duración la hora elegida ya no entra, se saca
              if (hora != null && !horaLibre(hora, d, turnosOcupados(dias[dia], r.desde, r.hasta), r.hasta)) setHora(null)
            }}
            aria-label={t.cuanto_tiempo}
          >
            {duraciones.map((d) => (
              <option key={d} value={d}>
                {horas(d)}
              </option>
            ))}
          </select>
        </Campo>
        <Campo etiqueta={t.personas} valor={String(personas)} icono="👥">
          <select value={personas} onChange={(e) => setPersonas(Number(e.target.value))} aria-label={t.personas}>
            {Array.from({ length: Math.max(1, r.capacidad) }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </Campo>
        <button type="button" className="demo-rbarra-ir" onClick={ir} aria-label={t.reservar}>
          <span>{t.reservar}</span>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
            <path d="M8 5l8 7-8 7z" fill="currentColor" />
          </svg>
        </button>
      </div>
      {calendario && (
        <Calendario
          c={c}
          dias={dias}
          dia={dia}
          hora={hora}
          durac={durac}
          elegirDia={(i) => (setDia(i), setHora(null))}
          elegirHora={(h) => (setHora(h), setCalendario(false))}
          cerrar={() => setCalendario(false)}
        />
      )}
    </div>
  )
}

/**
 * Mini calendario de la barra: los días completos van en gris y no se eligen; los que tienen algún turno libre, en
 * blanco. Elegido el día, abajo sus horarios: libres en blanco, tomados en gris.
 */
function Calendario({
  c,
  dias,
  dia,
  hora,
  durac,
  elegirDia,
  elegirHora,
  cerrar,
}: {
  c: ContenidoDemo
  dias: Date[]
  dia: number
  hora: number | null
  durac: number
  elegirDia: (i: number) => void
  elegirHora: (h: number) => void
  cerrar: () => void
}) {
  const r = c.reservas!
  const t = c.textos
  const caja = useRef<HTMLDivElement>(null)
  const meses = useMemo(() => {
    const vistos: Date[] = []
    for (const d of dias) if (!vistos.some((m) => m.getMonth() === d.getMonth() && m.getFullYear() === d.getFullYear())) vistos.push(new Date(d.getFullYear(), d.getMonth(), 1))
    return vistos
  }, [dias])
  const [mes, setMes] = useState(() => Math.max(0, meses.findIndex((m) => m.getMonth() === dias[dia].getMonth())))
  const m = meses[mes]

  useEffect(() => {
    const fuera = (e: PointerEvent) => {
      const el = caja.current
      if (el && !el.contains(e.target as Node) && !(e.target as HTMLElement).closest?.('.demo-rbarra-campo.abierto')) cerrar()
    }
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && cerrar()
    document.addEventListener('pointerdown', fuera)
    document.addEventListener('keydown', tecla)
    return () => {
      document.removeEventListener('pointerdown', fuera)
      document.removeEventListener('keydown', tecla)
    }
  }, [cerrar])

  // Semana desde el lunes
  const inicio = (m.getDay() + 6) % 7
  const largo = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate()
  const semana = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(c.idioma, { weekday: 'narrow' }))
  const indice = (n: number) => dias.findIndex((d) => d.getMonth() === m.getMonth() && d.getDate() === n)
  const ocupados = turnosOcupados(dias[dia], r.desde, r.hasta)

  return (
    <div ref={caja} className="demo-cal" role="dialog" aria-label={t.elegir_dia}>
      <div className="demo-cal-cabeza">
        <button type="button" onClick={() => setMes(mes - 1)} disabled={mes === 0} aria-label="‹">
          ‹
        </button>
        <b>{m.toLocaleDateString(c.idioma, { month: 'long', year: 'numeric' })}</b>
        <button type="button" onClick={() => setMes(mes + 1)} disabled={mes >= meses.length - 1} aria-label="›">
          ›
        </button>
      </div>
      <div className="demo-cal-grilla">
        {semana.map((s, i) => (
          <span key={i} className="demo-cal-sem">
            {s}
          </span>
        ))}
        {Array.from({ length: inicio }, (_, i) => (
          <span key={`v${i}`} />
        ))}
        {Array.from({ length: largo }, (_, k) => {
          const n = k + 1
          const i = indice(n)
          const fuera = i < 0
          const lleno = !fuera && diaCompleto(dias[i], r.desde, r.hasta, durac)
          return (
            <button
              key={n}
              type="button"
              disabled={fuera || lleno}
              className={fuera ? 'fuera' : lleno ? 'lleno' : i === dia ? 'elegido' : 'libre'}
              onClick={() => elegirDia(i)}
              title={lleno ? t.ocupado : undefined}
            >
              {n}
            </button>
          )
        })}
      </div>
      <p className="demo-cal-etiqueta">{t.a_que_hora}</p>
      <div className="demo-cal-horas">
        {Array.from({ length: Math.max(0, r.hasta - r.desde) }, (_, k) => r.desde + k).map((h) => {
          const ok = horaLibre(h, durac, ocupados, r.hasta)
          return (
            <button key={h} type="button" disabled={!ok} className={hora === h ? 'elegido' : ok ? 'libre' : 'lleno'} onClick={() => elegirHora(h)}>
              {h}:00
            </button>
          )
        })}
      </div>
    </div>
  )
}

function Campo({ etiqueta, valor, icono, children }: { etiqueta: string; valor: string; icono: string; children: React.ReactNode }) {
  return (
    <label className="demo-rbarra-campo">
      <span className="demo-rbarra-icono" aria-hidden>
        {icono}
      </span>
      <span className="demo-rbarra-texto">
        <b>{etiqueta}</b>
        <small>{valor}</small>
      </span>
      {children}
    </label>
  )
}

/** Las paradas del mapa como tarjetas con foto: estado, fechas, precio, nombre y lugar; llevan al mapa */
export function Tappe({ c, escenas, material }: { c: ContenidoDemo; escenas: EscenasDemo; material: MaterialDemo[] }) {
  const lugares = c.mapa?.lugares ?? []
  const [guardadas, setGuardadas] = useState<Set<number>>(new Set())
  if (!lugares.length) return null
  const fotos = escenas.tappe_fotos.length ? escenas.tappe_fotos : escenas.items.map((e) => e.path)
  const foto = (i: number) => {
    const p = fotos[i % Math.max(1, fotos.length)]
    return material.find((m) => m.path === p)?.path ?? p
  }
  const estado = { ahora: c.textos.ahora, proximo: c.textos.proximo, pronto: c.textos.pronto }
  const precio = c.reservas
    ? `${plata(c.reservas.precio, c.reservas.moneda, c.idioma)} / ${c.textos.hora}`
    : null

  return (
    <section className="demo-tappe">
      <div className="demo-ancho">
        <div className="demo-tappe-cabeza">
          <h2>{escenas.tappe_titulo}</h2>
          {c.mapa && (
            <a href="#mapa" className="demo-tappe-ver">
              {c.textos.ver_mapa}
            </a>
          )}
        </div>
        <div className="demo-tappe-grilla">
          {lugares.map((l, i) => (
            <a key={l.nombre} href="#mapa" className={`demo-tappa ${l.estado}`}>
              {foto(i) && <img src={urlDemos(foto(i))} alt="" loading="lazy" />}
              <span className="demo-tappa-chip">{l.estado === 'ahora' && precio ? precio : l.fechas}</span>
              <button
                type="button"
                className={`demo-tappa-cuore${guardadas.has(i) ? ' si' : ''}`}
                aria-label="♥"
                onClick={(e) => {
                  e.preventDefault()
                  setGuardadas((s) => {
                    const n = new Set(s)
                    if (n.has(i)) n.delete(i)
                    else n.add(i)
                    return n
                  })
                }}
              >
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden>
                  <path d="M12 21s-8-5.2-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.8-8 11-8 11z" />
                </svg>
              </button>
              <span className="demo-tappa-pie">
                <em>● {estado[l.estado]}</em>
                <b>{l.nombre}</b>
                <small>{l.detalle}</small>
              </span>
            </a>
          ))}
        </div>
      </div>
    </section>
  )
}
