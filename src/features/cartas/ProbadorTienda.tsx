import { useEffect, useMemo, useRef, useState } from 'react'
import { Ruler } from 'lucide-react'
import type { CartaPublica, PlatoPublico } from '../../types/db'
import { precioCarta, urlCartas } from './useCartas'
import type { Ajuste, Cuerpo, EstadoZona, Probador } from './probador'

/**
 * Probador de la tienda urbana: el cliente pone su altura, pecho, cintura y cadera, elige prenda y talle, y ve la
 * prenda (su modelo 3D, el de "Ver en 3D") puesta en un maniquí con sus medidas (`probador.ts`, three.js cargado recién
 * cuando la sección se acerca). Dice cómo le queda en cada zona, qué largo tiene y qué talle le recomendamos; "Ver
 * ajuste" pinta cada zona según cómo queda.
 */

const TALLES = ['S', 'M', 'L', 'XL']
const CUERPO: Cuerpo = { altura: 175, pecho: 96, cintura: 82, cadera: 98 }
const MEDIDAS: { clave: keyof Cuerpo; nombre: string; min: number; max: number }[] = [
  { clave: 'altura', nombre: 'Altura', min: 150, max: 200 },
  { clave: 'pecho', nombre: 'Pecho', min: 76, max: 130 },
  { clave: 'cintura', nombre: 'Cintura', min: 60, max: 125 },
  { clave: 'cadera', nombre: 'Cadera', min: 80, max: 135 },
]
const ESTADO: Record<EstadoZona, string> = { ajustado: 'Te ajusta', justo: 'Justo', bien: 'Te queda bien', holgado: 'Holgado' }

const texto = (p: PlatoPublico) => `${p.categoria} ${p.nombre}`
/** Prendas que se pueden probar: con modelo 3D y largo; no bolsos ni accesorios */
export const sePuedeProbar = (p: PlatoPublico) =>
  !!p.modelo && !!p.medida && !/bols|cartera|mochila|accesori|gorr|sombrer|zapat|zapa|calzad|anteoj|lente|cintur[oó]n|bijou|reloj|bufanda|media/i.test(texto(p))
const esAbajo = (p: PlatoPublico) => /pantal|jean|short|bermuda|pollera|falda|jogger|cargo|calza/i.test(texto(p))
const esAbrigo = (p: PlatoPublico) => /campera|tapado|puffer|abrigo|parka|saco|blazer|chaqueta|inflable/i.test(texto(p))

