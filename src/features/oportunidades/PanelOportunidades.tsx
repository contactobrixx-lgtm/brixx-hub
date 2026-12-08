import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Check, Globe2, Loader2, MapPin, Pencil, RefreshCw, Sparkles, Store, X } from 'lucide-react'
import { cn } from '../../components/ui/cn'
import type { Oportunidad } from '../../types/db'
import type { Oportunidades } from './useOportunidades'
import { errorLegible } from '../../lib/format'
import { ConEnlaces } from '../../components/ui/ConEnlaces'

/** Potencial de 1 a 5 en puntitos */
export function Puntaje({ valor, className }: { valor: number; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-0.5', className)} title={`Potencial ${valor} de 5`} aria-label={`Potencial ${valor} de 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span key={i} className={cn('size-1.5 rounded-full', i <= valor ? 'bg-turquesa' : 'bg-borde-fuerte')} />
      ))}
    </span>
  )
}

/** La región de arriba a la derecha del panel: se toca para cambiarla (Tucumán, Córdoba, Salta…) */
export function RegionEditable({ o }: { o: Oportunidades }) {
  const [editando, setEditando] = useState(false)
  const [texto, setTexto] = useState(o.region)
  const campo = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (editando) campo.current?.select()
  }, [editando])

  const guardar = (e?: FormEvent) => {
    e?.preventDefault()
    if (texto.trim()) o.cambiarRegion(texto)
    else setTexto(o.region)
    setEditando(false)
  }

  if (!editando)
    return (
      <button
        type="button"
        onClick={() => {
          setTexto(o.region)
          setEditando(true)
        }}
        className="inline-flex max-w-[11rem] cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-0.5 text-xs font-semibold text-turquesa hover:bg-elevada"
        title="Cambiar la región"
        aria-label={`Región: ${o.region}. Tocá para cambiarla`}
      >
        <span className="truncate">{o.region}</span>
        <Pencil className="size-3 shrink-0 opacity-70" />
      </button>
    )

  return (
    <form onSubmit={guardar} className="flex items-center gap-1">
      <input
        ref={campo}
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        onBlur={() => guardar()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setTexto(o.region)
            setEditando(false)
          }
        }}
        maxLength={80}
        placeholder="Tucumán, Córdoba…"
        aria-label="Región a analizar"
        className="h-7 w-36 rounded-md border border-turquesa/50 bg-elevada px-2 text-xs font-semibold text-texto focus:outline-none"
      />
      <button type="submit" onMouseDown={(e) => e.preventDefault()} className="grid size-7 cursor-pointer place-items-center rounded-md text-turquesa hover:bg-elevada" aria-label="Guardar la región">
        <Check className="size-3.5" />
      </button>
    </form>
  )
}

const PASOS = { trabajando: 'Investigando el mercado y lo que ya vendimos…', buscando: 'Buscando los negocios en el mapa…' }

/**
 * Oportunidades potenciales de la región (Tucumán por defecto, editable arriba a la derecha): Jarvis, con agentes, propone rubros o nichos, la zona, qué
 * ofrecerles y por qué; cada una se abre en el mapa con sus negocios y un mensaje para calentarlos.
 */
