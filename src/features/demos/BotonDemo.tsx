import { useState } from 'react'
import { ExternalLink, ImagePlus, Loader2, RotateCw, Wand2 } from 'lucide-react'
import type { DemoArmada } from '../../types/db'
import { demoColgada, linkDemo } from './useDemos'
import { errorLegible } from '../../lib/format'
import { BotonIcono } from '../../components/ui/BotonIcono'

/** El cliente pidió cambios desde su link de revisión en la última semana */
const pidioElCliente = (d: DemoArmada) => d.revisiones.some((r) => r.autor === 'cliente' && Date.now() - new Date(r.fecha).getTime() < 7 * 864e5)

/**
 * Íconos de cada solución de la carpeta: "Crear demo" → "Armando demo…" (~1 min) → "Ver demo" (link público)
 * + material y "Otra versión". Si falló o se cortó, "Reintentar". El nombre aparece al pasar el cursor.
 */
export function BotonDemo({ demo, onArmar, onMaterial }: { demo: DemoArmada | undefined; onArmar: () => Promise<void>; onMaterial?: () => void }) {
  const [pidiendo, setPidiendo] = useState(false)
  const pedir = async () => {
    setPidiendo(true)
    try {
      await onArmar()
    } finally {
      setPidiendo(false)
    }
  }
  // Solo íconos: el nombre aparece al pasar el cursor
  if (pidiendo || (demo?.estado === 'armando' && !demoColgada(demo)))
    return (
      <BotonIcono nombre="Armando demo… (~1 min)" tono="tenue" deshabilitado>
        <Loader2 className="size-4 animate-spin" />
      </BotonIcono>
    )
  if (demo?.estado === 'lista')
    return (
      <span className="flex items-center gap-0.5">
        <BotonIcono nombre="Ver demo" href={linkDemo(demo)}>
          <ExternalLink className="size-4" />
        </BotonIcono>
        {onMaterial && (
          <BotonIcono
            nombre={
              pidioElCliente(demo)
                ? 'Material · el cliente pidió cambios'
                : demo.material.length
                  ? `Material (${demo.material.length})`
                  : 'Material y link de revisión'
            }
            tono="tenue"
            onClick={onMaterial}
          >
            <ImagePlus className="size-4" />
            {pidioElCliente(demo) && <span className="absolute top-0.5 right-0.5 size-2 rounded-full bg-naranja" />}
          </BotonIcono>
        )}
        <BotonIcono nombre="Otra versión" tono="tenue" onClick={pedir}>
          <RotateCw className="size-4" />
        </BotonIcono>
      </span>
    )
  if (demo && (demo.estado === 'error' || demoColgada(demo)))
    return (
      <BotonIcono nombre={`No salió · Reintentar${demo.error ? ` (${errorLegible(demo.error)})` : ''}`} tono="peligro" onClick={pedir}>
        <RotateCw className="size-4" />
      </BotonIcono>
    )
  return (
    <BotonIcono nombre="Crear demo" onClick={pedir}>
      <Wand2 className="size-4" />
    </BotonIcono>
  )
}
