import { useState } from 'react'
import { Plus } from 'lucide-react'
import type { Herramienta } from '../types/db'
import { PageHeader } from '../components/layout/PageHeader'
import { Button } from '../components/ui/Button'
import { EmptyState } from '../components/ui/EmptyState'
import { ErrorBox } from '../components/ui/ErrorBox'
import { PantallaCarga } from '../components/ui/Spinner'
import { useHerramientas } from '../features/herramientas/useHerramientas'
import { HerramientaCard } from '../features/herramientas/HerramientaCard'
import { HerramientaForm } from '../features/herramientas/HerramientaForm'
import { useServicios } from '../features/cotizador/useCotizador'

/** Proyectos → Herramientas: los productos de brixx que se venden a clientes por suscripción */
export function HerramientasPage() {
  const { herramientas, cargando, error, guardar, eliminar, siguienteOrden } = useHerramientas()
  const { filas: servicios } = useServicios()
  const [editando, setEditando] = useState<Herramienta | null>(null)
  const [abierto, setAbierto] = useState(false)

  const abrir = (h: Herramienta | null) => {
    setEditando(h)
    setAbierto(true)
  }

  return (
    <div className="mx-auto w-full max-w-[1240px] px-4 pt-6 pb-16 md:px-10 md:pt-8">
      <PageHeader
        titulo="Herramientas"
        subtitulo="Lo que vendemos como producto: herramientas con IA que los clientes usan con suscripción mensual."
        acciones={
          <Button onClick={() => abrir(null)}>
            <Plus className="size-4" /> Nueva herramienta
          </Button>
        }
      />
      {error && <ErrorBox mensaje={error} />}
      {cargando ? (
        <PantallaCarga />
      ) : herramientas.length === 0 ? (
        <EmptyState
          titulo="Todavía no hay herramientas"
          texto="Cargá la primera: para quién es, qué resuelve, cómo se cobra y sus funciones."
          accion={
            <Button onClick={() => abrir(null)}>
              <Plus className="size-4" /> Nueva herramienta
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
          {herramientas.map((h) => (
            <HerramientaCard key={h.id} h={h} servicio={servicios.find((s) => s.id === h.servicio_id)} onEditar={() => abrir(h)} />
          ))}
        </div>
      )}
      {abierto && (
        <HerramientaForm
          herramienta={editando}
          servicios={servicios}
          siguienteOrden={siguienteOrden()}
          onGuardar={guardar}
          onEliminar={eliminar}
          onCerrar={() => setAbierto(false)}
        />
      )}
    </div>
  )
}
