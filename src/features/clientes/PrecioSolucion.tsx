import { useEffect, useRef, useState } from 'react'
import { Loader2, Pencil, Sparkles } from 'lucide-react'
import type { PrecioSolucion as Precio } from '../../types/db'

const monto = (p: Precio) => `USD ${p.implementacion.toLocaleString('es-AR')}${p.mensual ? ` + ${p.mensual.toLocaleString('es-AR')}/mes` : ''}`

/**
 * El costo de una solución en la carpeta: lo estima el hub (con el mercado y el tipo de intervención) y se puede editar
 * tocándolo. Editado a mano queda fijo (el hub ya no lo vuelve a estimar); "Que lo estime el hub" lo devuelve al agente.
 */
export function PrecioSolucion({
  precio,
  estimando,
  catalogo,
  guardar,
  reestimar,
}: {
  precio: Precio | null | undefined
  estimando: boolean
  /** El precio del catálogo, de referencia mientras no hay estimación */
  catalogo: string | null
  guardar: (p: Precio) => Promise<void>
  reestimar: () => Promise<void>
}) {
  const [abierto, setAbierto] = useState(false)
  const [impl, setImpl] = useState('')
  const [mes, setMes] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const caja = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    if (!abierto) return
    const fuera = (e: MouseEvent) => !caja.current?.contains(e.target as Node) && setAbierto(false)
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && setAbierto(false)
    document.addEventListener('mousedown', fuera)
    window.addEventListener('keydown', tecla)
    return () => {
      document.removeEventListener('mousedown', fuera)
      window.removeEventListener('keydown', tecla)
    }
  }, [abierto])

  const abrir = () => {
    setImpl(String(precio?.implementacion ?? ''))
    setMes(String(precio?.mensual ?? ''))
    setError(null)
    setAbierto(true)
  }

  const hacer = async (accion: () => Promise<void>) => {
    setGuardando(true)
    setError(null)
    try {
      await accion()
      setAbierto(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar.')
    } finally {
      setGuardando(false)
    }
  }

  if (!precio && estimando)
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-tenue">
        <Loader2 className="size-3.5 animate-spin" /> Estimando costo…
      </span>
    )

  return (
    <span ref={caja} className="relative inline-flex">
      <button
        type="button"
        onClick={abrir}
        className="group inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-md px-1 text-suave hover:bg-superficie hover:text-texto"
        title={precio ? `${precio.manual ? 'Puesto a mano' : 'Estimado por el hub'}${precio.razon ? `: ${precio.razon}` : ''}. Tocá para editar.` : 'Tocá para poner el costo'}
      >
        {precio ? monto(precio) : <span className="text-tenue">{catalogo ? `${catalogo} (catálogo)` : 'Sin costo'}</span>}
        {precio && !precio.manual && <Sparkles className="size-3 text-acento-texto opacity-70" aria-label="Estimado por el hub" />}
        <Pencil className="size-3 opacity-0 transition-opacity group-hover:opacity-60" />
      </button>

      {abierto && (
        <span className="absolute top-full left-0 z-30 mt-1.5 block w-[280px] max-w-[80vw] rounded-xl border border-borde bg-superficie p-3 shadow-xl">
          <span className="grid grid-cols-2 gap-2">
            <label className="block text-xs text-tenue">
              Implementación (USD)
              <input
                autoFocus
                inputMode="numeric"
                value={impl}
                onChange={(e) => setImpl(e.target.value.replace(/[^\d]/g, ''))}
                className="mt-1 h-9 w-full rounded-lg border border-borde bg-fondo px-2.5 text-sm text-texto focus:border-acento focus:outline-none"
              />
            </label>
            <label className="block text-xs text-tenue">
              Por mes (USD)
              <input
                inputMode="numeric"
                value={mes}
                onChange={(e) => setMes(e.target.value.replace(/[^\d]/g, ''))}
                className="mt-1 h-9 w-full rounded-lg border border-borde bg-fondo px-2.5 text-sm text-texto focus:border-acento focus:outline-none"
              />
            </label>
          </span>
          {precio?.razon && (
            <span className="mt-2 block text-xs leading-snug text-tenue">
              {precio.manual ? 'Antes: ' : 'Por qué: '}
              {precio.razon}
            </span>
          )}
          {error && <span className="mt-2 block text-xs text-peligro">{error}</span>}
          <span className="mt-3 flex items-center justify-between gap-2">
            <button
              type="button"
              disabled={guardando}
              onClick={() => void hacer(reestimar)}
              className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-acento-texto hover:underline disabled:opacity-50"
              title="Vuelve a estimar este costo con el mercado y el tipo de intervención"
            >
              <Sparkles className="size-3.5" /> Que lo estime el hub
            </button>
            <button
              type="button"
              disabled={guardando || impl === ''}
              onClick={() =>
                void hacer(() =>
                  guardar({
                    implementacion: Number(impl) || 0,
                    mensual: Number(mes) || 0,
                    moneda: 'USD',
                    razon: precio?.razon ?? '',
                    manual: true,
                    fecha: new Date().toISOString(),
                  }),
                )
              }
              className="h-8 cursor-pointer rounded-lg bg-acento px-3 text-xs font-semibold text-white hover:bg-acento-fuerte disabled:opacity-50"
            >
              {guardando ? 'Guardando…' : 'Guardar'}
            </button>
          </span>
        </span>
      )}
    </span>
  )
}
