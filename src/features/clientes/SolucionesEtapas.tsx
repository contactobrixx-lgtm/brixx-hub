import { useEffect, useRef, useState, type ReactNode } from 'react'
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
  pointerWithin,
  rectIntersection,
  type CollisionDetection,
  type DragEndEvent,
} from '@dnd-kit/core'
import { GripVertical } from 'lucide-react'
import type { Sintesis } from '../../types/db'
import { cn } from '../../components/ui/cn'

/**
 * "Soluciones que le proponemos" agrupadas por etapa: las soluciones que empiezan con "Etapa N:" van juntas en el
 * bloque de esa etapa (cada una separada), con "Etapa N" en azul. Cada solución se arrastra desde su manija (con su
 * servicio, costo, íconos y descripción) y se suelta sobre otra solución (va antes de ella, en esa etapa), sobre un
 * bloque (va al final de esa etapa) o sobre "Nueva etapa"; las etapas que quedan vacías se sacan, se renumera y se
 * guarda en la carpeta. Las soluciones sin "Etapa N:" van al final, en su bloque.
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
  const [arrastrando, setArrastrando] = useState<number | null>(null)
  // El ancho de los bloques: la solución que se arrastra se ve igual que en su bloque (la manija sola mide 24 px)
  const caja = useRef<HTMLUListElement>(null)
  const [ancho, setAncho] = useState(0)
  useEffect(() => setLista(soluciones), [soluciones])

  const grupos = agrupar(lista)
  const sensores = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }),
    useSensor(KeyboardSensor),
  )
  const indice = (s: Solucion) => lista.indexOf(s)

  const soltar = (e: DragEndEvent) => {
    setArrastrando(null)
    const desde = Number(String(e.active.id).replace('sol-', ''))
    const hasta = e.over ? String(e.over.id) : null
    const movida = lista[desde]
    if (!hasta || !movida || hasta === `sol-${desde}`) return
    // Saca la solución de su etapa y la pone en la de destino
    const gs = grupos.map((g) => ({ ...g, items: g.items.filter((x) => x !== movida) }))
    if (hasta === 'nueva-etapa') {
      const numero = Math.max(0, ...gs.map((g) => g.numero ?? 0)) + 1
      const sin = gs.findIndex((g) => g.numero === null)
      gs.splice(sin === -1 ? gs.length : sin, 0, { id: `etapa-${numero}`, numero, items: [movida] })
    } else if (hasta.startsWith('sol-')) {
      const otra = lista[Number(hasta.replace('sol-', ''))]
      const g = gs.find((x) => x.items.includes(otra))
      if (!g) return
      g.items.splice(g.items.indexOf(otra), 0, g.numero === null ? { ...movida, solucion: sinEtapa(movida.solucion) } : movida)
    } else {
      const g = gs.find((x) => x.id === hasta)
      if (!g) return
      g.items.push(g.numero === null ? { ...movida, solucion: sinEtapa(movida.solucion) } : movida)
    }
    const nuevas = aplanar(gs.filter((g) => g.items.length))
    if (nuevas.every((x, i) => x.solucion === lista[i]?.solucion && x.servicio_id === lista[i]?.servicio_id)) return
    const antes = lista
    setLista(nuevas)
    onReordenar(nuevas).catch(() => setLista(antes))
  }

  let k = 0
  const visibles = grupos.map((g) => ({ ...g, etiqueta: g.numero === null ? 'Sin etapa' : `Etapa ${++k}` }))
  const activa = arrastrando === null ? null : lista[arrastrando]
  const movible = lista.length > 1

  const fila = (s: Solucion, primera: boolean, etiqueta: string) => (
    <>
      {/* Línea 1, alineada arriba con la manija: Etapa N (solo en la primera), el servicio completo (sin cortes) con su
          costo y, a la derecha, los íconos. Si el costo no entra, baja debajo del servicio. Si el bloque es angosto
          (se mide el bloque, no la pantalla), la primera lleva Etapa N y los íconos arriba y el servicio debajo.
          Línea 2: la descripción, alineada a la izquierda con "Etapa N" (la manija va en el margen). */}
      <div className={cn('flex items-start gap-x-2.5 gap-y-1', primera && 'flex-wrap @md:flex-nowrap')}>
        {primera && <span className="flex h-7 shrink-0 items-center text-sm font-semibold whitespace-nowrap text-acento-texto">{etiqueta}</span>}
        <span
          className={cn(
            'flex min-h-7 min-w-0 flex-[0_1_auto] flex-wrap items-center gap-x-2 gap-y-1 text-sm',
            primera && 'order-last basis-full @md:order-none @md:basis-auto',
          )}
        >
          {servicio(s)}
        </span>
        <span className="-mr-1 ml-auto flex h-7 shrink-0 items-center gap-0.5">{acciones(s)}</span>
      </div>
      <p className="mt-1 text-sm leading-snug text-suave">{conMayuscula(sinEtapa(s.solucion))}</p>
    </>
  )

  return (
    <DndContext
      sensors={sensores}
      collisionDetection={debajo}
      onDragStart={(e) => {
        setAncho(caja.current?.offsetWidth ?? 0)
        setArrastrando(Number(String(e.active.id).replace('sol-', '')))
      }}
      onDragCancel={() => setArrastrando(null)}
      onDragEnd={soltar}
    >
      <ul ref={caja} className="flex flex-col gap-2.5">
        {visibles.map((g) => (
          <BloqueEtapa key={g.id} id={g.id} activo={arrastrando !== null}>
            {g.items.map((s, i) => (
              <FilaSolucion key={indice(s)} n={indice(s)} movible={movible} separada={i > 0} nombre={s.servicio || sinEtapa(s.solucion)}>
                {fila(s, i === 0, g.etiqueta)}
              </FilaSolucion>
            ))}
          </BloqueEtapa>
        ))}
        {arrastrando !== null && <NuevaEtapa />}
      </ul>
      <DragOverlay dropAnimation={null}>
        {activa && (
          <div className="@container -ml-6.5 rounded-xl border border-acento bg-elevada py-3 pr-3.5 pl-8 shadow-2xl" style={{ width: ancho || undefined }}>
            {fila(activa, true, (visibles.find((g) => g.items.includes(activa))?.etiqueta) ?? '')}
          </div>
        )}
      </DragOverlay>
    </DndContext>
  )
}

