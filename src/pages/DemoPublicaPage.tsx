import { useEffect } from 'react'
import { useParams } from 'react-router-dom'
import { DemoArmada } from '../features/demos/DemoArmada'
import { useDemoPublica } from '../features/demos/useDemos'
import { PantallaCarga } from '../components/ui/Spinner'

/**
 * /d/:token — demo armada por Claude desde la carpeta del cliente. Se abre sin iniciar sesión,
 * así se le puede mandar el link al cliente; también la abre la ficha de Demos web.
 */
export function DemoPublicaPage() {
  const { token } = useParams()
  const { demo, cargando } = useDemoPublica(token)

  useEffect(() => {
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex, nofollow'
    document.head.appendChild(meta)
    return () => meta.remove()
  }, [])

  useEffect(() => {
    if (demo) document.title = `${demo.contenido.marca.nombre} · ${demo.contenido.marca.eslogan}`
  }, [demo])

  if (cargando) return <PantallaCarga />
  if (!demo?.contenido)
    return (
      <div className="grid min-h-dvh place-items-center bg-fondo p-6 text-center">
        <div>
          <p className="text-lg font-semibold">Esta demo no está disponible.</p>
          <p className="mt-1 text-sm text-tenue">Puede que todavía se esté armando o que el link haya cambiado.</p>
        </div>
      </div>
    )
  return <DemoArmada c={demo.contenido} />
}
