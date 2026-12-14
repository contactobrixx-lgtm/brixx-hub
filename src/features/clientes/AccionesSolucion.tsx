import { useState } from 'react'
import { CheckCircle2, Circle, Eye, Loader2, Play, RotateCw } from 'lucide-react'
import type { QuienSolucion, SolucionTrabajo } from '../../types/db'
import { Modal } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { ErrorBox } from '../../components/ui/ErrorBox'
import { cn } from '../../components/ui/cn'
import { errorLegible } from '../../lib/format'
import type { useSoluciones } from './useSoluciones'

const QUIEN: Record<QuienSolucion, string> = { cliente: 'Cliente', brixx: 'brixx', sistema: 'Automático', equipo: 'Su equipo' }
const clase = 'inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-[13px] font-semibold transition-colors'

/**
 * Botones "Ver" (flujo paso a paso) y "Empezar" (checklist de implementación, solo con la propuesta aceptada) de una
 * solución de la carpeta. Abren una hoja lateral; la primera vez Claude lo arma (~15 s) y después queda guardado.
 */
export function AccionesSolucion({
  solucion,
  servicio,
  ver,
  empezar,
  soluciones,
}: {
  /** Texto de la solución sin "Etapa N:" */
  solucion: string
  servicio: string | null
  ver: boolean
  empezar: boolean
  soluciones: ReturnType<typeof useSoluciones>
}) {
  const [abierta, setAbierta] = useState<'ver' | 'empezar' | null>(null)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fila = soluciones.filas.find((f) => f.solucion === solucion)
  const hecho = fila?.checklist?.filter((t) => t.hecho).length ?? 0
  const total = fila?.checklist?.length ?? 0

  const abrir = async (modo: 'ver' | 'empezar', rehacer = false) => {
    setAbierta(modo)
    setError(null)
    const ya = modo === 'ver' ? fila?.flujo : fila?.checklist?.length
    if (ya && !rehacer) return
    setCargando(true)
    try {
      await soluciones.pedir(modo === 'ver' ? 'flujo_solucion' : 'empezar_solucion', solucion, servicio, rehacer)
    } catch (e) {
      setError(errorLegible(e instanceof Error ? e.message : 'No se pudo armar.'))
    } finally {
      setCargando(false)
    }
  }

  return (
    <>
      <span className="flex items-center gap-0.5">
        {ver && (
          <button type="button" onClick={() => abrir('ver')} className={`${clase} text-acento-texto hover:bg-acento-tenue`} title="Cómo funciona esta solución, paso a paso">
            <Eye className="size-3.5" /> Ver
          </button>
        )}
        {empezar && (
          <button type="button" onClick={() => abrir('empezar')} className={`${clase} text-ok hover:bg-ok-tenue`} title="Checklist para implementarla">
            <Play className="size-3.5" /> {total ? `Empezar · ${hecho}/${total}` : 'Empezar'}
          </button>
        )}
      </span>

      <Modal
        abierto={abierta !== null}
        onCerrar={() => setAbierta(null)}
        titulo={abierta === 'empezar' ? 'Empezar la implementación' : 'Cómo funciona'}
        subtitulo={servicio ?? undefined}
        pie={
          <Button variant="secundario" size="sm" onClick={() => abierta && abrir(abierta, true)} disabled={cargando}>
            <RotateCw className="size-4" /> Rehacer con la carpeta
          </Button>
        }
      >
        <p className="mb-4 text-sm text-tenue">{solucion}</p>
        {cargando ? (
          <p className="flex items-center gap-2 text-sm text-suave">
            <Loader2 className="size-4 animate-spin" /> Claude lo está armando con la carpeta del cliente…
          </p>
        ) : error ? (
          <ErrorBox mensaje={error} />
        ) : abierta === 'ver' && fila?.flujo ? (
          <Flujo flujo={fila.flujo} />
        ) : abierta === 'empezar' && fila?.checklist?.length ? (
          <Checklist fila={fila} onTildar={(i) => soluciones.tildar(fila, i).catch((e) => setError(e instanceof Error ? e.message : 'No se pudo guardar.'))} />
        ) : null}
      </Modal>
    </>
  )
}

function Flujo({ flujo }: { flujo: NonNullable<SolucionTrabajo['flujo']> }) {
  return (
    <div>
      <p className="mb-4 leading-snug">{flujo.resumen}</p>
      <ol className="flex flex-col gap-3">
        {flujo.pasos.map((p, i) => (
          <li key={i} className="flex gap-3 rounded-xl bg-elevada p-3.5">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-acento-tenue text-sm font-bold text-acento-texto">{i + 1}</span>
            <div className="min-w-0">
              <p className="font-semibold leading-snug">{p.titulo}</p>
              <p className="mt-0.5 text-sm text-suave">{p.detalle}</p>
              <span className="mt-1.5 inline-block text-xs text-tenue">{QUIEN[p.quien] ?? p.quien}</span>
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-4 rounded-xl border border-borde p-3.5 text-sm">
        <b className="text-acento-texto">Resultado: </b>
        {flujo.resultado}
      </p>
    </div>
  )
}

function Checklist({ fila, onTildar }: { fila: SolucionTrabajo; onTildar: (i: number) => void }) {
  const tareas = fila.checklist ?? []
  const hechas = tareas.filter((t) => t.hecho).length
  return (
    <div>
      <p className="mb-3 text-sm text-suave">
        {hechas} de {tareas.length} hechas. La primera pendiente queda como próxima acción de la carpeta si no había otra.
      </p>
      <ul className="flex flex-col gap-2">
        {tareas.map((t, i) => (
          <li key={i}>
            <button
              type="button"
              onClick={() => onTildar(i)}
              className="flex w-full cursor-pointer gap-3 rounded-xl bg-elevada p-3.5 text-left hover:bg-hover"
              aria-pressed={t.hecho}
            >
              {t.hecho ? <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-ok" /> : <Circle className="mt-0.5 size-5 shrink-0 text-tenue" />}
              <span className="min-w-0">
                <span className={cn('block font-semibold leading-snug', t.hecho && 'text-tenue line-through')}>{t.tarea}</span>
                <span className="mt-0.5 block text-sm text-suave">{t.detalle}</span>
                <span className="mt-1.5 block text-xs text-tenue">
                  {QUIEN[t.quien] ?? t.quien} · {t.plazo}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