/** Lo que está bajo el puntero: primero una solución (va antes de ella), si no el bloque de la etapa o "Nueva etapa" */
const debajo: CollisionDetection = (args) => {
  const hits = pointerWithin(args)
  if (!hits.length) return rectIntersection(args)
  return [...hits].sort((a, b) => Number(!String(a.id).startsWith('sol-')) - Number(!String(b.id).startsWith('sol-')))
}

/** La descripción sin "Etapa N:" arranca en minúscula: se muestra con la primera letra en mayúscula */
const conMayuscula = (t: string) => t.charAt(0).toLocaleUpperCase('es') + t.slice(1)

/** Un bloque de etapa: recibe soluciones (van al final de la etapa) */
function BloqueEtapa({ id, activo, children }: { id: string; activo: boolean; children: ReactNode }) {
  const drop = useDroppable({ id })
  return (
    <li
      ref={drop.setNodeRef}
      className={cn('@container relative rounded-xl bg-elevada py-3 pr-3.5 pl-8 transition-shadow', activo && drop.isOver && 'ring-2 ring-acento')}
    >
      {children}
    </li>
  )
}

/** Una solución: se arrastra desde la manija del margen y recibe otras (van antes de ella) */
function FilaSolucion({ n, movible, separada, nombre, children }: { n: number; movible: boolean; separada: boolean; nombre: string; children: ReactNode }) {
  const id = `sol-${n}`
  const drag = useDraggable({ id, disabled: !movible })
  const drop = useDroppable({ id })
  return (
    <div
      ref={drop.setNodeRef}
      className={cn(
        'relative',
        separada && 'mt-2.5 border-t border-borde pt-2.5',
        drag.isDragging && 'opacity-35',
        drop.isOver && !drag.isDragging && 'before:absolute before:-top-1.5 before:right-0 before:-left-6 before:h-0.5 before:rounded-full before:bg-acento',
      )}
    >
      {/* La manija va en el margen izquierdo, a la altura de la primera línea */}
      {movible && (
        <button
          ref={drag.setNodeRef}
          type="button"
          {...drag.attributes}
          {...drag.listeners}
          aria-label={`Mover ${nombre}`}
          title="Arrastrar para pasarla a otra etapa"
          className={cn(
            'absolute -left-6.5 flex size-6 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-tenue hover:bg-superficie hover:text-suave focus-visible:ring-2 focus-visible:ring-acento active:cursor-grabbing',
            separada ? 'top-3' : 'top-0.5',
          )}
        >
          <GripVertical className="size-4" />
        </button>
      )}
      {children}
    </div>
  )
}

/** Mientras se arrastra: soltar acá arma una etapa nueva al final */
function NuevaEtapa() {
  const drop = useDroppable({ id: 'nueva-etapa' })
  return (
    <li
      ref={drop.setNodeRef}
      className={cn(
        'rounded-xl border border-dashed border-borde px-4 py-3 text-center text-sm text-tenue transition-colors',
        drop.isOver && 'border-acento bg-acento/10 text-acento-texto',
      )}
    >
      Soltá acá para armar una etapa nueva
    </li>
  )
}
