import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ExternalLink, FileText, Link2, MonitorSmartphone, Presentation, Video } from 'lucide-react'
import { cn } from '../../components/ui/cn'
import type { LinkCliente, TipoLink } from './useLinksPipeline'

const ICONO: Record<TipoLink, typeof FileText> = { propuesta: FileText, demo: Presentation, sistema: MonitorSmartphone, video: Video }

/**
 * Ícono de links en la tarjeta del pipeline: se toca y abre la lista de propuestas, demos, fichas y videos del
 * cliente. No abre la tarjeta ni la arrastra (corta el puntero y el clic).
 */
export function LinksTarjeta({ links }: { links: LinkCliente[] }) {
  const [abierto, setAbierto] = useState(false)
  const boton = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)

  useLayoutEffect(() => {
    if (!abierto || !boton.current) return
    const r = boton.current.getBoundingClientRect()
    const ancho = Math.min(300, window.innerWidth - 24)
    const left = Math.max(12, Math.min(r.left, window.innerWidth - ancho - 12))
    // Abajo del ícono; si no entra, arriba
    const alto = menu.current?.offsetHeight ?? 240
    const top = r.bottom + 6 + alto > window.innerHeight - 12 ? Math.max(12, r.top - 6 - alto) : r.bottom + 6
    setPos({ top, left })
  }, [abierto])

  useEffect(() => {
    if (!abierto) return
    const cerrar = (e: Event) => {
      const t = e.target as Node
      if (menu.current?.contains(t) || boton.current?.contains(t)) return
      setAbierto(false)
    }
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && setAbierto(false)
    document.addEventListener('pointerdown', cerrar)
    document.addEventListener('keydown', tecla)
    window.addEventListener('scroll', cerrar, true)
    return () => {
      document.removeEventListener('pointerdown', cerrar)
      document.removeEventListener('keydown', tecla)
      window.removeEventListener('scroll', cerrar, true)
    }
  }, [abierto])

  const cortar = (e: React.SyntheticEvent) => e.stopPropagation()

  return (
    <>
      <button
        ref={boton}
        type="button"
        onPointerDown={cortar}
        onTouchStart={cortar}
        onMouseDown={cortar}
        onKeyDown={cortar}
        onClick={(e) => {
          e.stopPropagation()
          setAbierto((a) => !a)
        }}
        aria-label={`Links y archivos (${links.length})`}
        aria-expanded={abierto}
        title="Links y archivos"
        className={cn(
          'inline-flex h-6 items-center gap-1 rounded-md px-1.5 text-tenue transition-colors hover:bg-superficie hover:text-texto focus-visible:ring-2 focus-visible:ring-acento focus-visible:outline-none',
          abierto && 'bg-superficie text-texto',
        )}
      >
        <Link2 className="size-3.5" />
        <span className="tabular text-xs font-medium">{links.length}</span>
      </button>
      {abierto &&
        createPortal(
          <div
            ref={menu}
            role="menu"
            onPointerDown={cortar}
            onTouchStart={cortar}
            onClick={cortar}
            style={{ top: pos?.top ?? -9999, left: pos?.left ?? -9999, width: 'min(300px, calc(100vw - 24px))' }}
            className="fixed z-50 max-h-[min(360px,70vh)] overflow-y-auto rounded-xl border border-borde-fuerte bg-elevada p-1.5 shadow-2xl"
          >
            {links.map((l) => {
              const Icono = ICONO[l.tipo]
              return (
                <a
                  key={l.href}
                  role="menuitem"
                  href={l.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setAbierto(false)}
                  className="flex items-start gap-2.5 rounded-lg px-2.5 py-2 hover:bg-hover focus-visible:bg-hover focus-visible:outline-none"
                >
                  <Icono className="mt-0.5 size-4 shrink-0 text-acento-texto" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold text-texto">{l.titulo}</span>
                    <span className="block truncate text-xs text-tenue">{l.detalle}</span>
                  </span>
                  <ExternalLink className="mt-0.5 size-3.5 shrink-0 text-tenue" />
                </a>
              )
            })}
          </div>,
          document.body,
        )}
    </>
  )
}
