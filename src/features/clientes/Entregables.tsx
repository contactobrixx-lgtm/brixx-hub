import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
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
import { GripHorizontal } from 'lucide-react'
import { cn } from '../../components/ui/cn'

/**
 * Los bloques de "Entregables" de la carpeta, acomodados para que no queden huecos: en la compu se reparten en
 * columnas (cada bloque va a la columna más corta, en el orden elegido) y el último de cada columna se estira hasta
 * el fondo del contorno. En el celular, una fila que se desliza hacia el costado. Cada bloque se arrastra desde la
 * manija de arriba y se suelta sobre otro para ponerlo en su lugar; el orden se recuerda en este navegador.
 */
export interface BloqueEntregable {
  id: string
  titulo: string
  contenido: ReactNode
}

const CLAVE = 'brixx-entregables-orden'
const GAP = 12

function leerOrden(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(CLAVE) ?? '[]')
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []
  } catch {
    return []
  }
}

function guardarOrden(orden: string[]) {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(orden))
  } catch {
    /* sin almacenamiento: el orden vale solo mientras la página está abierta */
  }
}

/** Ordena los bloques según lo guardado (los nuevos van al final, en su orden de siempre) */
function ordenar(bloques: BloqueEntregable[], orden: string[]) {
  const pos = (id: string) => {
    const i = orden.indexOf(id)
    return i === -1 ? orden.length + bloques.findIndex((b) => b.id === id) : i
  }
  return [...bloques].sort((a, b) => pos(a.id) - pos(b.id))
}

/** Columnas según el ancho del contorno: 1 (fila deslizable), 2 en tablet, 3 en la compu */
function useColumnas(ref: React.RefObject<HTMLElement | null>) {
  const [n, setN] = useState(1)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const medir = () => {
      const w = window.innerWidth
      setN(w >= 1024 ? 3 : w >= 768 ? 2 : 1)
    }
    medir()
    const ro = new ResizeObserver(medir)
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref])
  return n
}

export function Entregables({ bloques }: { bloques: BloqueEntregable[] }) {
  const contorno = useRef<HTMLDivElement>(null)
  const columnas = useColumnas(contorno)
  const [orden, setOrden] = useState<string[]>(() => leerOrden())
  const [altos, setAltos] = useState<Record<string, number>>({})
  const [arrastrando, setArrastrando] = useState<string | null>(null)
  const lista = ordenar(bloques, orden)

  const sensores = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }),
    useSensor(KeyboardSensor),
  )

  const medido = useCallback((id: string, alto: number) => setAltos((a) => (a[id] === alto ? a : { ...a, [id]: alto })), [])

  const soltar = (e: DragEndEvent) => {
    setArrastrando(null)
    const desde = String(e.active.id)
    const hasta = e.over ? String(e.over.id) : null
    if (!hasta || hasta === desde) return
    const ids = lista.map((b) => b.id)
    const i = ids.indexOf(desde)
    const j = ids.indexOf(hasta)
    if (i === -1 || j === -1) return
    ids.splice(i, 1)
    ids.splice(j, 0, desde)
    setOrden(ids)
    guardarOrden(ids)
  }

  // Reparto: cada bloque a la columna más corta (con lo que mide su contenido, sin estirar)
  const grupos: BloqueEntregable[][] = Array.from({ length: columnas }, () => [])
  if (columnas > 1) {
    const total = Array(columnas).fill(0)
    for (const b of lista) {
      const k = total.indexOf(Math.min(...total))
      grupos[k].push(b)
      total[k] += (altos[b.id] ?? 200) + GAP
    }
  }

  const activo = lista.find((b) => b.id === arrastrando)

  return (
    <DndContext sensors={sensores} onDragStart={(e) => setArrastrando(String(e.active.id))} onDragCancel={() => setArrastrando(null)} onDragEnd={soltar}>
      <div ref={contorno}>
        {columnas === 1 ? (
          <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-1">
            {lista.map((b) => (
              <Bloque key={b.id} b={b} onAlto={medido} className="shrink-0 basis-full snap-start" />
            ))}
          </div>
        ) : (
          <div className="flex items-stretch" style={{ gap: GAP }}>
            {grupos.map((g, k) => (
              <div key={k} className="flex min-w-0 flex-1 flex-col" style={{ gap: GAP }}>
                {g.map((b, i) => (
                  <Bloque key={b.id} b={b} onAlto={medido} className={i === g.length - 1 ? 'flex-1' : undefined} />
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
      <DragOverlay dropAnimation={null}>
        {activo && (
          <div className="rounded-xl border border-acento bg-elevada px-4 py-3 text-sm font-semibold shadow-lg">{activo.titulo}</div>
        )}
      </DragOverlay>
    </DndContext>
  )
}

/** Un bloque: la caja (que se estira) con la manija y el contenido (que se mide sin estirar) */
function Bloque({ b, onAlto, className }: { b: BloqueEntregable; onAlto: (id: string, alto: number) => void; className?: string }) {
  const drag = useDraggable({ id: b.id })
  const drop = useDroppable({ id: b.id })
  const interior = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = interior.current
    if (!el) return
    const ro = new ResizeObserver(() => onAlto(b.id, Math.round(el.offsetHeight)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [b.id, onAlto])

  return (
    <div
      ref={drop.setNodeRef}
      className={cn(
        'relative min-w-0 rounded-xl border border-borde bg-fondo transition-[opacity,box-shadow]',
        drag.isDragging && 'opacity-40',
        drop.isOver && !drag.isDragging && 'ring-2 ring-acento',
        className,
      )}
    >
      <button
        ref={drag.setNodeRef}
        type="button"
        {...drag.attributes}
        {...drag.listeners}
        aria-label={`Mover ${b.titulo}`}
        title="Arrastrar para mover"
        className="absolute top-0.5 left-1/2 z-10 flex h-4 w-12 -translate-x-1/2 cursor-grab touch-none items-center justify-center rounded-md text-tenue opacity-60 hover:bg-elevada hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-acento active:cursor-grabbing"
      >
        <GripHorizontal className="size-4" />
      </button>
      {/* Cada bloque trae su propia caja: acá se la saca y queda la de afuera, más oscura y con menos aire */}
      <div
        ref={interior}
        className="p-3.5 [&>section]:rounded-none [&>section]:border-0 [&>section]:bg-transparent [&>section]:p-0 [&>section_h2]:text-base"
      >
        {b.contenido}
      </div>
    </div>
  )
}
