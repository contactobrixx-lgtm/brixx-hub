import { useEffect, useRef, useState } from 'react'
import { FileText, Loader2, Plus, X } from 'lucide-react'
import type { MediaCliente as Media } from '../../types/db'
import { borrarMedia, subirMedia, urlsMedia } from './useClientes'

/**
 * Media del cliente, dentro de "Datos": la carta física actual (gastronomía), el logo, fotos de la marca o del local,
 * listas de precios en PDF. Se ve en miniaturas que abren el archivo; se suben varios a la vez y se sacan con la X.
 */
export function MediaCliente({ prospectoId, media, cambio }: { prospectoId: string; media: Media[]; cambio: (m: Media[]) => void }) {
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [subiendo, setSubiendo] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let vivo = true
    urlsMedia(media).then((u) => vivo && setUrls(u))
    return () => {
      vivo = false
    }
  }, [media])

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
        <span className="min-w-0 truncate text-xs text-tenue">Carta actual, logo, fotos de la marca o del local</span>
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
      {error && <p className="mt-2 text-xs text-peligro">{error}</p>}
    </div>
  )
}