export function PanelOportunidades({ o, onVerMapa }: { o: Oportunidades; onVerMapa: (op: Oportunidad) => void }) {
  const [enfoque, setEnfoque] = useState('')
  const [pidiendo, setPidiendo] = useState(false)
  const [nuevo, setNuevo] = useState(false)
  const [abierta, setAbierta] = useState<string | null>(null)

  if (!o.disponible) return <p className="text-sm text-tenue">Las oportunidades se activan cuando se aplique la base nueva (al mergear el PR).</p>
  if (o.cargando) return <p className="text-sm text-tenue">Cargando…</p>

  const analizar = async (e: FormEvent) => {
    e.preventDefault()
    setPidiendo(true)
    await o.analizar(enfoque)
    setPidiendo(false)
    setNuevo(false)
    setEnfoque('')
  }

  const formulario = (
    <form onSubmit={analizar} className="flex flex-col gap-2 sm:flex-row">
      <input
        value={enfoque}
        onChange={(e) => setEnfoque(e.target.value)}
        maxLength={300}
        placeholder="Enfoque opcional: salud, gastronomía, inmobiliarias…"
        aria-label="Enfoque del análisis (opcional)"
        className="h-11 min-w-0 flex-1 rounded-[10px] border border-borde bg-elevada px-3 text-sm placeholder:text-tenue focus:border-acento focus:outline-none"
      />
      <button
        type="submit"
        disabled={pidiendo}
        className="inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-[11px] bg-acento px-4 text-sm font-semibold text-white hover:bg-acento-fuerte disabled:opacity-50"
      >
        {pidiendo ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />} Analizar
      </button>
    </form>
  )

  const a = o.analisis
  return (
    <div className="flex flex-col gap-3">
      {o.enCurso && a ? (
        <div className="flex items-start gap-3 rounded-lg border border-acento/30 bg-acento-tenue/40 px-3 py-3">
          <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin text-acento-claro" />
          <div className="min-w-0 text-sm">
            <p className="font-semibold text-acento-claro">{PASOS[a.estado as keyof typeof PASOS] ?? 'Trabajando…'}</p>
            <p className="text-xs text-tenue">
              Los agentes miran el catálogo, lo que ya vendimos y el mercado de {a.region}{a.enfoque ? ` (${a.enfoque})` : ''}. Tarda 2 o 3 minutos; podés seguir usando el hub.
            </p>
          </div>
        </div>
      ) : !a || nuevo ? (
        <>
          {!a && (
            <p className="text-sm text-suave">
              Jarvis analiza oportunidades con agentes: qué rubros o nichos conviene encarar, en qué zona, qué del catálogo ofrecerles y por qué. Cada oportunidad se abre en el mapa con sus negocios y un mensaje para calentarlos.
            </p>
          )}
          {formulario}
        </>
      ) : null}

      {o.error && <p className="text-sm text-peligro"><ConEnlaces texto={o.error} /></p>}
      {a?.estado === 'error' && !o.enCurso && <p className="text-sm text-peligro"><ConEnlaces texto={/crédito de Claude|credit balance/i.test(a.error ?? '') ? errorLegible(a.error) : `El último análisis falló: ${errorLegible(a.error) || 'sin detalle'}. Probá de nuevo.`} /></p>}
      {a && (a.estado === 'trabajando' || a.estado === 'buscando') && !o.enCurso && <p className="text-sm text-aviso">El último análisis se cortó. Probá de nuevo.</p>}

      {a?.estado === 'lista' && a.resumen && !nuevo && <p className="text-sm text-suave">{a.resumen}</p>}

      {o.visibles.length > 0 && (
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {o.visibles.map((op) => {
            const total = op.busqueda_id ? (o.negocios[op.busqueda_id] ?? 0) : 0
            const contactados = op.contactados?.length ?? 0
            const ver = abierta === op.id
            return (
              <li key={op.id} className="group relative flex min-w-0 flex-col gap-2 rounded-xl border border-borde bg-elevada/70 p-3">
                <button
                  onClick={() => o.descartar(op)}
                  className="absolute top-2 right-2 grid size-7 cursor-pointer place-items-center rounded-full text-tenue opacity-60 hover:bg-hover hover:text-texto hover:opacity-100"
                  aria-label={`Descartar ${op.titulo}`}
                  title="Descartar"
                >
                  <X className="size-3.5" />
                </button>
                <div className="flex items-center gap-2 pr-7 text-[11px] text-tenue">
                  <Puntaje valor={op.puntaje} />
                  <span className="inline-flex min-w-0 items-center gap-1 truncate">
                    <MapPin className="size-3 shrink-0" /> {op.zona.replace(/, Tucumán$/, '')}
                  </span>
                </div>
                <button onClick={() => setAbierta(ver ? null : op.id)} className="cursor-pointer text-left" aria-expanded={ver}>
                  <span className="block text-sm leading-snug font-semibold">{op.titulo}</span>
                  {op.servicio && <span className="mt-1 inline-block max-w-full truncate rounded-md bg-acento-tenue px-1.5 py-0.5 text-[11px] font-semibold text-acento-claro">{op.servicio}</span>}
                  {op.por_que && <span className={cn('mt-1.5 block text-xs leading-relaxed text-suave', !ver && 'line-clamp-2')}>{op.por_que}</span>}
                </button>
                {ver && (
                  <div className="flex flex-col gap-1.5 text-xs leading-relaxed">
                    {op.dolor && (
                      <p>
                        <span className="font-semibold text-texto">Dolor: </span>
                        <span className="text-suave">{op.dolor}</span>
                      </p>
                    )}
                    {op.propuesta && (
                      <p>
                        <span className="font-semibold text-texto">Cómo entrarles: </span>
                        <span className="text-suave">{op.propuesta}</span>
                      </p>
                    )}
                  </div>
                )}
                <div className="mt-auto flex items-center justify-between gap-2 pt-1">
                  <span className="inline-flex min-w-0 items-center gap-1.5 text-xs text-tenue">
                    <Store className="size-3.5 shrink-0" />
                    <span className="truncate">
                      {op.busqueda_id ? `${total} ${total === 1 ? 'negocio' : 'negocios'}` : 'Sin negocios'}
                      {contactados > 0 && <span className="text-ok"> · {contactados} contactados</span>}
                    </span>
                  </span>
                  <button
                    onClick={() => onVerMapa(op)}
                    disabled={!op.busqueda_id}
                    className="inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-[10px] border border-acento/40 px-2.5 text-xs font-semibold text-acento-claro hover:bg-acento-tenue disabled:cursor-default disabled:opacity-40"
                  >
                    <Globe2 className="size-3.5" /> Ver en el mapa
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {a?.estado === 'lista' && !o.visibles.length && !nuevo && <p className="text-sm text-tenue">No quedan oportunidades a la vista. Pedile a Jarvis un análisis nuevo.</p>}

      {a && !o.enCurso && !nuevo && (
        <button onClick={() => setNuevo(true)} className="inline-flex w-fit cursor-pointer items-center gap-1.5 text-xs font-semibold text-acento-texto hover:underline">
          <RefreshCw className="size-3.5" /> Analizar de nuevo
        </button>
      )}
      {nuevo && (
        <button onClick={() => setNuevo(false)} className="w-fit cursor-pointer text-xs text-tenue hover:underline">
          Cancelar
        </button>
      )}
    </div>
  )
}
