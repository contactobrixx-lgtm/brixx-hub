import { useEffect, useRef, useState } from 'react'
import { Check, MessageSquareText, Minus, Pencil, Plus, Sparkles } from 'lucide-react'
import { BotonIcono } from '../../components/ui/BotonIcono'
import { Button } from '../../components/ui/Button'
import { Spinner } from '../../components/ui/Spinner'
import { ConEnlaces } from '../../components/ui/ConEnlaces'

/** Marca del texto de la intervención: así las funciones saben que son respuestas de un socio, no el cliente hablando. */
export const MARCA_RESPUESTAS = '[Respuestas a Falta saber]'

/** Arma el texto de la intervención con las preguntas respondidas (y el dato extra, si hay). */
export function textoRespuestas(preguntas: string[], respuestas: Record<string, string>, extra: string): string {
  const pares = preguntas.filter((q) => respuestas[q]?.trim()).map((q) => `Pregunta: ${q}\nRespuesta: ${respuestas[q].trim()}`)
  if (extra.trim()) pares.push(`Otro dato del cliente: ${extra.trim()}`)
  return `${MARCA_RESPUESTAS}\n\n${pares.join('\n\n')}`
}

/** Texto para corregir una respuesta ya interpretada (la nueva reemplaza a la anterior). */
export function textoCorreccion(pregunta: string, respuesta: string): string {
  return `${MARCA_RESPUESTAS}\n\nCorrección (reemplaza la respuesta anterior a esta pregunta):\nPregunta: ${pregunta}\nRespuesta: ${respuesta.trim()}`
}

export interface Respondida {
  pregunta: string
  respuesta: string
  fecha: string
}

/**
 * Las preguntas ya respondidas, sacadas de las intervenciones "Respuestas a Falta saber" de la carpeta (de la más vieja
 * a la más nueva: una corrección reemplaza a la respuesta anterior). "Otro dato del cliente" va como su propia fila.
 */
export function respondidasDe(items: { texto_original?: string | null; created_at: string }[]): Respondida[] {
  const m = new Map<string, Respondida>()
  const orden = [...items]
    .filter((g) => String(g.texto_original ?? '').startsWith(MARCA_RESPUESTAS))
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
  for (const g of orden) {
    const texto = String(g.texto_original).slice(MARCA_RESPUESTAS.length)
    for (const x of texto.matchAll(/Pregunta: (.+)\nRespuesta: ([\s\S]*?)(?=\n\n|$)/g)) {
      m.set(x[1].trim(), {
        pregunta: x[1].trim(),
        respuesta: x[2].trim(),
        fecha: g.created_at,
      })
    }
    for (const x of texto.matchAll(/Otro dato del cliente: ([\s\S]*?)(?=\n\n|$)/g)) {
      const dato = x[1].trim()
      m.set(`dato:${dato}`, {
        pregunta: 'Otro dato del cliente',
        respuesta: dato,
        fecha: g.created_at,
      })
    }
  }
  return [...m.values()]
}

const clave = (prospectoId: string) => `brixx-falta-saber-${prospectoId}`

/**
 * "Falta saber" que se responde: tocar una pregunta abre su campo; con alguna respondida, "Interpretar respuestas" las
 * carga como intervención de texto (marcada con MARCA_RESPUESTAS) y el hub rearma la carpeta: completa datos, actualiza
 * objetivos y soluciones, saca las preguntas respondidas y suma preguntas nuevas solo si las respuestas abren dudas.
 * Los borradores se guardan en el navegador hasta enviarlos.
 */
