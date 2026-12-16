import { useCallback, useEffect, useRef, useState } from 'react'
import { Loader2, Mic, RotateCcw, Send, Sparkles, Square, X } from 'lucide-react'
import { corregirPropuesta, restaurarTextosPropuesta, type CorreccionPropuesta } from './useCotizador'
import { useReconocimientoVoz } from '../asistente/useReconocimientoVoz'
import { errorLegible } from '../../lib/format'
import { ConEnlaces } from '../../components/ui/ConEnlaces'

/** Nombre de cada hoja (data-hoja de PropuestaImprimible) */
const NOMBRE_HOJA: Record<string, string> = {
  portada: 'Portada',
  punto: 'Dónde está hoy',
  redes: 'Redes y competencia',
  servicios: 'Qué incluye cada etapa',
  seguridad: 'Seguridad',
  inversion: 'Resumen de la inversión',
  conclusion: 'Conclusión',
}

const EJEMPLOS: Record<string, string> = {
  portada: 'Ej.: la introducción más corta y directa',
  punto: 'Ej.: el segundo dolor, que hable de las cotizaciones por WhatsApp',
  redes: 'Ej.: sacá esta hoja, o cambiá el título del primer hallazgo',
  servicios: 'Ej.: el catálogo como etapa 2 aparte, con el precio del hub',
  seguridad: 'Ej.: sacá el punto de los dos administradores',
  inversion: 'Ej.: que el pago se pueda hacer en 3 cuotas',
  conclusion: 'Ej.: el último "después", más concreto',
}

/** La hoja que está en el medio de la pantalla (y su número) */
function hojaVisible(): { clave: string; n: number; el: HTMLElement } | null {
  const hojas = [...document.querySelectorAll<HTMLElement>('[data-hoja]')]
  if (!hojas.length) return null
  const medio = window.innerHeight * 0.45
  let mejor = 0
  let distancia = Infinity
  hojas.forEach((el, i) => {
    const r = el.getBoundingClientRect()
    const d = r.top <= medio && r.bottom >= medio ? 0 : Math.min(Math.abs(r.top - medio), Math.abs(r.bottom - medio))
    if (d < distancia) {
      distancia = d
      mejor = i
    }
  })
  return { clave: hojas[mejor].dataset.hoja ?? '', n: mejor + 1, el: hojas[mejor] }
}

/**
 * "Corregir con IA": botón flotante que acompaña el scroll y sabe en qué hoja está parado el socio. Se le escribe
 * (o dicta) un cambio y Claude corrige solo eso: textos y, en borrador o enviada, precios, etapas y opcionales (la carpeta
 * y el pipeline lo siguen); con "Deshacer" vuelve atrás.
 * Abajo, "Rehacer todo con la carpeta" reescribe la propuesta entera (lo que antes era "Rehacer los textos").
 */
