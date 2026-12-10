import { useEffect } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { CartaVista } from '../features/cartas/CartaVista'
import { useCartaPublica } from '../features/cartas/useCartas'
import { PantallaCarga } from '../components/ui/Spinner'
import { useFuenteDemo } from './DemoPublicaPage'

/** /c/:token — la carta 3D de un bar, sin iniciar sesión (QR de la mesa, Instagram, ficha de Demos web) */
export function CartaPublicaPage() {
  const { token } = useParams()
  const { carta, cargando } = useCartaPublica(token)
  const [query] = useSearchParams()
  useFuenteDemo()

  useEffect(() => {
    if (carta) document.title = `${carta.titulo} · ${carta.tipo === 'tienda' ? 'Tienda' : 'Carta'}`
  }, [carta])

  if (cargando) return <PantallaCarga />
  if (!carta)
    return (
      <div className="grid min-h-dvh place-items-center bg-fondo p-6 text-center">
        <div>
          <p className="text-lg font-semibold">Este link no está disponible.</p>
          <p className="mt-1 text-sm text-tenue">Puede que todavía se esté armando o que el link haya cambiado.</p>
        </div>
      </div>
    )
  return <CartaVista c={carta} inicial={query.get('p')} />
}
