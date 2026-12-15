import type { ReactNode } from 'react'
import { cn } from './cn'

/**
 * Botón de solo ícono con su nombre en un globito al pasar el cursor (o al enfocarlo con el teclado).
 * Con `href` es un link que se abre en otra pestaña.
 */
export function BotonIcono({
  nombre,
  children,
  onClick,
  href,
  tono = 'acento',
  deshabilitado,
  className,
}: {
  nombre: string
  children: ReactNode
  onClick?: () => void
  href?: string
  tono?: 'acento' | 'tenue' | 'ok' | 'peligro'
  deshabilitado?: boolean
  className?: string
}) {
  const clase = cn(
    'group relative inline-flex size-7 shrink-0 items-center justify-center rounded-lg transition-colors focus-visible:ring-2 focus-visible:ring-acento focus-visible:outline-none',
    tono === 'acento' && 'text-acento-texto hover:bg-acento-tenue',
    tono === 'tenue' && 'text-tenue hover:bg-hover hover:text-texto',
    tono === 'ok' && 'text-ok hover:bg-ok-tenue',
    tono === 'peligro' && 'text-peligro hover:bg-peligro-tenue',
    deshabilitado ? 'cursor-default' : 'cursor-pointer',
    className,
  )
  const globo = (
    <span
      role="tooltip"
      className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-1.5 -translate-x-1/2 rounded-md border border-borde bg-fondo px-2 py-1 text-xs font-semibold whitespace-nowrap text-texto opacity-0 shadow-md transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
    >
      {nombre}
    </span>
  )
  if (href)
    return (
      <a href={href} target="_blank" rel="noreferrer" aria-label={nombre} className={clase}>
        {children}
        {globo}
      </a>
    )
  return (
    <button type="button" onClick={deshabilitado ? undefined : onClick} aria-label={nombre} aria-disabled={deshabilitado} className={clase}>
      {children}
      {globo}
    </button>
  )
}
