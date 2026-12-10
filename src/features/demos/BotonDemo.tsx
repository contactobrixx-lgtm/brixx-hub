import { useState } from 'react'
import { ExternalLink, ImagePlus, Loader2, RotateCw, Wand2 } from 'lucide-react'
import type { DemoArmada } from '../../types/db'
import { demoColgada, linkDemo } from './useDemos'
import { errorLegible } from '../../lib/format'

/** El cliente pidió cambios desde su link de revisión en la última semana */
const pidioElCliente = (d: DemoArmada) => d.revisiones.some((r) => r.autor === 'cliente' && Date.now() - new Date(r.fecha).getTime() < 7 * 864e5)

/**
 * Botón de cada solución de la carpeta: "Armar demo" → "Armando demo…" (~1 min) → "Ver demo" (link público)
 * + "Otra versión". Si falló o se cortó, "Reintentar".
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
  const clase = 'inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-[13px] font-semibold transition-colors'

  if (pidiendo || (demo?.estado === 'armando' && !demoColgada(demo)))
    return (
      <span className={`${clase} cursor-default text-tenue`} title="Claude está armando la demo: tarda alrededor de un minuto">
        <Loader2 className="size-3.5 animate-spin" /> Armando demo…
      </span>
    )
  if (demo?.estado === 'lista')
    return (
      <span className="flex items-center gap-0.5">
        <a href={linkDemo(demo)} target="_blank" rel="noreferrer" className={`${clase} text-acento-texto hover:bg-acento-tenue`}>
          <ExternalLink className="size-3.5" /> Ver demo
        </a>
        {onMaterial && (
          <button
            type="button"
            onClick={onMaterial}
            className={`${clase} text-tenue hover:bg-hover hover:text-texto`}
            title="Subir fotos, bocetos o planos del cliente para que Claude mejore la demo (y videos 3D)"
          >
            <ImagePlus className="size-3.5" />
            {demo.material.length ? <span>{demo.material.length}</span> : <span className="sr-only">Material</span>}
            {pidioElCliente(demo) && <span className="size-2 rounded-full bg-naranja" title="El cliente pidió cambios en los últimos días" />}
          </button>
        )}
        <button type="button" onClick={pedir} className={`${clase} text-tenue hover:bg-hover hover:text-texto`} title="Armar otra versión de la demo">
          <RotateCw className="size-3.5" />
          <span className="sr-only">Otra versión</span>
        </button>
      </span>
    )
  if (demo && (demo.estado === 'error' || demoColgada(demo)))
    return (
      <button type="button" onClick={pedir} className={`${clase} text-peligro hover:bg-peligro-tenue`} title={errorLegible(demo.error) || 'Se cortó'}>
        <RotateCw className="size-3.5" /> No salió · Reintentar
      </button>
    )
  return (
    <button type="button" onClick={pedir} className={`${clase} text-acento-texto hover:bg-acento-tenue`} title="Claude arma una demo web de esta solución con los datos de la carpeta">
      <Wand2 className="size-3.5" /> Armar demo
    </button>
  )
}
