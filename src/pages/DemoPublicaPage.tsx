import { useEffect } from 'react'
import { useParams } from 'react-router-dom'
import { DemoArmada } from '../features/demos/DemoArmada'
import { useDemoPublica } from '../features/demos/useDemos'
import { PantallaCarga } from '../components/ui/Spinner'

/**
 * /d/:token — demo armada por Claude desde la carpeta del cliente. Se abre sin iniciar sesión,
 * así se le puede mandar el link al cliente; también la abre la ficha de Demos web.
 */
/** noindex + la serif fina de los títulos de la demo (look premium) */
export function useFuenteDemo() {
  useEffect(() => {
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex, nofollow'
    document.head.appendChild(meta)
    const fuente = document.createElement('link')
    fuente.rel = 'stylesheet'
    fuente.href = 'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;500;600&display=swap'
    document.head.appendChild(fuente)
    return () => {
      meta.remove()
      fuente.remove()
    }
  }, [])
}

export function DemoPublicaPage() {
  const { token } = useParams()
  const { demo, cargando } = useDemoPublica(token)

  useFuenteDemo()

  // Demo hecha a mano en /material/ (por ejemplo, un catálogo): el link de siempre lleva ahí
  const pagina = demo?.contenido?.pagina
  const propia = typeof pagina === 'string' && pagina.startsWith('/material/') ? pagina : null
  useEffect(() => {
    if (propia) window.location.replace(propia)
  }, [propia])

  useEffect(() => {
    if (demo && !propia) document.title = `${demo.contenido.marca.nombre} · ${demo.contenido.marca.eslogan}`
  }, [demo, propia])

  if (cargando || propia) return <PantallaCarga />
  if (!demo?.contenido)
    return (
      <div className="grid min-h-dvh place-items-center bg-fondo p-6 text-center">
        <div>
          <p className="text-lg font-semibold">Esta demo no está disponible.</p>
          <p className="mt-1 text-sm text-tenue">Puede que todavía se esté armando o que el link haya cambiado.</p>
        </div>
      </div>
    )
  return <DemoArmada c={demo.contenido} material={demo.material} videos={demo.videos} />
}
