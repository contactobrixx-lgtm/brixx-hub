import { useEffect } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { CartaVista } from '../features/cartas/CartaVista'
import { TiendaVista } from '../features/cartas/TiendaVista'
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

  // La tienda usa Inter Tight (fina, de marca de lujo de deporte) e IBM Plex Mono (etiquetas técnicas)
  const tienda = carta?.tipo === 'tienda'
  useEffect(() => {
    if (!tienda) return
    const fuente = document.createElement('link')
    fuente.rel = 'stylesheet'
    fuente.href = 'https://fonts.googleapis.com/css2?family=Inter+Tight:wght@300;400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap'
    document.head.appendChild(fuente)
    return () => fuente.remove()
  }, [tienda])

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
  if (carta.tipo === 'tienda') return <TiendaVista c={carta} inicial={query.get('p')} />
  return <CartaVista c={carta} inicial={query.get('p')} />
}
