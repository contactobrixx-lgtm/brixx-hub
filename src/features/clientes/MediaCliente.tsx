import { useEffect, useRef, useState } from 'react'
import { BadgeCheck, FileText, Globe, Loader2, MapPin, Plus, Search, X } from 'lucide-react'
import { IconoInstagram } from '../../components/ui/IconoInstagram'
import type { MediaCliente as Media } from '../../types/db'
import { borrarMedia, subirMedia, urlsMedia, logoDe, marcarLogo } from './useClientes'

/**
 * Media del cliente, dentro de "Datos": la carta física actual (gastronomía), el logo, fotos de la marca o del local,
 * listas de precios en PDF. Se ve en miniaturas que abren el archivo; se suben varios a la vez y se sacan con la X.
 * Si no hay ninguna, el hub la busca solo en su Instagram, su web y Google Maps (las encontradas llevan el ícono de dónde
 * salieron); "Buscar en sus redes" lo vuelve a hacer.
 */
const ORIGEN = {
  instagram: { icono: IconoInstagram, texto: 'De su Instagram' },
  web: { icono: Globe, texto: 'De su web' },
  google: { icono: MapPin, texto: 'De Google Maps' },
}

export function MediaCliente({
  prospectoId,
  media,
  cambio,
  buscando,
  onBuscar,
}: {
  prospectoId: string
  media: Media[]
  cambio: (m: Media[]) => void
  /** El hub está buscando media en sus redes */
  buscando?: boolean
  /** Buscar (de nuevo) en Instagram, la web y Google Maps */
  onBuscar?: () => void
}) {
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [subiendo, setSubiendo] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)

  // Se relee solo si cambian los archivos (no la lista: sin media llega un [] nuevo en cada render y se releía sin parar)
  const rutas = media.map((m) => m.path).join('|')
  useEffect(() => {
    if (!rutas) return
    let vivo = true
    urlsMedia(media).then((u) => vivo && setUrls(u))
    return () => {
      vivo = false
    }
  }, [rutas])

  const subir = async (archivos: File[]) => {
    if (!archivos.length) return
    setSubiendo(true)
    setError(null)
    try {
      cambio(await subirMedia(prospectoId, media, archivos))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo subir.')
    } finally {
      setSubiendo(false)
    }
  }
  const logo = logoDe(media)?.path
  const elegirLogo = async (path: string) => {
    setError(null)
    try {
      cambio(await marcarLogo(prospectoId, media, path))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo marcar el logo.')
    }
  }
  const sacar = async (path: string) => {
    setError(null)
    try {
      cambio(await borrarMedia(prospectoId, media, path))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo sacar.')
    }
  }

  return (
    <div className="mt-3 border-t border-borde pt-3">
      <div className="mb-2 flex items-baseline gap-2">
        <span className="text-sm font-semibold">Media</span>
        <span className="min-w-0 truncate text-xs text-tenue">Carta actual, logo, fotos de la marca o del local · el tilde marca el logo</span>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {media.map((m) => (
          <div key={m.path} className="group relative aspect-square overflow-hidden rounded-lg border border-borde bg-elevada">
            <a href={urls[m.path]} target="_blank" rel="noreferrer" title={m.nombre} className="flex size-full items-center justify-center">
              {m.tipo === 'imagen' && urls[m.path] ? (
                <img src={urls[m.path]} alt={m.nombre} className="size-full object-cover" loading="lazy" />
              ) : (
                <span className="flex flex-col items-center gap-1 px-1 text-center text-tenue">
                  <FileText className="size-5" />
                  <span className="line-clamp-2 text-[10px] leading-tight">{m.nombre}</span>
                </span>
              )}
            </a>
            {m.origen && ORIGEN[m.origen] && (
              <span
                title={ORIGEN[m.origen].texto}
                className="pointer-events-none absolute bottom-1 left-1 flex size-5 items-center justify-center rounded-full bg-fondo/85 text-suave"
              >
                {(() => {
                  const Icono = ORIGEN[m.origen].icono
                  return <Icono className="size-3" />
                })()}
              </span>
            )}
            {m.tipo === 'imagen' && (
              <button
                type="button"
                onClick={() => elegirLogo(m.path)}
                aria-label={m.path === logo ? 'Es el logo' : 'Usar como logo'}
                title={m.path === logo ? (m.logo ? 'Es el logo (tocá para sacarlo)' : 'Es el logo') : 'Usar como logo'}
                className={`absolute top-1 left-1 flex size-6 cursor-pointer items-center justify-center rounded-full bg-fondo/85 transition-opacity focus-visible:opacity-100 ${
                  m.path === logo ? 'text-acento-texto opacity-100' : 'text-suave opacity-0 group-hover:opacity-100 hover:text-texto'
                }`}
              >
                <BadgeCheck className="size-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => sacar(m.path)}
              aria-label={`Sacar ${m.nombre}`}
              title="Sacar"
              className="absolute top-1 right-1 flex size-6 cursor-pointer items-center justify-center rounded-full bg-fondo/85 text-suave opacity-0 transition-opacity group-hover:opacity-100 hover:text-peligro focus-visible:opacity-100"
            >
              <X className="size-3.5" />
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={() => input.current?.click()}
          disabled={subiendo}
          className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-borde-fuerte text-xs text-tenue transition-colors hover:border-acento hover:text-acento-texto disabled:cursor-default"
        >
          {subiendo ? <Loader2 className="size-5 animate-spin" /> : <Plus className="size-5" />}
          {subiendo ? 'Subiendo…' : 'Agregar'}
        </button>
      </div>
      <input
        ref={input}
        type="file"
        multiple
        accept="image/*,application/pdf"
        className="hidden"
        onChange={(e) => {
          subir(Array.from(e.target.files ?? []))
          e.target.value = ''
        }}
      />
      {buscando ? (
        <p className="mt-2 flex items-center gap-1.5 text-xs text-tenue">
          <Loader2 className="size-3.5 animate-spin" /> Buscando en su Instagram, su web y Google Maps…
        </p>
      ) : (
        onBuscar && (
          <button type="button" onClick={onBuscar} className="mt-2 inline-flex cursor-pointer items-center gap-1.5 text-xs text-acento-texto hover:underline">
            <Search className="size-3.5" /> Buscar en sus redes
          </button>
        )
      )}
      {error && <p className="mt-2 text-xs text-peligro">{error}</p>}
    </div>
  )
}
