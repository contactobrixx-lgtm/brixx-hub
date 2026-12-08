import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ExternalLink, FileText, MonitorSmartphone, Package, Presentation, Video } from 'lucide-react'
import { cn } from '../../components/ui/cn'
import type { LinkCliente, TipoLink } from './useLinksPipeline'

const ICONO: Record<TipoLink, typeof FileText> = { propuesta: FileText, demo: Presentation, sistema: MonitorSmartphone, video: Video }

/** El círculo de entregables arriba a la derecha de la tarjeta, con el color de la etapa (`colores`) */
export function CirculoEntregables({ colores, cantidad, titulo }: { colores: string; cantidad: number; titulo?: string }) {
  return (
    <span
      title={titulo}
      className={cn('relative grid size-7 shrink-0 place-items-center rounded-full ring-1 ring-current/25 ring-inset', colores, !cantidad && 'opacity-60')}
    >
      <Package className="size-3.5" strokeWidth={1.9} />
      {cantidad > 0 && (
        <span className="tabular absolute -top-1 -right-1 grid h-4 min-w-4 place-items-center rounded-full bg-elevada px-1 text-[10px] leading-none font-semibold ring-1 ring-current/40">
          {cantidad}
        </span>
      )}
    </span>
  )
}

/**
 * Círculo de entregables de la tarjeta del pipeline: se toca y abre la lista de propuestas, demos, sistemas y
 * videos del cliente. No abre la tarjeta ni la arrastra (corta el puntero y el clic).
 */
export function LinksTarjeta({ links, colores, titulo }: { links: LinkCliente[]; colores: string; titulo?: string }) {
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
        aria-label={`Entregables (${links.length})`}
        aria-expanded={abierto}
        className={cn('rounded-full transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-acento focus-visible:outline-none', abierto && 'scale-110')}
      >
        <CirculoEntregables colores={colores} cantidad={links.length} titulo={titulo ?? 'Entregables'} />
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
