import { useEffect, useMemo, useState } from 'react'
import type { ContenidoDemo, MaterialDemo, TextoInmuebles, UnidadDemo } from '../../types/db'
import { Medio, plata, Titulo } from './piezas'

/** Con 1, la etiqueta en singular ("dormitorios" → "dormitorio", "baños" → "baño", "camere" → "camera") */
const uno = (etiqueta: string, n: number) => (n === 1 ? etiqueta.replace(/(es|s|e|i)$/i, (m) => (m.toLowerCase() === 'e' ? 'a' : m.toLowerCase() === 'i' ? 'o' : '')) : etiqueta)

/**
 * Módulos de las variantes del servicio de landings premium:
 *   Unidades (inmobiliaria): disponibilidad con filtros, ficha con plano y plan de pago (simulado), visita.
 *   Avance (inmobiliaria): avance de obra por etapas.
 *   Obras (arquitectura): las obras del estudio.
 */

type Foto = (path: string | null | undefined, i: number | null | undefined) => MaterialDemo | null
type VideoDe = (m: MaterialDemo | null) => string | null

/** Etiquetas de reserva por si la demo no las trae (las de antes de las variantes) */
const BASE: Record<string, Record<TextoInmuebles, string>> = {
  es: {
    disponible: 'Disponible', reservada: 'Reservada', vendida: 'Vendida', dormitorios: 'dorm.', banos: 'baños', superficie: 'Cubierta',
    exterior: 'Exterior', piso: 'Piso', ver_detalle: 'Ver unidad', agendar_visita: 'Agendar visita', todas: 'Todas',
    solo_disponibles: 'Solo disponibles', plan_de_pago: 'Plan de pago', anticipo: 'Anticipo', cuotas: 'cuotas', cuota: 'cuota', entrega: 'Entrega',
  },
  it: {
    disponible: 'Disponibile', reservada: 'Riservata', vendida: 'Venduta', dormitorios: 'camere', banos: 'bagni', superficie: 'Superficie',
    exterior: 'Esterno', piso: 'Piano', ver_detalle: "Vedi l'unità", agendar_visita: 'Prenota una visita', todas: 'Tutte',
    solo_disponibles: 'Solo disponibili', plan_de_pago: 'Piano di pagamento', anticipo: 'Anticipo', cuotas: 'rate', cuota: 'rata', entrega: 'Consegna',
  },
  en: {
    disponible: 'Available', reservada: 'Reserved', vendida: 'Sold', dormitorios: 'bed', banos: 'bath', superficie: 'Interior',
    exterior: 'Outdoor', piso: 'Floor', ver_detalle: 'View unit', agendar_visita: 'Book a visit', todas: 'All',
    solo_disponibles: 'Available only', plan_de_pago: 'Payment plan', anticipo: 'Down payment', cuotas: 'installments', cuota: 'installment', entrega: 'Completion',
  },
  pt: {
    disponible: 'Disponível', reservada: 'Reservada', vendida: 'Vendida', dormitorios: 'quartos', banos: 'banheiros', superficie: 'Área',
    exterior: 'Externa', piso: 'Andar', ver_detalle: 'Ver unidade', agendar_visita: 'Agendar visita', todas: 'Todas',
    solo_disponibles: 'Só disponíveis', plan_de_pago: 'Plano de pagamento', anticipo: 'Entrada', cuotas: 'parcelas', cuota: 'parcela', entrega: 'Entrega',
  },
}
export function textosInmuebles(c: ContenidoDemo): Record<TextoInmuebles, string> {
  const base = BASE[c.idioma] ?? BASE.en
  return Object.fromEntries(Object.entries(base).map(([k, v]) => [k, c.textos[k as TextoInmuebles] || v])) as Record<TextoInmuebles, string>
}

const m2 = (n: number, idioma: string) => `${new Intl.NumberFormat(idioma).format(n)} m²`