export function ProbadorTienda({ c, prendas, pedida, onAbrir }: { c: CartaPublica; prendas: PlatoPublico[]; pedida: { id: string; vez: number } | null; onAbrir: (p: PlatoPublico) => void }) {
  const [id, setId] = useState(prendas[0]?.id)
  const [elegido, setElegido] = useState<number | null>(null)
  const [cuerpo, setCuerpo] = useState<Cuerpo>(CUERPO)
  const [ajuste, setAjuste] = useState<Ajuste | null>(null)
  const [verAjuste, setVerAjuste] = useState(false)
  const [estado, setEstado] = useState<'esperando' | 'cargando' | 'listo' | 'error'>('esperando')
  const caja = useRef<HTMLDivElement>(null)
  const seccion = useRef<HTMLElement>(null)
  const probador = useRef<Probador | null>(null)
  const [montado, setMontado] = useState(0)
  const p = prendas.find((x) => x.id === id) ?? prendas[0]
  const talle = elegido ?? ajuste?.recomendado ?? 1

  // desde el perchero ("Probátela"): esa prenda, en el talle recomendado
  useEffect(() => {
    if (!pedida) return
    setId(pedida.id)
    setElegido(null)
  }, [pedida])

  // three.js se carga cuando la sección está por aparecer
  useEffect(() => {
    let vivo = true
    const io = new IntersectionObserver(
      (es) => {
        if (!es.some((e) => e.isIntersecting)) return
        io.disconnect()
        setEstado('cargando')
        import('./probador')
          .then(({ crearProbador }) => {
            if (!vivo || !caja.current) return
            probador.current = crearProbador(caja.current, {
              alMedir: (a) => vivo && setAjuste(a),
              cargando: () => vivo && setEstado('cargando'),
              lista: () => vivo && setEstado('listo'),
              alError: () => vivo && setEstado('error'),
            })
            setMontado((n) => n + 1)
          })
          .catch(() => vivo && setEstado('error'))
      },
      { rootMargin: '300px 0px' },
    )
    if (seccion.current) io.observe(seccion.current)
    return () => {
      vivo = false
      io.disconnect()
      probador.current?.destruir()
      probador.current = null
    }
  }, [])

  // las medidas se aplican cuando se deja de mover el control
  useEffect(() => {
    if (!montado) return
    const t = window.setTimeout(() => probador.current?.medidas(cuerpo), 250)
    return () => clearTimeout(t)
  }, [cuerpo, montado])

  useEffect(() => {
    if (montado && p) probador.current?.vestir({ modelo: urlCartas(p.modelo!), medida: p.medida!, abajo: esAbajo(p), abrigo: esAbrigo(p) }, talle)
  }, [p, talle, montado])

  useEffect(() => probador.current?.verAjuste(verAjuste), [verAjuste, montado])

  const zonas = ajuste?.porTalle[talle] ?? []
  const largo = ajuste?.largo[talle]
  const recomendado = ajuste?.recomendado
  const comprar = useMemo(() => {
    if (!p) return null
    const t = `Hola! Quiero ${p.nombre} en talle ${TALLES[talle]}. Me la probé en el probador: altura ${cuerpo.altura} cm, pecho ${cuerpo.pecho}, cintura ${cuerpo.cintura} y cadera ${cuerpo.cadera}.`
    return c.whatsapp ? `https://wa.me/${c.whatsapp}?text=${encodeURIComponent(t)}` : `https://wa.me/?text=${encodeURIComponent(`${t} (de ${c.titulo})`)}`
  }, [p, talle, cuerpo, c.whatsapp, c.titulo])

  if (!p) return null
  return (
    <section id="probador" ref={seccion} className="urbana-probador">
      <div className="urbana-cabecera">
        <h2>Probador</h2>
        <span className="urbana-probador-bajada">Poné tus medidas y mirá cómo te queda cada prenda, en 3D.</span>
      </div>
      <div className="urbana-probador-cuerpo">
        <div className="urbana-probador-escena">
          <div ref={caja} className="urbana-probador-lienzo" />
          {estado !== 'listo' && (
            <p className="urbana-probador-estado">{estado === 'error' ? 'Este navegador no puede mostrar el probador en 3D.' : 'Trayendo la prenda en 3D…'}</p>
          )}
          <button className={`urbana-probador-ajuste${verAjuste ? ' activo' : ''}`} onClick={() => setVerAjuste((v) => !v)} aria-pressed={verAjuste}>
            <Ruler className="size-4" strokeWidth={1.8} />
            Ver ajuste
          </button>
          {verAjuste && (
            <div className="urbana-probador-leyenda" aria-hidden="true">
              <span className="suelto">Suelto</span>
              <span className="justo">Justo</span>
              <span className="tira">Tira</span>
            </div>
          )}
          <span className="urbana-probador-giro" aria-hidden="true">
            Deslizá para girar
          </span>
        </div>

        <div className="urbana-probador-panel">
          <div className="urbana-probador-prendas" role="listbox" aria-label="Prenda para probarte">
            {prendas.map((x) => (
              <button
                key={x.id}
                role="option"
                aria-selected={x.id === p.id}
                className={x.id === p.id ? 'activa' : ''}
                onClick={() => {
                  setId(x.id)
                  setElegido(null)
                }}
                title={x.nombre}
              >
                {x.foto ? <img src={urlCartas(x.foto)} alt={x.nombre} loading="lazy" /> : <span>{x.nombre}</span>}
              </button>
            ))}
          </div>
          <div className="urbana-probador-titulo">
            <h3>{p.nombre}</h3>
            <span className="urbana-precio">{precioCarta(p.precio, c.moneda)}</span>
          </div>

          <div className="urbana-probador-talles" role="radiogroup" aria-label="Talle">
            {TALLES.map((t, i) => (
              <button key={t} role="radio" aria-checked={i === talle} className={i === talle ? 'activo' : ''} onClick={() => setElegido(i)}>
                {t}
                {i === recomendado && <span className="urbana-probador-punto" aria-label="recomendado" />}
              </button>
            ))}
          </div>
          {recomendado !== undefined && (
            <p className="urbana-probador-reco">
              {talle === recomendado ? (
                <>
                  Para tus medidas, te recomendamos el <strong>talle {TALLES[recomendado]}</strong>.
                </>
              ) : (
                <>
                  Te recomendamos el <strong>{TALLES[recomendado]}</strong>; el {TALLES[talle]} te queda {talle > recomendado ? 'más suelto' : 'más ajustado'}.
                </>
              )}
            </p>
          )}

          <ul className="urbana-probador-zonas">
            {zonas.map((z) => (
              <li key={z.zona} className={z.estado}>
                <span>{z.zona}</span>
                <strong>{ESTADO[z.estado]}</strong>
                <em>{z.holgura > 0 ? `+${z.holgura}` : z.holgura} cm</em>
              </li>
            ))}
            {largo && (
              <li className="largo">
                <span>Largo</span>
                <strong>{largo}</strong>
              </li>
            )}
          </ul>

          <div className="urbana-probador-medidas">
            {MEDIDAS.map((m) => (
              <label key={m.clave}>
                <span>
                  {m.nombre} <strong>{cuerpo[m.clave]} cm</strong>
                </span>
                <input
                  type="range"
                  min={m.min}
                  max={m.max}
                  value={cuerpo[m.clave]}
                  onChange={(e) => setCuerpo((cu) => ({ ...cu, [m.clave]: Number(e.target.value) }))}
                />
              </label>
            ))}
          </div>

          <div className="urbana-probador-acciones">
            {comprar && (
              <a className="urbana-boton" href={comprar} target="_blank" rel="noreferrer">
                Comprar talle {TALLES[talle]}
              </a>
            )}
            <button className="urbana-pastilla" onClick={() => onAbrir(p)}>
              Ver prenda
            </button>
          </div>
          <p className="urbana-probador-nota">Holguras estimadas con el modelo 3D y el largo de cada prenda: contorno de la prenda menos el tuyo.</p>
        </div>
      </div>
    </section>
  )
}
