import { useEffect, useState, type ReactNode } from 'react'
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { GripVertical } from 'lucide-react'
import type { Sintesis } from '../../types/db'
import { cn } from '../../components/ui/cn'

/**
 * "Soluciones que le proponemos" agrupadas por etapa: las soluciones que empiezan con "Etapa N:" van juntas en el
 * bloque de esa etapa (cada una separada), con "Etapa N" en azul. Los bloques se arrastran desde la manija y se
 * sueltan sobre otro para tomar su lugar; al soltar, las etapas se renumeran y se guarda el orden en la carpeta.
 * Las soluciones sin "Etapa N:" van al final, en un bloque que no se mueve.
 */
export type Solucion = Sintesis['soluciones'][number]

const PREFIJO = /^\s*etapa\s+(\d+)\s*[:.\-–—]\s*/i

/** El texto de la solución sin "Etapa N:" (las demos se vinculan por este texto, así no se pierden al renumerar) */
export function sinEtapa(texto: string) {
  return texto.replace(PREFIJO, '').trim()
}

interface Grupo {
  id: string
  numero: number | null
  items: Solucion[]
}

function agrupar(soluciones: Solucion[]): Grupo[] {
  const grupos: Grupo[] = []
  const sueltas: Solucion[] = []
  for (const s of soluciones) {
    const m = s.solucion.match(PREFIJO)
    if (!m) {
      sueltas.push(s)
      continue
    }
    const n = Number(m[1])
    const g = grupos.find((x) => x.numero === n)
    if (g) g.items.push(s)
    else grupos.push({ id: `etapa-${n}`, numero: n, items: [s] })
  }
  if (sueltas.length) grupos.push({ id: 'sin-etapa', numero: null, items: sueltas })
  return grupos
}

/** Vuelve a la lista plana con las etapas numeradas 1, 2, 3… en el orden de los bloques */
function aplanar(grupos: Grupo[]): Solucion[] {
  let k = 0
  return grupos.flatMap((g) => {
    if (g.numero === null) return g.items
    k += 1
    return g.items.map((s) => ({ ...s, solucion: `Etapa ${k}: ${sinEtapa(s.solucion)}` }))
  })
}

export function SolucionesEtapas({
  soluciones,
  servicio,
  acciones,
  onReordenar,
}: {
  soluciones: Solucion[]
  /** El servicio de cada solución (pastilla del catálogo + costo): va en la primera línea, al lado de "Etapa N" */
  servicio: (s: Solucion) => ReactNode
  /** Los botones de cada solución (demo, ver, empezar): a la derecha de la primera línea */
  acciones: (s: Solucion) => ReactNode
  onReordenar: (nuevas: Solucion[]) => Promise<void>
}) {
  const [lista, setLista] = useState(soluciones)
  const [arrastrando, setArrastrando] = useState<string | null>(null)
  useEffect(() => setLista(soluciones), [soluciones])

  const grupos = agrupar(lista)
  const numerados = grupos.filter((g) => g.numero !== null)
  const sensores = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }),
    useSensor(KeyboardSensor),
  )

  const soltar = (e: DragEndEvent) => {
    setArrastrando(null)
    const desde = String(e.active.id)
    const hasta = e.over ? String(e.over.id) : null
    if (!hasta || hasta === desde) return
    const orden = [...numerados]
    const i = orden.findIndex((g) => g.id === desde)
    const j = orden.findIndex((g) => g.id === hasta)
    if (i === -1 || j === -1) return
    const [movido] = orden.splice(i, 1)
    orden.splice(j, 0, movido)
    const nuevas = aplanar([...orden, ...grupos.filter((g) => g.numero === null)])
    const antes = lista
    setLista(nuevas)
    onReordenar(nuevas).catch(() => setLista(antes))
  }

  let k = 0
  const visibles = grupos.map((g) => ({ ...g, etiqueta: g.numero === null ? 'Sin etapa' : `Etapa ${++k}` }))
  const activo = visibles.find((g) => g.id === arrastrando)

  return (
    <DndContext sensors={sensores} onDragStart={(e) => setArrastrando(String(e.active.id))} onDragCancel={() => setArrastrando(null)} onDragEnd={soltar}>
      <ul className="flex flex-col gap-2.5">
        {visibles.map((g) => (
          <BloqueEtapa key={g.id} id={g.id} etiqueta={g.etiqueta} movible={g.numero !== null && numerados.length > 1}>
            {(asa) =>
              g.items.map((s, i) => (
                <div key={i} className={cn(i > 0 && 'mt-3 border-t border-borde pt-3')}>
                  {/* Línea 1: Etapa N (solo en el primer servicio; en los demás queda el lugar para que todo se alinee),
                      el servicio con su costo y, a la derecha, los botones. Línea 2: la descripción. */}
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
                    <span className={cn('w-[78px] shrink-0 items-center gap-1', i === 0 ? 'flex' : 'hidden sm:flex')}>
                      {i === 0 && (
                        <>
                          {asa}
                          <span className="text-sm font-semibold whitespace-nowrap text-acento-texto">{g.etiqueta}</span>
                        </>
                      )}
                    </span>
                    {/* En el celular: Etapa N y los botones arriba, el servicio en su propia línea y después la descripción */}
                    <span className="order-3 flex min-w-0 basis-full flex-wrap items-center gap-2 text-sm sm:order-none sm:flex-1 sm:basis-auto">
                      {servicio(s)}
                    </span>
                    <span className="order-2 ml-auto flex shrink-0 flex-wrap items-center justify-end gap-0.5 sm:order-none">{acciones(s)}</span>
                  </div>
                  <p className="mt-1.5 text-sm leading-snug text-suave sm:pl-[86px]">{conMayuscula(sinEtapa(s.solucion))}</p>
                </div>
              ))
            }
          </BloqueEtapa>
        ))}
      </ul>
      <DragOverlay dropAnimation={null}>
        {activo && (
          <div className="rounded-xl border border-acento bg-elevada px-4 py-3 text-sm font-semibold text-acento-texto shadow-lg">
            {activo.etiqueta}
          </div>
        )}
      </DragOverlay>
    </DndContext>
  )
}

/** La descripción sin "Etapa N:" arranca en minúscula: se muestra con la primera letra en mayúscula */
const conMayuscula = (t: string) => t.charAt(0).toLocaleUpperCase('es') + t.slice(1)

function BloqueEtapa({
  id,
  etiqueta,
  movible,
  children,
}: {
  id: string
  etiqueta: string
  movible: boolean
  /** Recibe la manija para arrastrar la etapa, que va en la primera línea, antes de "Etapa N" */
  children: (asa: ReactNode) => ReactNode
}) {
  const drag = useDraggable({ id, disabled: !movible })
  const drop = useDroppable({ id, disabled: !movible })
  return (
    <li
      ref={drop.setNodeRef}
      className={cn(
        'rounded-xl bg-elevada p-3.5 transition-[opacity,box-shadow]',
        drag.isDragging && 'opacity-40',
        drop.isOver && !drag.isDragging && 'ring-2 ring-acento',
      )}
    >
      {children(
        movible ? (
          <button
            ref={drag.setNodeRef}
            type="button"
            {...drag.attributes}
            {...drag.listeners}
            aria-label={`Mover ${etiqueta}`}
            title="Arrastrar para cambiar el orden de las etapas"
            className="-ml-1 flex size-6 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-tenue hover:bg-superficie hover:text-suave focus-visible:ring-2 focus-visible:ring-acento active:cursor-grabbing"
          >
            <GripVertical className="size-4" />
          </button>
        ) : null,
      )}
    </li>
  )
}