// ---------------------------------------------------------------------------
// Unidades
// ---------------------------------------------------------------------------
export function Unidades({ c, n, foto, videoDe }: { c: ContenidoDemo; n: string; foto: Foto; videoDe: VideoDe }) {
  const u = c.unidades!
  const t = textosInmuebles(c)
  const [dorm, setDorm] = useState<number | null>(null)
  const [soloDisp, setSoloDisp] = useState(false)
  const [abierta, setAbierta] = useState<UnidadDemo | null>(null)
  const tipos = useMemo(() => [...new Set(u.items.map((x) => x.dormitorios))].sort((a, b) => a - b), [u.items])
  const lista = u.items.filter((x) => (dorm == null || x.dormitorios === dorm) && (!soloDisp || x.estado === 'disponible'))
  const disponibles = u.items.filter((x) => x.estado === 'disponible').length
  const precio = (x: UnidadDemo) => (x.precio > 0 ? plata(x.precio, u.moneda, c.idioma) : c.textos.consultar)

  return (
    <section className="demo-bloque" id="unidades">
      <div className="demo-ancho">
        <Titulo n={n} titulo={u.titulo} texto={u.texto} />
        <div className="demo-filtros">
          <div className="demo-segmentado">
            <button className={dorm == null ? 'elegido' : ''} onClick={() => setDorm(null)}>
              {t.todas}
            </button>
            {tipos.length > 1 &&
              tipos.map((d) => (
                <button key={d} className={dorm === d ? 'elegido' : ''} onClick={() => setDorm(d)}>
                  {d === 0 ? 'Studio' : `${d} ${uno(t.dormitorios, d)}`}
                </button>
              ))}
          </div>
          <label className="demo-interruptor">
            <input type="checkbox" checked={soloDisp} onChange={(e) => setSoloDisp(e.target.checked)} />
            <span>
              {t.solo_disponibles} · {disponibles}/{u.items.length}
            </span>
          </label>
        </div>
        <div className="demo-unidades">
          {lista.map((x) => {
            const m = foto(x.path, x.indice) ?? foto(x.plano_path, x.plano)
            return (
              <button key={x.nombre} type="button" className={`demo-unidad ${x.estado}`} onClick={() => setAbierta(x)}>
                <figure>
                  {m ? <Medio m={m} video={videoDe(m)} alt={x.nombre} /> : <span className="demo-unidad-vacia">{x.tipologia}</span>}
                  <span className={`demo-estado ${x.estado}`}>{t[x.estado]}</span>
                </figure>
                <div className="demo-unidad-texto">
                  <h3>{x.nombre}</h3>
                  <small>
                    {x.tipologia}
                    {x.piso ? ` · ${t.piso} ${x.piso}` : ''}
                  </small>
                  <p className="demo-unidad-datos">
                    <span>{m2(x.superficie + (x.exterior || 0), c.idioma)}</span>
                    <span>
                      {x.dormitorios} {uno(t.dormitorios, x.dormitorios)}
                    </span>
                    <span>
                      {x.banos} {uno(t.banos, x.banos)}
                    </span>
                  </p>
                  <b className="demo-unidad-precio">{x.estado === 'vendida' ? t.vendida : precio(x)}</b>
                </div>
              </button>
            )
          })}
        </div>
        {u.financiacion.texto && <p className="demo-financiacion">{u.financiacion.texto}</p>}
      </div>
      {abierta && <FichaUnidad c={c} x={abierta} foto={foto} videoDe={videoDe} onCerrar={() => setAbierta(null)} />}
    </section>
  )
}