export function FaltaSaber({
  prospectoId,
  para,
  preguntas,
  respondidas,
  enviar,
  className = '',
}: {
  prospectoId: string
  para: string
  preguntas: string[]
  respondidas: Respondida[]
  enviar: (texto: string) => Promise<void>
  className?: string
}) {
  const [verRespondidas, setVerRespondidas] = useState(true)
  const [editando, setEditando] = useState<number | null>(null)
  const [nueva, setNueva] = useState('')
  const [respuestas, setRespuestas] = useState<Record<string, string>>({})
  const [extra, setExtra] = useState('')
  const [abierta, setAbierta] = useState<string | null>(null)
  const [conExtra, setConExtra] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Borradores por carpeta (se recuperan al volver)
  useEffect(() => {
    try {
      const g = JSON.parse(localStorage.getItem(clave(prospectoId)) ?? '{}') as { respuestas?: Record<string, string>; extra?: string }
      setRespuestas(g.respuestas ?? {})
      setExtra(g.extra ?? '')
      setConExtra(!!g.extra)
    } catch {
      setRespuestas({})
    }
  }, [prospectoId])
  const guardarBorrador = (r: Record<string, string>, x: string) => {
    try {
      localStorage.setItem(clave(prospectoId), JSON.stringify({ respuestas: r, extra: x }))
    } catch {
      /* sin lugar en el navegador: no pasa nada */
    }
  }

  const conRespuesta = preguntas.filter((q) => respuestas[q]?.trim()).length
  const listas = conRespuesta + (extra.trim() ? 1 : 0)

  const interpretar = async () => {
    setError(null)
    setEnviando(true)
    try {
      await enviar(textoRespuestas(preguntas, respuestas, extra))
      setRespuestas({})
      setExtra('')
      setConExtra(false)
      setAbierta(null)
      localStorage.removeItem(clave(prospectoId))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron interpretar las respuestas.')
    } finally {
      setEnviando(false)
    }
  }

  const corregir = async (r: Respondida) => {
    if (!nueva.trim() || nueva.trim() === r.respuesta) return setEditando(null)
    setError(null)
    setEnviando(true)
    try {
      await enviar(
        r.pregunta === 'Otro dato del cliente'
          ? textoRespuestas([], {}, `${nueva.trim()} (corrige: "${r.respuesta}")`)
          : textoCorreccion(r.pregunta, nueva),
      )
      setEditando(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar el cambio.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <section className={`@container rounded-2xl border border-borde bg-superficie p-4 sm:p-5 ${className}`}>
      <div className="mb-3 flex items-center gap-2">
        <h2 className="min-w-0 flex-1 text-[19px] font-bold">Falta saber</h2>
        {respondidas.length > 0 && (
          <BotonIcono
            nombre={verRespondidas ? 'Ocultar las respuestas' : `Ver tus respuestas (${respondidas.length})`}
            tono={verRespondidas ? 'acento' : 'tenue'}
            onClick={() => setVerRespondidas(!verRespondidas)}
          >
            <MessageSquareText className="size-4" />
            <span className="absolute -top-1 -right-1 grid min-w-4 place-items-center rounded-full bg-ok px-1 text-[10px] leading-4 font-bold text-fondo">
              {respondidas.length}
            </span>
          </BotonIcono>
        )}
      </div>

      {/* Preguntas a la izquierda y, justo al lado, su respuesta (con una línea en el medio); en un bloque angosto, la
          respuesta va debajo de su pregunta */}
      <div className="mb-2 grid grid-cols-1 gap-x-8 @3xl:grid-cols-2">
        <p className="text-xs text-tenue">
          {preguntas.length > 0 ? `Preguntas para ${para} · tocá una para responderla` : 'No queda nada por preguntarle.'}
        </p>
        <p className="hidden border-l border-borde pl-8 text-xs text-tenue @3xl:block">Respuestas</p>
      </div>
      <ul className="flex flex-col text-suave">
        {preguntas.map((q) => {
          const r = respuestas[q] ?? ''
          const lista = !!r.trim()
          return (
            <Fila key={q} lista={lista} pregunta={q} onPregunta={() => setAbierta(abierta === q ? null : q)} deshabilitado={enviando}>
              {abierta === q ? (
                <textarea
                  autoFocus
                  value={r}
                  rows={2}
                  placeholder="Tu respuesta…"
                  onChange={(e) => {
                    const nuevas = { ...respuestas, [q]: e.target.value }
                    setRespuestas(nuevas)
                    guardarBorrador(nuevas, extra)
                  }}
                  onBlur={() => setAbierta(null)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape' || (e.key === 'Enter' && !e.shiftKey)) {
                      e.preventDefault()
                      setAbierta(null)
                    }
                  }}
                  className={CAMPO}
                />
              ) : lista ? (
                <Respuesta texto={r} borrador onEditar={() => setAbierta(q)} deshabilitado={enviando} />
              ) : (
                <button
                  type="button"
                  onClick={() => setAbierta(q)}
                  disabled={enviando}
                  className="hidden cursor-pointer text-sm text-tenue/70 hover:text-texto @3xl:block"
                >
                  Responder…
                </button>
              )}
            </Fila>
          )
        })}

        {verRespondidas &&
          respondidas.map((r, i) => (
            <Fila key={`${r.pregunta}-${i}`} lista pregunta={r.pregunta} tenue>
              {editando === i ? (
                <div>
                  <textarea
                    autoFocus
                    rows={2}
                    value={nueva}
                    disabled={enviando}
                    onChange={(e) => setNueva(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') setEditando(null)
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault()
                        void corregir(r)
                      }
                    }}
                    className={CAMPO}
                  />
                  <div className="mt-1.5 flex items-center gap-2">
                    <Button size="sm" onClick={() => void corregir(r)} disabled={enviando}>
                      {enviando ? <Spinner /> : <Sparkles className="size-4" />} {enviando ? 'Actualizando…' : 'Guardar el cambio'}
                    </Button>
                    <Button size="sm" variant="fantasma" onClick={() => setEditando(null)} disabled={enviando}>
                      Cancelar
                    </Button>
                  </div>
                </div>
              ) : (
                <Respuesta
                  texto={r.respuesta}
                  deshabilitado={enviando}
                  onEditar={() => {
                    setEditando(i)
                    setNueva(r.respuesta)
                  }}
                />
              )}
            </Fila>
          ))}
      </ul>

      {conExtra ? (
        <textarea
          value={extra}
          rows={2}
          placeholder="Algo más que sepas del cliente…"
          disabled={enviando}
          onChange={(e) => {
            setExtra(e.target.value)
            guardarBorrador(respuestas, e.target.value)
          }}
          className={`mt-3 ${CAMPO}`}
        />
      ) : (
        <button
          type="button"
          onClick={() => setConExtra(true)}
          className="mt-3 inline-flex cursor-pointer items-center gap-1 text-sm text-tenue hover:text-texto"
        >
          <Plus className="size-3.5" /> Otro dato del cliente
        </button>
      )}

      {(listas > 0 || enviando) && (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button size="sm" onClick={interpretar} disabled={enviando}>
            {enviando ? <Spinner /> : <Sparkles className="size-4" />}
            {enviando ? 'Interpretando…' : `Interpretar ${listas === 1 ? 'la respuesta' : `${listas} respuestas`}`}
          </Button>
          {enviando && <span className="text-xs text-tenue">Actualizo la carpeta con lo que respondiste (tarda un minuto).</span>}
        </div>
      )}
      {error && (
        <p className="mt-2 text-sm text-peligro">
          <ConEnlaces texto={error} />
        </p>
      )}
    </section>
  )
}

