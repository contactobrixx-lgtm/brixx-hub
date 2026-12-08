import { useMemo, useState } from 'react'
import { Plus } from 'lucide-react'
import { ETAPAS_TABLERO, ETAPAS_ABIERTAS, ETAPAS_GANADAS, type Etapa, type Moneda, type Prospecto } from '../types/db'
import { useMiembros, useProspectos } from '../features/pipeline/useProspectos'
import { useDemosParaSelector } from '../features/fichas/useFichas'
import { Tablero } from '../features/pipeline/Tablero'
import { useLinksPipeline } from '../features/pipeline/useLinksPipeline'
import { ProspectoForm } from '../features/pipeline/ProspectoForm'
import { useAuth } from '../auth/AuthProvider'
import { PageHeader } from '../components/layout/PageHeader'
import { Button } from '../components/ui/Button'
import { Segmentado } from '../components/ui/Badge'
import { cn } from '../components/ui/cn'
import { ESTILO_ETAPA } from '../features/pipeline/etapas'
import { ErrorBox } from '../components/ui/ErrorBox'
import { PantallaCarga } from '../components/ui/Spinner'
import { ETAPA_LABEL, formatMonto } from '../lib/format'


/** Solo las etapas de clientes que ya pagan muestran el total; en el resto, el precio está en cada tarjeta */
const CON_TOTAL: Etapa[] = ['implementacion', 'mantenimiento']

function sumar(lista: Prospecto[]) {
  const suma: Partial<Record<Moneda, number>> = {}
  const mes: Partial<Record<Moneda, number>> = {}
  for (const p of lista) {
    if (p.valor_estimado != null) suma[p.moneda] = (suma[p.moneda] ?? 0) + Number(p.valor_estimado)
    if (p.valor_mensual) mes[p.moneda_mensual ?? p.moneda] = (mes[p.moneda_mensual ?? p.moneda] ?? 0) + Number(p.valor_mensual)
  }
  return [
    Object.entries(suma).map(([m, v]) => formatMonto(v, m as Moneda)).join(' · '),
    ...Object.entries(mes).map(([m, v]) => `+ ${formatMonto(v, m as Moneda)}/mes`),
  ]
    .filter(Boolean)
    .join(' ')
}

export function PipelinePage() {
  const { miembro } = useAuth()
  const { prospectos, cargando, error, guardar, eliminar, mover, ordenAlFinal } = useProspectos()
  const miembros = useMiembros()
  const demos = useDemosParaSelector()
  const links = useLinksPipeline(prospectos)

  const [responsable, setResponsable] = useState('')
  const [formAbierto, setFormAbierto] = useState(false)
  const [editando, setEditando] = useState<Prospecto | null>(null)
  const [etapaNueva, setEtapaNueva] = useState<Etapa>('contacto')

  const visibles = useMemo(
    () =>
      responsable
        ? prospectos.filter((p) => p.responsable?.toLowerCase() === responsable.toLowerCase())
        : prospectos,
    [prospectos, responsable],
  )

  const abiertos = visibles.filter((p) => ETAPAS_ABIERTAS.includes(p.etapa))
  const ganados = visibles.filter((p) => ETAPAS_GANADAS.includes(p.etapa)).length
  const perdidos = visibles.filter((p) => p.etapa === 'perdido').length
  const tasa = ganados + perdidos ? Math.round((ganados / (ganados + perdidos)) * 100) : null

  const nuevo = (etapa: Etapa) => {
    setEditando(null)
    setEtapaNueva(etapa)
    setFormAbierto(true)
  }

  const onMover = async (id: string, etapa: Etapa, orden: number) => {
    const p = prospectos.find((x) => x.id === id)
    await mover(id, etapa, orden)
    // Al pasar a "perdido" pedimos el motivo
    if (p && etapa === 'perdido' && p.etapa !== 'perdido' && !p.motivo_perdida) {
      setEditando({ ...p, etapa, orden })
      setFormAbierto(true)
    }
  }

  return (
    <div className="flex h-full flex-col">
      <div className="px-4 pt-6 md:px-10 md:pt-8">
        <PageHeader
          titulo="Pipeline"
          subtitulo={`${abiertos.length} prospectos en curso${
            tasa != null ? ` · tasa de cierre ${tasa}%` : ''
          }. Arrastrá las tarjetas entre etapas.${perdidos ? ` Los perdidos (${perdidos}) están en Clientes.` : ''}`}
          acciones={
            <Button onClick={() => nuevo('contacto')}>
              <Plus className="size-[18px]" /> Agregar prospecto
            </Button>
          }
        />

        <div className="-mx-4 mb-5 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:grid md:grid-cols-5 md:overflow-visible md:px-0">
          {ETAPAS_TABLERO.map((etapa) => {
            const items = visibles.filter((p) => p.etapa === etapa)
            const est = ESTILO_ETAPA[etapa]
            return (
              <div key={etapa} className={cn('min-w-[118px] rounded-xl px-3.5 py-3', est.fondo)}>
                <small className={cn('block text-xs font-semibold', est.texto)}>{ETAPA_LABEL[etapa]}</small>
                <strong className={cn('tabular block font-display text-[26px] leading-tight font-bold', est.texto)}>
                  {items.length}
                </strong>
                <span className="tabular block truncate text-xs text-tenue">{(CON_TOTAL.includes(etapa) && sumar(items)) || '\u00a0'}</span>
              </div>
            )
          })}
        </div>

        {miembros.length > 1 && (
          <div className="mb-5">
            <Segmentado
              valor={responsable}
              onChange={setResponsable}
              opciones={[{ valor: '', label: 'Todos' }, ...miembros.map((m) => ({ valor: m.email, label: m.nombre }))]}
            />
          </div>
        )}
        {error && (
          <div className="mb-4">
            <ErrorBox mensaje={error} />
          </div>
        )}
      </div>

      {cargando ? (
        <PantallaCarga />
      ) : (
        <Tablero
          prospectos={visibles}
          miembros={miembros}
          links={links}
          onMover={onMover}
          onAbrir={(p) => {
            setEditando(p)
            setFormAbierto(true)
          }}
          onNuevo={nuevo}
        />
      )}

      <ProspectoForm
        abierto={formAbierto}
        prospecto={editando}
        etapaInicial={etapaNueva}
        miembros={miembros}
        demos={demos}
        emailActual={miembro?.email ?? ''}
        ordenAlFinal={ordenAlFinal}
        onCerrar={() => setFormAbierto(false)}
        onGuardar={guardar}
        onEliminar={eliminar}
      />
    </div>
  )
}
