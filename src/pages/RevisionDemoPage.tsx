import { useEffect } from 'react'
import { useParams } from 'react-router-dom'
import { DemoArmada } from '../features/demos/DemoArmada'
import { PanelRevision } from '../features/demos/PanelRevision'
import { useDemoRevision } from '../features/demos/useDemos'
import { PantallaCarga } from '../components/ui/Spinner'
import { useFuenteDemo } from './DemoPublicaPage'

/**
 * /r/:clave — link de revisión que se le manda al cliente: la misma landing (/d/:token) con un panel para pedir
 * cambios y sumar fotos, videos, planos o renders. Claude la actualiza sola y la página se refresca al terminar.
 * Sin sesión: lo valida el token de revisión de la demo.
 */
export function RevisionDemoPage() {
  const { clave } = useParams()
  const { demo, cargando, aplicando, subir, enviar } = useDemoRevision(clave)
  useFuenteDemo()

  useEffect(() => {
    if (demo?.contenido) document.title = `${demo.contenido.marca.nombre} · revisión`
  }, [demo?.contenido])

  if (cargando) return <PantallaCarga />
  if (!demo?.contenido)
    return (
      <div className="grid min-h-dvh place-items-center bg-fondo p-6 text-center">
        <div>
          <p className="text-lg font-semibold">Este link de revisión no está disponible.</p>
          <p className="mt-1 text-sm text-tenue">Puede que haya cambiado: pedile uno nuevo a quien te lo mandó.</p>
        </div>
      </div>
    )
  return (
    <>
      <DemoArmada c={demo.contenido} material={demo.material} videos={demo.videos} />
      <PanelRevision idioma={demo.contenido.idioma} revisiones={demo.revisiones} aplicando={aplicando} subir={subir} enviar={enviar} />
    </>
  )
}
