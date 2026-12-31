import { useEffect, useRef, useState } from 'react'
import { Check, MessageSquareText, Pencil, Plus, Sparkles, X } from 'lucide-react'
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

/** Preguntas de identidad de marca (nombre, logo, colores, tono, dominio…): van juntas en "Identidad de marca". */
const MARCA_RE =
  /\bmarca\b|logo|identidad|colou?r|paleta|tipograf|\btono\b|dominio|slogan|eslogan|nombre (comercial|de (la )?(empresa|marca))|c[oó]mo se va a llamar|redes reservad/i
export const esDeMarca = (q: string) => MARCA_RE.test(q)

/** Para comparar preguntas sin mayúsculas, tildes, signos ni espacios. */
const comparable = (q: string) =>
  q
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^a-z0-9]/g, '')

/**
 * "Falta saber" que se responde: tocar una pregunta abre su campo; con alguna respondida, "Interpretar respuestas" las
 * carga como intervención de texto (marcada con MARCA_RESPUESTAS) y el hub rearma la carpeta: completa datos, actualiza
 * objetivos y soluciones, saca las preguntas respondidas y suma preguntas nuevas solo si las respuestas abren dudas.
 * Los borradores se guardan en el navegador hasta enviarlos.
 */
export function FaltaSaber({
  prospectoId,
  para,
  preguntas: todas,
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
  // Una pregunta que ya tiene respuesta no vuelve a aparecer como pendiente (aunque la carpeta todavía la liste)
  const yaRespondidas = new Set(respondidas.map((r) => comparable(r.pregunta)))
  const preguntas = todas.filter((q) => !yaRespondidas.has(comparable(q)))
  const [verRespondidas, setVerRespondidas] = useState(true)
  const [editando, setEditando] = useState<number | null>(null)
  const [nueva, setNueva] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [vista, setVista] = useState<number | 'marca' | null>(null)
  const ventana = useRef<HTMLDivElement>(null)
  // La ventanita de una respuesta se cierra con Esc o tocando afuera (salvo mientras se guarda un cambio)
  useEffect(() => {
    if (vista === null) return
    const fuera = (e: PointerEvent) => {
      const el = e.target as Node
      if (ventana.current?.contains(el) || ventana.current?.parentElement?.contains(el) || enviando) return
      setVista(null)
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !enviando) setVista(null)
    }
    document.addEventListener('pointerdown', fuera)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', fuera)
      document.removeEventListener('keydown', esc)
    }
  }, [vista, enviando])
  const [respuestas, setRespuestas] = useState<Record<string, string>>({})
  const [extra, setExtra] = useState('')
  const [abierta, setAbierta] = useState<string | null>(null)
  const [conExtra, setConExtra] = useState(false)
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
      setVista(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar el cambio.')
    } finally {
      setEnviando(false)
    }
  }

  // Identidad de marca: si hay 2 o más preguntas de marca (pendientes o respondidas), van juntas en una sola fila
  const marcaPend = preguntas.filter(esDeMarca)
  const marcaResp = respondidas.map((r, i) => ({ r, i })).filter(({ r }) => esDeMarca(r.pregunta))
  const marca =
    marcaPend.length + marcaResp.length >= 2
      ? { faltan: marcaPend.filter((q) => !respuestas[q]?.trim()).length, total: marcaPend.length + marcaResp.length }
      : null
  const sueltas = marca ? preguntas.filter((q) => !esDeMarca(q)) : preguntas

  const pendiente = (q: string, enVentana = false) => {
    const r = respuestas[q] ?? ''
    const lista = !!r.trim()
    const abiertaAca = enVentana || abierta === q
    return (
      <>
        <button
          type="button"
          onClick={() => !enVentana && setAbierta(abierta === q ? null : q)}
          disabled={enviando}
          className={`flex w-full gap-2.5 rounded-lg text-left leading-snug ${enVentana ? 'cursor-default text-texto' : 'cursor-pointer hover:text-texto'}`}
        >
          <Marca lista={lista} />
          <span className="min-w-0">
            {q}
            {lista && !abiertaAca && <span className="mt-0.5 line-clamp-2 block text-sm text-acento-texto">{r}</span>}
          </span>
        </button>
        {abiertaAca && (
          <div className="pl-7.5">
            <textarea
              autoFocus={!enVentana}
              value={r}
              rows={2}
              placeholder="Tu respuesta…"
              disabled={enviando}
              onChange={(e) => {
                const nuevas = { ...respuestas, [q]: e.target.value }
                setRespuestas(nuevas)
                guardarBorrador(nuevas, extra)
              }}
              onKeyDown={(e) => {
                if (!enVentana && (e.key === 'Escape' || (e.key === 'Enter' && !e.shiftKey))) {
                  e.preventDefault()
                  setAbierta(null)
                }
              }}
              className={`mt-1.5 ${CAMPO}`}
            />
          </div>
        )}
      </>
    )
  }

  const botonesRespuesta = (i: number) =>
    editando !== i && (
      <BotonIcono
        nombre="Cambiar la respuesta"
        tono="tenue"
        deshabilitado={enviando}
        onClick={() => {
          setEditando(i)
          setNueva(respondidas[i].respuesta)
        }}
      >
        <Pencil className="size-3.5" />
      </BotonIcono>
    )

  const cuerpoRespuesta = (r: Respondida, i: number, tono = 'text-texto') =>
    editando === i ? (
      <div>
        <textarea
          autoFocus
          rows={3}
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
        <div className="mt-2 flex items-center gap-2">
          <Button size="sm" onClick={() => void corregir(r)} disabled={enviando}>
            {enviando ? <Spinner /> : <Sparkles className="size-4" />} {enviando ? 'Actualizando…' : 'Guardar el cambio'}
          </Button>
          <Button size="sm" variant="fantasma" onClick={() => setEditando(null)} disabled={enviando}>
            Cancelar
          </Button>
        </div>
      </div>
    ) : (
      <p className={`leading-snug whitespace-pre-line ${tono}`}>{r.respuesta}</p>
    )

  const filaMarca = marca && (
    <li className="relative @3xl:static">
      <button
        type="button"
        onClick={() => {
          setVista(vista === 'marca' ? null : 'marca')
          setEditando(null)
        }}
        className={`flex w-full cursor-pointer gap-2.5 rounded-lg text-left leading-snug hover:text-texto ${
          vista === 'marca' ? 'font-semibold text-texto' : marca.faltan === 0 ? 'text-tenue' : ''
        }`}
      >
        <Marca lista={marca.faltan === 0} />
        <span className="min-w-0">
          ¿Identidad de marca?{' '}
          <span className="text-sm font-normal text-tenue">
            · {marca.total - marca.faltan} de {marca.total}
          </span>
        </span>
      </button>
      {vista === 'marca' && (
        <div ref={ventana} role="dialog" aria-label="Identidad de marca" className={VENTANA}>
          <div className="mb-2 flex items-center gap-2">
            <p className="min-w-0 flex-1 text-xs text-tenue">Identidad de marca</p>
            <BotonIcono nombre="Cerrar" tono="tenue" onClick={() => setVista(null)}>
              <X className="size-4" />
            </BotonIcono>
          </div>
          <ul className="flex max-h-[28rem] flex-col gap-3 overflow-x-hidden overflow-y-auto">
            {marcaPend.map((q) => (
              <li key={q}>{pendiente(q, true)}</li>
            ))}
            {marcaResp.map(({ r, i }) => (
              <li key={`${r.pregunta}-${i}`}>
                <div className="flex items-start gap-2.5">
                  <Marca lista />
                  <p className="min-w-0 flex-1 leading-snug text-texto">{r.pregunta}</p>
                  {botonesRespuesta(i)}
                </div>
                <div className="mt-1 ml-7.5 text-[15px]">{cuerpoRespuesta(r, i, 'text-tenue')}</div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </li>
  )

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

      {preguntas.length > 0 ? (
        <p className="mb-2 text-xs text-tenue">Preguntas para {para} · tocá una para responderla</p>
      ) : (
        <p className="mb-2 text-sm text-tenue">No queda nada por preguntarle.</p>
      )}
      {/* Una sola columna: arriba las pendientes (se responden en el lugar) y abajo las respondidas (con tilde), que abren
          su respuesta en una ventanita a la derecha, desde arriba de la lista (debajo de la pregunta, si el bloque es angosto) */}
      <ul className="relative flex flex-col gap-2 text-suave @3xl:w-1/2">
        {sueltas.map((q) => (
          <li key={q}>{pendiente(q)}</li>
        ))}
        {marca && marcaPend.length > 0 && filaMarca}

        {verRespondidas && (
          <>
            {marca && marcaPend.length === 0 && filaMarca}
            {respondidas.map((r, i) =>
              marca && esDeMarca(r.pregunta) ? null : (
                <li key={`${r.pregunta}-${i}`} className="relative @3xl:static">
                  <button
                    type="button"
                    onClick={() => {
                      setVista(vista === i ? null : i)
                      setEditando(null)
                    }}
                    className={`flex w-full cursor-pointer gap-2.5 rounded-lg text-left leading-snug hover:text-texto ${vista === i ? 'font-semibold text-texto' : 'text-tenue'}`}
                  >
                    <Marca lista />
                    <span className="min-w-0">{r.pregunta}</span>
                  </button>
                  {vista === i && (
                    <div ref={ventana} role="dialog" aria-label="Respuesta" className={VENTANA}>
                      <div className="mb-1.5 flex items-center gap-2">
                        <p className="min-w-0 flex-1 text-xs text-tenue">Tu respuesta</p>
                        {botonesRespuesta(i)}
                        <BotonIcono nombre="Cerrar" tono="tenue" onClick={() => setVista(null)}>
                          <X className="size-4" />
                        </BotonIcono>
                      </div>
                      {cuerpoRespuesta(r, i)}
                    </div>
                  )}
                </li>
              ),
            )}
          </>
        )}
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

const VENTANA =
  'absolute top-full left-0 z-30 mt-2 w-full rounded-xl border border-borde-fuerte bg-elevada p-4 shadow-2xl @3xl:top-0 @3xl:left-full @3xl:mt-0 @3xl:ml-6 @3xl:w-[calc(100%-1.5rem)]'

const CAMPO =
  'block w-full rounded-[10px] border border-borde-fuerte bg-superficie px-3 py-2 text-[15px] text-texto placeholder:text-tenue/70 focus:border-acento focus:ring-2 focus:ring-acento/30 focus:outline-none'

function Marca({ lista }: { lista: boolean }) {
  return (
    <span
      className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-bold ${
        lista ? 'bg-ok text-fondo' : 'bg-acento-tenue text-acento-texto'
      }`}
    >
      {lista ? <Check className="size-3" strokeWidth={3} /> : '?'}
    </span>
  )
}