export function CorregirPropuesta({
  id,
  recargar,
  rehacerTodo,
  ocupado,
}: {
  id: string
  recargar: () => Promise<void> | void
  rehacerTodo: () => void
  /** Claude está reescribiendo todo: no se corrige mientras tanto */ ocupado: boolean
}) {
  const [abierto, setAbierto] = useState(false)
  const [hoja, setHoja] = useState<{ clave: string; n: number } | null>(null)
  const [pedido, setPedido] = useState('')
  const [trabajando, setTrabajando] = useState(false)
  const [resultado, setResultado] = useState<CorreccionPropuesta | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [confirmarTodo, setConfirmarTodo] = useState(false)
  const activa = useRef<HTMLElement | null>(null)
  const campo = useRef<HTMLTextAreaElement>(null)
  const voz = useReconocimientoVoz((t) => setPedido((p) => (p.trim() ? `${p.trim()} ${t}` : t)))

  // Sigue el scroll: qué hoja está en el medio de la pantalla (y, con el panel abierto, la marca)
  useEffect(() => {
    let cuadro = 0
    const medir = () => {
      cuadro = 0
      const h = hojaVisible()
      if (!h) return
      setHoja((prev) => (prev?.clave === h.clave && prev.n === h.n ? prev : { clave: h.clave, n: h.n }))
      if (activa.current !== h.el) {
        activa.current?.classList.remove('hoja-activa')
        activa.current = h.el
      }
      h.el.classList.toggle('hoja-activa', abierto)
    }
    const pedir = () => {
      if (!cuadro) cuadro = requestAnimationFrame(medir)
    }
    medir()
    const t = window.setTimeout(medir, 600) // las hojas terminan de acomodarse (fuentes, zoom)
    window.addEventListener('scroll', pedir, { passive: true })
    window.addEventListener('resize', pedir)
    return () => {
      cancelAnimationFrame(cuadro)
      window.clearTimeout(t)
      window.removeEventListener('scroll', pedir)
      window.removeEventListener('resize', pedir)
      activa.current?.classList.remove('hoja-activa')
    }
  }, [abierto])

  useEffect(() => {
    if (!abierto) return
    campo.current?.focus()
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && !trabajando && setAbierto(false)
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [abierto, trabajando])

  const enviar = useCallback(async () => {
    const texto = pedido.trim()
    if (!texto || trabajando || ocupado) return
    if (voz.escuchando) voz.cancelar()
    setTrabajando(true)
    setError(null)
    setResultado(null)
    try {
      // Lo que se ve en la hoja (también los rótulos fijos), así Claude puede cambiar cualquier texto
      const visibles = (hojaVisible()?.el.innerText ?? '').replace(/\n{3,}/g, '\n\n').slice(0, 8000)
      const r = await corregirPropuesta(id, hoja?.clave ?? '', texto, visibles)
      setResultado(r)
      if (r.cambios.length) {
        setPedido('')
        await recargar()
      }
    } catch (e) {
      setError(errorLegible(e instanceof Error ? e.message : 'No se pudo corregir.'))
    } finally {
      setTrabajando(false)
    }
  }, [pedido, trabajando, ocupado, id, hoja, recargar, voz])

  const deshacer = async () => {
    if (!resultado?.antes) return
    setTrabajando(true)
    setError(null)
    try {
      await restaurarTextosPropuesta(id, resultado.antes)
      setResultado({ respuesta: 'Listo, la dejé como estaba antes de ese cambio.', cambios: [], antes: null })
      await recargar()
    } catch (e) {
      setError(errorLegible(e instanceof Error ? e.message : 'No se pudo deshacer.'))
    } finally {
      setTrabajando(false)
    }
  }

  const nombre = hoja ? (NOMBRE_HOJA[hoja.clave] ?? 'Propuesta') : 'Propuesta'

  return (
    <div className="no-print fixed right-4 bottom-4 z-50 flex flex-col items-end gap-2 sm:right-6 sm:bottom-6">
      {abierto && (
        <div className="w-[360px] max-w-[calc(100vw-2rem)] rounded-2xl border border-borde bg-superficie p-4 shadow-2xl">
          <div className="mb-3 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 font-semibold text-texto">
                <Sparkles className="size-4 text-acento-texto" /> Corregir con IA
              </p>
              <p className="mt-0.5 truncate text-xs text-tenue">
                Estás en la hoja {hoja?.n ?? '—'} · <span className="text-acento-texto">{nombre}</span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setAbierto(false)}
              disabled={trabajando}
              className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg text-tenue hover:bg-hover hover:text-texto"
              aria-label="Cerrar"
            >
              <X className="size-4" />
            </button>
          </div>

          <div className="relative">
            <textarea
              ref={campo}
              value={voz.escuchando && voz.parcial ? `${pedido} ${voz.parcial}`.trim() : pedido}
              onChange={(e) => setPedido(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault()
                  void enviar()
                }
              }}
              rows={3}
              disabled={trabajando}
              placeholder={EJEMPLOS[hoja?.clave ?? ''] ?? 'Qué querés cambiar en esta hoja'}
              className="w-full resize-none rounded-[10px] border border-borde bg-fondo px-3 py-2.5 pr-11 text-sm text-texto placeholder:text-tenue focus:border-acento focus:outline-none"
            />
            {voz.disponible && (
              <button
                type="button"
                onClick={() => (voz.escuchando ? voz.terminar() : voz.escuchar())}
                disabled={trabajando}
                className={`absolute right-2 bottom-3 grid size-8 cursor-pointer place-items-center rounded-lg ${voz.escuchando ? 'bg-peligro-tenue text-peligro' : 'text-tenue hover:bg-hover hover:text-texto'}`}
                aria-label={voz.escuchando ? 'Terminar de dictar' : 'Dictar'}
                title={voz.escuchando ? 'Terminar de dictar' : 'Dictar'}
              >
                {voz.escuchando ? <Square className="size-3.5" /> : <Mic className="size-4" />}
              </button>
            )}
          </div>

          <div className="mt-2 flex items-center justify-between gap-2">
            <span
              className="text-xs text-tenue"
              title="Cambia textos, precios, etapas y opcionales (la carpeta y el pipeline se actualizan). Sumar o sacar servicios, en el formulario."
            >
              Textos, precios y etapas.
            </span>
            <button
              type="button"
              onClick={() => void enviar()}
              disabled={!pedido.trim() || trabajando || ocupado}
              className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-[11px] bg-acento px-4 text-sm font-semibold text-white hover:bg-acento-fuerte disabled:cursor-not-allowed disabled:opacity-55"
            >
              {trabajando ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
              {trabajando ? 'Corrigiendo…' : 'Aplicar'}
            </button>
          </div>

          {(resultado || error) && (
            <div className="mt-3 rounded-xl border border-borde bg-elevada p-3 text-sm">
              {error ? (
                <p className="text-peligro">
                  <ConEnlaces texto={error} />
                </p>
              ) : (
                <>
                  <p className="text-suave">{resultado?.respuesta}</p>
                  {resultado?.antes != null && (
                    <button
                      type="button"
                      onClick={() => void deshacer()}
                      disabled={trabajando}
                      className="mt-2 inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-acento-texto hover:underline disabled:opacity-55"
                    >
                      <RotateCcw className="size-3.5" /> Deshacer
                    </button>
                  )}
                </>
              )}
            </div>
          )}

          <div className="mt-3 border-t border-borde pt-3">
            <button
              type="button"
              onClick={() => {
                // Reescribe toda la propuesta con la carpeta: se confirma con un segundo toque
                if (!confirmarTodo) return setConfirmarTodo(true)
                setConfirmarTodo(false)
                rehacerTodo()
              }}
              onBlur={() => setConfirmarTodo(false)}
              disabled={trabajando || ocupado}
              className="cursor-pointer text-xs text-tenue hover:text-texto disabled:opacity-55"
              title="Solo si cambió mucho la carpeta del cliente: reescribe todos los textos (no toca precios)"
            >
              {ocupado ? 'Reescribiendo todo con la carpeta…' : confirmarTodo ? 'Reemplaza todos los textos: tocá de nuevo' : 'Rehacer todo con la carpeta'}
            </button>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setAbierto((a) => !a)}
        className="flex h-12 cursor-pointer items-center gap-2 rounded-full bg-acento pr-4 pl-3.5 text-sm font-semibold text-white shadow-xl hover:bg-acento-fuerte"
        title="Corregir esta hoja con IA"
      >
        {trabajando || ocupado ? <Loader2 className="size-5 animate-spin" /> : <Sparkles className="size-5" />}
        <span className="max-w-[46vw] truncate">{abierto ? 'Corregir con IA' : `IA · Hoja ${hoja?.n ?? ''} · ${nombre}`}</span>
      </button>
    </div>
  )
}
