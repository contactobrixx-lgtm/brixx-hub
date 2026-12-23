import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import type { Prospecto, Reunion } from '../../types/db'
import type { useReuniones } from './useReuniones'
import { useGrabaciones } from '../grabaciones/useGrabaciones'
import { useMiembros } from '../pipeline/useProspectos'
import { armarEventos, type Evento } from './eventos'
import { MesGrid } from './MesGrid'
import { Agenda } from './Agenda'
import { ReunionForm, type BorradorReunion } from './ReunionForm'
import { useAuth } from '../../auth/AuthProvider'
import { Button } from '../../components/ui/Button'
import { Segmentado } from '../../components/ui/Badge'
import { ErrorBox } from '../../components/ui/ErrorBox'
import { MESES, hoyISO } from '../../lib/format'

type Vista = 'semana' | 'mes'

/**
 * El calendario de Inicio: reuniones y próximas acciones del pipeline, por semana o por mes (en el celular, la lista de
 * lo que viene). Tocar un día agenda una reunión; tocar una próxima acción la agenda como reunión. Reemplaza a la página
 * Calendario: `/calendario?agendar=1&…` llega acá como `/inicio?agendar=1&…`.
 */
export function AgendaInicio({ reuniones, prospectos }: { reuniones: ReturnType<typeof useReuniones>; prospectos: Prospecto[] }) {
  const { miembro } = useAuth()
  const miembros = useMiembros()
  const { filas: grabaciones } = useGrabaciones()
  const [vista, setVista] = useState<Vista>('semana')
  const [base, setBase] = useState(() => new Date())
  const [formAbierto, setFormAbierto] = useState(false)
  const [editando, setEditando] = useState<Reunion | null>(null)
  const [borrador, setBorrador] = useState<BorradorReunion | null>(null)

  const nueva = (b: BorradorReunion) => {
    setEditando(null)
    setBorrador(b)
    setFormAbierto(true)
  }

  // ?agendar=1&titulo=…&fecha=…&prospecto=…: el formulario prellenado (desde una grabación o una carpeta)
  const [params, setParams] = useSearchParams()
  useEffect(() => {
    if (!params.get('agendar')) return
    nueva({ fecha: params.get('fecha') || hoyISO(), titulo: params.get('titulo') ?? undefined, prospecto_id: params.get('prospecto') })
    const resto = new URLSearchParams(params)
    for (const k of ['agendar', 'fecha', 'titulo', 'prospecto']) resto.delete(k)
    setParams(resto, { replace: true })
  }, [params, setParams])

  const eventos = useMemo(() => armarEventos(reuniones.filas, prospectos), [reuniones.filas, prospectos])
  const proximos = useMemo(() => eventos.filter((e) => e.fecha >= hoyISO()).slice(0, 10), [eventos])

  const abrirEvento = (e: Evento) => {
    if (e.tipo === 'reunion') {
      setEditando(e.reunion)
      setBorrador(null)
      setFormAbierto(true)
    } else nueva({ fecha: e.fecha, prospecto_id: e.prospecto.id, titulo: e.titulo })
  }

  const mover = (delta: number) =>
    setBase((b) => (vista === 'mes' ? new Date(b.getFullYear(), b.getMonth() + delta, 1) : new Date(b.getFullYear(), b.getMonth(), b.getDate() + delta * 7)))
  const titulo = useMemo(() => {
    const mes = (d: Date) => MESES[d.getMonth()].replace(/^./, (c) => c.toUpperCase())
    if (vista === 'mes') return `${mes(base)} ${base.getFullYear()}`
    const lunes = new Date(base)
    lunes.setDate(base.getDate() - ((base.getDay() + 6) % 7))
    const domingo = new Date(lunes)
    domingo.setDate(lunes.getDate() + 6)
    return lunes.getMonth() === domingo.getMonth()
      ? `${lunes.getDate()} al ${domingo.getDate()} de ${MESES[lunes.getMonth()]}`
      : `${lunes.getDate()} de ${MESES[lunes.getMonth()]} al ${domingo.getDate()} de ${MESES[domingo.getMonth()]}`
  }, [vista, base])

  return (
    <section id="agenda" className="min-w-0 scroll-mt-6 rounded-2xl border border-borde bg-superficie p-4 md:p-5">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-[19px] font-bold">Agenda</h2>
        <div className="hidden items-center gap-2 md:flex">
          <span className="text-sm font-semibold text-suave">{titulo}</span>
          <Button variant="secundario" size="sm" onClick={() => setBase(new Date())}>
            Hoy
          </Button>
          <Button variant="secundario" size="icono" onClick={() => mover(-1)} aria-label="Anterior">
            <ChevronLeft className="size-[18px]" />
          </Button>
          <Button variant="secundario" size="icono" onClick={() => mover(1)} aria-label="Siguiente">
            <ChevronRight className="size-[18px]" />
          </Button>
          <Segmentado
            valor={vista}
            onChange={setVista}
            opciones={[
              { valor: 'semana', label: 'Semana' },
              { valor: 'mes', label: 'Mes' },
            ]}
          />
        </div>
        <Button size="icono" onClick={() => nueva({ fecha: hoyISO() })} aria-label="Nueva reunión" title="Nueva reunión">
          <Plus className="size-[18px]" />
        </Button>
      </div>
      {reuniones.error && (
        <div className="mb-3">
          <ErrorBox mensaje={reuniones.error} />
        </div>
      )}
      {/* compu: la semana o el mes; celular: lo que viene */}
      <div className="hidden md:block">
        <MesGrid mes={vista === 'mes' ? new Date(base.getFullYear(), base.getMonth(), 1) : base} semana={vista === 'semana'} eventos={eventos} onDia={(fecha) => nueva({ fecha })} onEvento={abrirEvento} />
        <div className="mt-2.5 flex gap-4 text-[13px] text-tenue">
          <span className="flex items-center gap-1.5">
            <i className="size-2.5 rounded-sm bg-acento" /> Reunión
          </span>
          <span className="flex items-center gap-1.5">
            <i className="size-2.5 rounded-sm bg-borde-fuerte" /> Próxima acción (tocala para agendarla)
          </span>
        </div>
      </div>
      <div className="md:hidden">
        <Agenda eventos={proximos} onEvento={abrirEvento} vacio="No hay nada agendado." compacta />
      </div>

      <ReunionForm
        abierto={formAbierto}
        reunion={editando}
        borrador={borrador}
        grabaciones={editando ? grabaciones.filter((g) => g.reunion_id === editando.id) : []}
        prospectos={prospectos}
        miembros={miembros}
        emailActual={miembro?.email ?? ''}
        onCerrar={() => setFormAbierto(false)}
        onGuardar={reuniones.guardar}
        onEliminar={reuniones.eliminar}
      />
    </section>
  )
}
