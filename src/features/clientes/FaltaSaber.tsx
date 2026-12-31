import { useEffect, useState } from 'react'
import { Check, Plus, Sparkles } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Spinner } from '../../components/ui/Spinner'
import { ConEnlaces } from '../../components/ui/ConEnlaces'

/** Marca del texto de la intervención: así las funciones saben que son respuestas de un socio, no el cliente hablando. */
export const MARCA_RESPUESTAS = '[Respuestas a Falta saber]'

/** Arma el texto de la intervención con las preguntas respondidas (y el dato extra, si hay). */
export function textoRespuestas(preguntas: string[], respuestas: Record<string, string>, extra: string): string {
  const pares = preguntas
    .filter((q) => respuestas[q]?.trim())
    .map((q) => `Pregunta: ${q}\nRespuesta: ${respuestas[q].trim()}`)
  if (extra.trim()) pares.push(`Otro dato del cliente: ${extra.trim()}`)
  return `${MARCA_RESPUESTAS}\n\n${pares.join('\n\n')}`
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
  enviar,
}: {
  prospectoId: string
  para: string
  preguntas: string[]
  enviar: (texto: string) => Promise<void>
}) {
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

  const respondidas = preguntas.filter((q) => respuestas[q]?.trim()).length
  const listas = respondidas + (extra.trim() ? 1 : 0)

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

  return (
    <div>
      <p className="mb-2 text-xs text-tenue">Preguntas para {para} · tocá una para responderla</p>
      <ul className="flex flex-col gap-2 text-suave">
        {preguntas.map((q) => {
          const r = respuestas[q] ?? ''
          const lista = !!r.trim()
          return (
            <li key={q}>
              <button
                type="button"
                onClick={() => setAbierta(abierta === q ? null : q)}
                disabled={enviando}
                className="flex w-full cursor-pointer gap-2.5 rounded-lg text-left leading-snug hover:text-texto"
              >
                <span
                  className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-bold ${
                    lista ? 'bg-ok text-fondo' : 'bg-acento-tenue text-acento-texto'
                  }`}
                >
                  {lista ? <Check className="size-3" strokeWidth={3} /> : '?'}
                </span>
                <span className="min-w-0">
                  {q}
                  {lista && abierta !== q && <span className="mt-0.5 block text-sm text-acento-texto">{r}</span>}
                </span>
              </button>
              {abierta === q && (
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
                  onKeyDown={(e) => {
                    if (e.key === 'Escape' || (e.key === 'Enter' && !e.shiftKey)) {
                      e.preventDefault()
                      setAbierta(null)
                    }
                  }}
                  className="mt-1.5 ml-7.5 block w-[calc(100%-1.875rem)] rounded-[10px] border border-borde-fuerte bg-superficie px-3 py-2 text-[15px] text-texto placeholder:text-tenue/70 focus:border-acento focus:ring-2 focus:ring-acento/30 focus:outline-none"
                />
              )}
            </li>
          )
        })}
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
          className="mt-3 block w-full rounded-[10px] border border-borde-fuerte bg-superficie px-3 py-2 text-[15px] text-texto placeholder:text-tenue/70 focus:border-acento focus:ring-2 focus:ring-acento/30 focus:outline-none"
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
    </div>
  )
}
