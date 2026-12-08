import { useRef, useState } from 'react'
import { NavLink } from 'react-router-dom'
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import type { LucideIcon } from 'lucide-react'
import { cn } from '../ui/cn'

export interface ItemMenu {
  to: string
  label: string
  icono: LucideIcon
}

/**
 * Menú lateral de la compu con las secciones arrastrables: se agarra una sección y se suelta sobre otra para
 * ponerla en su lugar. El título "Proyectos" también se mueve como una fila más, así una sección puede pasar
 * de un grupo al otro. El orden se recuerda en este navegador; las secciones nuevas aparecen en su lugar de siempre.
 */
const CLAVE = 'brixx-menu-orden'
const SEPARADOR = '__proyectos'

function leer(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(CLAVE) ?? '[]')
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []
  } catch {
    return []
  }
}

function guardar(orden: string[]) {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(orden))
  } catch {
    /* sin almacenamiento: vale mientras la página está abierta */
  }
}

/** Orden de siempre (estudio, separador, proyectos) con lo guardado encima; lo que no estaba guardado va en su lugar */
function ordenar(base: string[], guardado: string[]): string[] {
  const vigentes = guardado.filter((id) => base.includes(id))
  const res = [...vigentes]
  base.forEach((id, i) => {
    if (res.includes(id)) return
    // Se inserta después del que lo precedía en el orden de siempre (o al principio)
    const antes = base.slice(0, i).reverse().find((x) => res.includes(x))
    res.splice(antes ? res.indexOf(antes) + 1 : 0, 0, id)
  })
  return res
}

export function MenuLateral({ estudio, proyectos }: { estudio: ItemMenu[]; proyectos: ItemMenu[] }) {
  const base = [...estudio.map((i) => i.to), SEPARADOR, ...proyectos.map((i) => i.to)]
  const [orden, setOrden] = useState<string[]>(() => leer())
  const [arrastrando, setArrastrando] = useState<string | null>(null)
  // Después de soltar, el navegador puede mandar un clic: no tiene que navegar
  const recienSoltado = useRef(false)
  const lista = ordenar(base, orden)
  const porRuta = new Map([...estudio, ...proyectos].map((i) => [i.to, i]))

  const sensores = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))

  const soltar = (e: DragEndEvent) => {
    setArrastrando(null)
    recienSoltado.current = true
    setTimeout(() => (recienSoltado.current = false), 50)
    const desde = String(e.active.id)
    const hasta = e.over ? String(e.over.id) : null
    if (!hasta || hasta === desde) return
    const ids = [...lista]
    ids.splice(ids.indexOf(desde), 1)
    ids.splice(lista.indexOf(hasta), 0, desde)
    setOrden(ids)
    guardar(ids)
  }

  const activo = arrastrando ? (arrastrando === SEPARADOR ? 'Proyectos' : porRuta.get(arrastrando)?.label) : null

  return (
    <DndContext sensors={sensores} onDragStart={(e) => setArrastrando(String(e.active.id))} onDragCancel={() => setArrastrando(null)} onDragEnd={soltar}>
      <nav
        className="flex flex-col gap-1"
        onClickCapture={(e) => {
          if (recienSoltado.current) {
            e.preventDefault()
            e.stopPropagation()
          }
        }}
      >
        {lista.map((id) => {
          if (id === SEPARADOR) return <Fila key={id} id={id} separador />
          const item = porRuta.get(id)
          return item ? <Fila key={id} id={id} item={item} /> : null
        })}
      </nav>
      <DragOverlay dropAnimation={null}>
        {activo && <div className="rounded-[10px] border border-acento bg-elevada px-3 py-2.5 text-sm font-medium shadow-lg">{activo}</div>}
      </DragOverlay>
    </DndContext>
  )
}

function Fila({ id, item, separador }: { id: string; item?: ItemMenu; separador?: boolean }) {
  const drag = useDraggable({ id })
  const drop = useDroppable({ id })
  const ref = (el: HTMLElement | null) => {
    drag.setNodeRef(el)
    drop.setNodeRef(el)
  }
  const marca = drop.isOver && !drag.isDragging
  // Sin el sensor de teclado: Enter tiene que seguir abriendo la sección
  const comun = cn( drag.isDragging && 'opacity-40', marca && 'ring-2 ring-acento ring-inset')

  if (separador)
    return (
      <span
        ref={ref}
        {...drag.attributes}
        {...drag.listeners}
        title="Arrastrar para mover"
        className={cn('mt-5 mb-1 cursor-grab rounded-md px-3 py-0.5 text-xs font-semibold text-tenue active:cursor-grabbing', comun)}
      >
        Proyectos
      </span>
    )

  const Icono = item!.icono
  return (
    <NavLink
      ref={ref}
      to={item!.to}
      {...drag.attributes}
      {...drag.listeners}
      role="link"
      className={({ isActive }) =>
        cn(
          'flex min-h-[42px] items-center gap-2.5 rounded-[10px] px-3 font-medium transition-colors',
          isActive ? 'bg-superficie text-texto ring-1 ring-borde ring-inset' : 'text-suave hover:bg-elevada',
          comun,
        )
      }
    >
      <Icono className="size-[18px] shrink-0" strokeWidth={1.8} />
      {item!.label}
    </NavLink>
  )
}
