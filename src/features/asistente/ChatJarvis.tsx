import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { cn } from '../../components/ui/cn'
import { ConEnlaces } from '../../components/ui/ConEnlaces'
import type { Mensaje } from './useAsistente'

/**
 * La conversación con Jarvis como en ChatGPT: tus mensajes a la derecha, las respuestas a la izquierda,
 * y la respuesta aparece mientras se escribe (con el cursor), no recién al terminar.
 * Mientras consulta datos, muestra qué está mirando ("Consultando agenda…").
 */
export function ChatJarvis({
  mensajes,
  consultando,
  onCerrar,
  className,
}: {
  mensajes: Mensaje[]
  consultando: string | null
  onCerrar: () => void
  className?: string
}) {
  const lista = useRef<HTMLDivElement>(null)
  const visibles = mensajes.slice(-24)
  const ultimo = visibles[visibles.length - 1]

  // Siempre abajo, siguiendo el texto que llega
  useEffect(() => {
    const el = lista.current
    if (el) el.scrollTop = el.scrollHeight
  }, [ultimo?.texto, visibles.length, consultando])

  return (
    <div className={cn('relative w-full max-w-3xl overflow-hidden rounded-2xl border border-borde bg-fondo/85 backdrop-blur', className)}>
      <button
        type="button"
        onClick={onCerrar}
        className="absolute top-2 right-2 z-10 grid size-8 cursor-pointer place-items-center rounded-full text-tenue hover:bg-elevada hover:text-texto"
        aria-label="Ocultar la conversación"
        title="Ocultar la conversación"
      >
        <X className="size-4" />
      </button>
      <div ref={lista} className="flex max-h-[34vh] flex-col gap-3 overflow-y-auto overscroll-contain py-3 pr-11 pl-3 sm:max-h-[40vh] sm:pl-4" aria-live="polite">
        {visibles.map((m) =>
          m.rol === 'usuario' ? (
            <div key={m.id} className="flex justify-end">
              <p className="max-w-[85%] rounded-2xl rounded-br-md bg-elevada px-3.5 py-2 text-[15px] leading-relaxed whitespace-pre-line text-texto">{m.texto}</p>
            </div>
          ) : (
            <div key={m.id} className="flex gap-2.5">
              <span
                className={cn('mt-1.5 size-2.5 shrink-0 rounded-full bg-acento shadow-[0_0_10px_var(--color-acento)]', m.enCurso && 'animate-pulse')}
                aria-hidden
              />
              <div className={cn('min-w-0 flex-1 text-[15px] leading-relaxed', m.error ? 'text-peligro' : 'text-texto')}>
                {m.enCurso && !m.texto ? (
                  <Pensando consultando={consultando} />
                ) : (
                  <p className="whitespace-pre-line">
                    <ConEnlaces texto={m.texto} />
                    {m.enCurso && <span className="ml-0.5 inline-block h-[1.05em] w-[0.5ch] translate-y-[0.15em] animate-pulse bg-acento-claro" aria-hidden />}
                  </p>
                )}
              </div>
            </div>
          ),
        )}
      </div>
    </div>
  )
}

/** Tres puntos que laten y, si está consultando algo, qué. */
function Pensando({ consultando }: { consultando: string | null }) {
  return (
    <span className="inline-flex items-center gap-2 text-tenue">
      <span className="inline-flex gap-1" aria-hidden>
        {[0, 150, 300].map((d) => (
          <span key={d} className="size-1.5 animate-bounce rounded-full bg-acento-claro" style={{ animationDelay: `${d}ms` }} />
        ))}
      </span>
      <span className="text-sm">{consultando ? `Consultando ${consultando}…` : 'Pensando…'}</span>
    </span>
  )
}