function FichaUnidad({ c, x, foto, videoDe, onCerrar }: { c: ContenidoDemo; x: UnidadDemo; foto: Foto; videoDe: VideoDe; onCerrar: () => void }) {
  const u = c.unidades!
  const t = textosInmuebles(c)
  const imagen = foto(x.path, x.indice)
  const plano = foto(x.plano_path, x.plano)
  const [vista, setVista] = useState<'imagen' | 'plano'>(plano && !imagen ? 'plano' : 'imagen')
  const f = u.financiacion
  const [anticipo, setAnticipo] = useState(Math.min(100, Math.max(10, Math.round(f.anticipo_pct || 30))))
  const [cuotas, setCuotas] = useState(f.cuotas)
  const conPlan = x.precio > 0 && f.cuotas > 0 && x.estado !== 'vendida'
  const $ = (n: number) => plata(n, u.moneda, c.idioma)
  const opcionesCuotas = [...new Set([12, 24, f.cuotas, 36, 48].filter((n) => n > 0 && n <= Math.max(f.cuotas, 12)))].sort((a, b) => a - b)

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && onCerrar()
    addEventListener('keydown', tecla)
    const antes = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      removeEventListener('keydown', tecla)
      document.body.style.overflow = antes
    }
  }, [onCerrar])

  const ir = (ancla: string) => {
    onCerrar()
    setTimeout(() => document.getElementById(ancla)?.scrollIntoView({ behavior: 'smooth' }), 50)
  }
  const mostrar = vista === 'plano' ? plano : imagen

  return (
    <div className="demo-ficha-fondo" onClick={onCerrar}>
      <div className="demo-ficha" role="dialog" aria-modal="true" aria-label={x.nombre} onClick={(e) => e.stopPropagation()}>
        <button type="button" className="demo-ficha-cerrar" onClick={onCerrar} aria-label="×">
          ×
        </button>
        <div className="demo-ficha-medio">
          {mostrar ? (
            <figure className={vista === 'plano' ? 'plano' : undefined}>
              <Medio m={mostrar} video={vista === 'plano' ? null : videoDe(mostrar)} alt={x.nombre} />
            </figure>
          ) : (
            <span className="demo-unidad-vacia">{x.tipologia}</span>
          )}
          {imagen && plano && (
            <div className="demo-segmentado demo-ficha-vistas">
              <button className={vista === 'imagen' ? 'elegido' : ''} onClick={() => setVista('imagen')}>
                {x.nombre}
              </button>
              <button className={vista === 'plano' ? 'elegido' : ''} onClick={() => setVista('plano')}>
                {c.idioma === 'it' ? 'Pianta' : c.idioma === 'en' ? 'Floor plan' : c.idioma === 'pt' ? 'Planta' : 'Plano'}
              </button>
            </div>
          )}
        </div>
        <div className="demo-ficha-texto">
          <span className={`demo-estado ${x.estado}`}>{t[x.estado]}</span>
          <h3>{x.nombre}</h3>
          <p className="demo-ficha-tipo">{x.tipologia}</p>
          <dl className="demo-ficha-datos">
            <dt>{t.superficie}</dt>
            <dd>{m2(x.superficie, c.idioma)}</dd>
            {x.exterior > 0 && (
              <>
                <dt>{t.exterior}</dt>
                <dd>{m2(x.exterior, c.idioma)}</dd>
              </>
            )}
            <dt>{t.dormitorios}</dt>
            <dd>{x.dormitorios}</dd>
            <dt>{t.banos}</dt>
            <dd>{x.banos}</dd>
            {x.piso && (
              <>
                <dt>{t.piso}</dt>
                <dd>{x.piso}</dd>
              </>
            )}
            {x.orientacion && (
              <>
                <dt>↗</dt>
                <dd>{x.orientacion}</dd>
              </>
            )}
          </dl>
          <p className="demo-ficha-precio">{x.estado === 'vendida' ? t.vendida : x.precio > 0 ? $(x.precio) : c.textos.consultar}</p>

          {conPlan && (
            <div className="demo-plan">
              <p className="demo-etiqueta">{t.plan_de_pago}</p>
              <label>
                <span>
                  {t.anticipo} {anticipo}%
                </span>
                <input type="range" min={10} max={100} step={5} value={anticipo} onChange={(e) => setAnticipo(Number(e.target.value))} />
              </label>
              {anticipo < 100 && (
                <div className="demo-segmentado">
                  {opcionesCuotas.map((nn) => (
                    <button key={nn} className={nn === cuotas ? 'elegido' : ''} onClick={() => setCuotas(nn)}>
                      {nn} {t.cuotas}
                    </button>
                  ))}
                </div>
              )}
              <div className="demo-plan-total">
                <span>
                  {t.anticipo}
                  <b>{$(Math.round((x.precio * anticipo) / 100))}</b>
                </span>
                {anticipo < 100 && (
                  <span>
                    {cuotas} × {t.cuota}
                    <b>{$(Math.round((x.precio * (100 - anticipo)) / 100 / cuotas))}</b>
                  </span>
                )}
              </div>
            </div>
          )}

          <div className="demo-acciones">
            {x.estado !== 'vendida' && (
              <button type="button" className="demo-boton" onClick={() => ir(c.reservas ? 'reservas' : 'contacto')}>
                {t.agendar_visita}
              </button>
            )}
            <button type="button" className="demo-boton demo-boton-borde" onClick={() => ir('contacto')}>
              {c.textos.consultar}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Avance de obra
// ---------------------------------------------------------------------------
export function Avance({ c, n }: { c: ContenidoDemo; n: string }) {
  const a = c.avance!
  const t = textosInmuebles(c)
  const total = a.etapas.length ? Math.round(a.etapas.reduce((s, e) => s + Math.min(100, Math.max(0, e.porcentaje)), 0) / a.etapas.length) : 0
  return (
    <section className="demo-bloque" id="avance">
      <div className="demo-ancho">
        <Titulo n={n} titulo={a.titulo} texto={a.texto} />
        <div className="demo-avance">
          <div className="demo-avance-total">
            <b>{total}%</b>
            {a.entrega && (
              <span>
                {t.entrega} · {a.entrega}
              </span>
            )}
          </div>
          <ol>
            {a.etapas.map((e) => (
              <li key={e.nombre} className={e.estado}>
                <div className="demo-avance-fila">
                  <b>{e.nombre}</b>
                  <small>{e.fecha}</small>
                </div>
                <div className="demo-barra">
                  <span style={{ width: `${Math.min(100, Math.max(0, e.porcentaje))}%` }} />
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  )
}

// ---------------------------------------------------------------------------
// Obras del estudio
// ---------------------------------------------------------------------------
export function Obras({ c, n, foto, videoDe }: { c: ContenidoDemo; n: string; foto: Foto; videoDe: VideoDe }) {
  const o = c.obras!
  return (
    <section className="demo-bloque" id="obras">
      <div className="demo-ancho">
        <Titulo n={n} titulo={o.titulo} texto={o.texto} />
        <div className="demo-obras">
          {o.items.map((x) => {
            const m = foto(x.path, x.indice)
            return (
              <article key={x.nombre} className="demo-obra">
                <figure>{m ? <Medio m={m} video={videoDe(m)} alt={x.nombre} /> : <span className="demo-unidad-vacia">{x.nombre.slice(0, 1)}</span>}</figure>
                <p className="demo-obra-meta">{[x.tipo, x.lugar, x.anio].filter(Boolean).join(' · ')}</p>
                <h3>{x.nombre}</h3>
                {x.texto && <p>{x.texto}</p>}
              </article>
            )
          })}
        </div>
      </div>
    </section>
  )
}
