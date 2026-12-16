import { iniciales } from '../../lib/format'
import { cn } from '../../components/ui/cn'

/** El logo de la marca (de la media de la carpeta) o, si no hay, sus iniciales en un cuadrado */
export function LogoCliente({ url, nombre, className }: { url?: string | null; nombre: string; className?: string }) {
  return (
    <span className={cn('flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-borde bg-elevada', className)}>
      {url ? (
        <img src={url} alt={`Logo de ${nombre}`} className="size-full bg-white object-cover" loading="lazy" />
      ) : (
        <span className="font-display text-[15px] font-bold text-acento-claro/80">{iniciales(nombre)}</span>
      )}
    </span>
  )
}