const CAMPO =
  'block w-full rounded-[10px] border border-borde-fuerte bg-superficie px-3 py-2 text-[15px] text-texto placeholder:text-tenue/70 focus:border-acento focus:ring-2 focus:ring-acento/30 focus:outline-none'

/** Una fila: la pregunta a la izquierda y su respuesta al lado (debajo, si el bloque es angosto), con la línea en el medio. */
function Fila({
  pregunta,
  lista,
  tenue = false,
  onPregunta,
  deshabilitado,
  children,
}: {
  pregunta: string
  lista: boolean
  tenue?: boolean
  onPregunta?: () => void
  deshabilitado?: boolean
  children: React.ReactNode
}) {
  return (
    <li className="grid grid-cols-1 gap-x-8 @3xl:grid-cols-2">
      <button
        type="button"
        onClick={onPregunta}
        disabled={deshabilitado || !onPregunta}
        className={`flex gap-2.5 py-1.5 text-left leading-snug ${onPregunta ? 'cursor-pointer hover:text-texto' : 'cursor-default'} ${tenue ? 'text-tenue' : ''}`}
      >
        <span
          className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-bold ${
            lista ? 'bg-ok text-fondo' : 'bg-acento-tenue text-acento-texto'
          }`}
        >
          {lista ? <Check className="size-3" strokeWidth={3} /> : '?'}
        </span>
        <span className="min-w-0">{pregunta}</span>
      </button>
      <div className="min-w-0 pb-1.5 pl-7.5 @3xl:border-l @3xl:border-borde @3xl:py-1.5 @3xl:pl-8">{children}</div>
    </li>
  )
}

/** La respuesta en 2 líneas, con "+" para verla entera y el lápiz para cambiarla. */
function Respuesta({
  texto,
  borrador = false,
  onEditar,
  deshabilitado,
}: {
  texto: string
  borrador?: boolean
  onEditar: () => void
  deshabilitado?: boolean
}) {
  const [entera, setEntera] = useState(false)
  const [larga, setLarga] = useState(false)
  const ref = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const medir = () => setLarga(el.scrollHeight > el.clientHeight + 1)
    medir()
    const ro = new ResizeObserver(medir)
    ro.observe(el)
    return () => ro.disconnect()
  }, [texto])
  return (
    <div className="flex items-start gap-1.5">
      <p
        ref={ref}
        className={`min-w-0 flex-1 leading-snug whitespace-pre-line ${borrador ? 'text-acento-texto' : 'text-texto'} ${entera ? '' : 'line-clamp-2'}`}
      >
        {texto}
      </p>
      {(larga || entera) && (
        <BotonIcono nombre={entera ? 'Ver menos' : 'Ver la respuesta entera'} tono="tenue" onClick={() => setEntera(!entera)}>
          {entera ? <Minus className="size-3.5" /> : <Plus className="size-3.5" />}
        </BotonIcono>
      )}
      <BotonIcono
        nombre={borrador ? 'Cambiar (todavía no se interpretó)' : 'Cambiar la respuesta'}
        tono="tenue"
        deshabilitado={deshabilitado}
        onClick={onEditar}
      >
        <Pencil className="size-3.5" />
      </BotonIcono>
    </div>
  )
}
