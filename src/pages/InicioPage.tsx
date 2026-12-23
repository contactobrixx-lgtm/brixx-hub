import { useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { AlertTriangle, Info, OctagonAlert } from 'lucide-react'
import { useDashboard, type Pendiente, type Periodo } from '../features/inicio/useDashboard'
import { GraficoMensual } from '../features/inicio/GraficoMensual'
import { MetasPanel } from '../features/inicio/MetasPanel'
import { MetasForm } from '../features/inicio/MetasForm'
import { AgendaInicio } from '../features/calendario/AgendaInicio'
import { FinanzasInicio } from '../features/finanzas/FinanzasInicio'
import { PropuestasInicio } from '../features/cotizador/PropuestasInicio'
import { useAuth } from '../auth/AuthProvider'
import { PageHeader } from '../components/layout/PageHeader'
import { Segmentado } from '../components/ui/Badge'
import { PantallaCarga } from '../components/ui/Spinner'
import { cn } from '../components/ui/cn'
import { MESES, formatUSD } from '../lib/format'

const PERIODOS: { valor: Periodo; label: string }[] = [
  { valor: 'mes', label: 'Este mes' },
  { valor: '6m', label: '6 meses' },
  { valor: 'anio', label: 'Este año' },
]

function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cn('min-w-0 rounded-2xl border border-borde bg-superficie p-5', className)}>{children}</section>
}

/** Un número del estudio: etiqueta, el valor grande y una línea de detalle */
function Kpi({ label, valor, detalle, oscuro, peligro, className }: { label: string; valor: string; detalle: string; oscuro?: boolean; peligro?: boolean; className?: string }) {
  return (
    <section className={cn('min-w-0 rounded-2xl p-4', oscuro ? 'bg-texto text-fondo' : 'border border-borde bg-superficie', className)}>
      <small className={cn('block truncate text-[13px] font-medium', oscuro ? 'opacity-75' : 'text-tenue')}>{label}</small>
      <strong className={cn('tabular mt-0.5 block truncate font-display text-[26px] leading-tight font-bold', peligro && 'text-peligro')}>{valor}</strong>
      <span className={cn('line-clamp-2 block text-[13px] leading-snug', oscuro ? 'opacity-75' : 'text-tenue')}>{detalle}</span>
    </section>
  )
}

function Dato({ label, valor, detalle }: { label: string; valor: string; detalle?: string }) {
  return (
    <div className="min-w-0">
      <span className="block truncate text-[13px] text-tenue">{label}</span>
      <b className="tabular block truncate text-lg">{valor}</b>
      {detalle && <span className="block truncate text-xs text-tenue">{detalle}</span>}
    </div>
  )
}

const ICONO_PENDIENTE = { peligro: OctagonAlert, aviso: AlertTriangle, info: Info }
const TONO_PENDIENTE = { peligro: 'text-peligro', aviso: 'text-aviso', info: 'text-acento-texto' }

function ItemPendiente({ p }: { p: Pendiente }) {
  const Icono = ICONO_PENDIENTE[p.tono]
  return (
    <Link to={p.ir} className="flex items-start gap-3 rounded-[10px] bg-elevada px-3 py-2.5 transition-colors hover:bg-hover">
      <Icono className={cn('mt-0.5 size-4 shrink-0', TONO_PENDIENTE[p.tono])} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{p.titulo}</span>
        <span className="block truncate text-[13px] text-tenue">{p.detalle}</span>
      </span>
    </Link>
  )
}

export function InicioPage() {
  const { miembro } = useAuth()
  const [periodo, setPeriodo] = useState<Periodo>('mes')
  const d = useDashboard(periodo)
  const [editarMetas, setEditarMetas] = useState(false)

  const etiquetaPeriodo =
    periodo === 'mes' ? `en ${MESES[new Date().getMonth()]}` : periodo === '6m' ? 'en los últimos 6 meses' : 'en lo que va del año'
  const primerNombre = miembro?.nombre.split(' ')[0]

  // Los links viejos (/calendario, /finanzas, los pendientes) llegan con #agenda o #finanzas: se baja hasta ahí
  const { hash, search } = useLocation()
  useEffect(() => {
    if (d.cargando) return
    const q = new URLSearchParams(search)
    const destino = hash.slice(1) || (q.has('propuestas') || q.has('abrir') || q.has('nueva') ? 'propuestas' : q.has('vista') || q.has('registrar') ? 'finanzas' : q.has('agendar') ? 'agenda' : '')
    if (destino) requestAnimationFrame(() => document.getElementById(destino)?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }, [hash, search, d.cargando])

  return (
    <div className="mx-auto w-full max-w-[1240px] px-4 pt-6 pb-16 md:px-10 md:pt-8">
      <PageHeader
        titulo={primerNombre ? `Hola, ${primerNombre}` : 'Inicio'}
        subtitulo="El estudio en un lugar: números, objetivos, agenda, pendientes, finanzas y propuestas (en dólares)."
        acciones={<Segmentado valor={periodo} onChange={setPeriodo} opciones={PERIODOS} />}
      />

      {d.cargando ? (
        <PantallaCarga />
      ) : (
        <div className="flex flex-col gap-4">
          {/* 1 · Números del período */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-6 lg:grid-cols-5">
            <Kpi
              oscuro
              className="sm:col-span-2 lg:col-span-1"
              label="Cobrado"
              valor={formatUSD(d.cobrado)}
              detalle={`Proyectos ${formatUSD(d.cobradoProyectos)} · abonos ${formatUSD(d.cobradoAbonos)}`}
            />
            <Kpi
              className="sm:col-span-2 lg:col-span-1"
              label="Costos"
              valor={formatUSD(d.costoTotal)}
              detalle={`Operación ${formatUSD(d.costoOperacion)} · adquisición ${formatUSD(d.costoAdquisicion)}`}
            />
            <Kpi
              className="sm:col-span-2 lg:col-span-1"
              label="Margen"
              valor={`${d.margen < 0 ? '−' : ''}${formatUSD(Math.abs(d.margen))}`}
              detalle={d.cobrado ? `${Math.round((d.margen / d.cobrado) * 100)}% de lo cobrado ${etiquetaPeriodo}` : `Sin cobros ${etiquetaPeriodo}`}
              peligro={d.margen < 0}
            />
            <Kpi label="Recurrente por mes" valor={formatUSD(d.mrr)} detalle="Abonos de clientes activos" className="sm:col-span-3 lg:col-span-1" />
            <Kpi label="Por cobrar" valor={formatUSD(d.porCobrar)} detalle="Saldos de propuestas aceptadas" className="col-span-2 sm:col-span-3 lg:col-span-1" />
          </div>

          {/* 2 · Objetivos y el mes a mes */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <MetasPanel mes={d.metasMes} trimestre={d.metasTrimestre} onEditar={() => setEditarMetas(true)} />
            <Panel className="flex flex-col">
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                <h2 className="text-[19px] font-bold">Mes a mes</h2>
                <span className="text-sm text-tenue">
                  ROAS <b className="tabular text-texto">{d.roas != null ? `${d.roas.toFixed(1)}x` : '—'}</b> · retorno{' '}
                  <b className="tabular text-texto">{d.retorno != null ? `${d.retorno.toFixed(1)}x` : '—'}</b>
                </span>
              </div>
              <div className="flex-1">
                <GraficoMensual datos={d.grafico} />
              </div>
              <div className="mt-4 grid grid-cols-3 gap-3 border-t border-borde pt-3">
                <Dato label="Clientes activos" valor={String(d.activos)} detalle={`${d.enImplementacion} implem. · ${d.enMantenimiento} mant.`} />
                <Dato label="Oportunidades" valor={formatUSD(d.valorPipeline)} detalle={`${d.abiertos} en curso`} />
                <Dato label="Tasa de cierre" valor={d.tasaCierre != null ? `${d.tasaCierre}%` : '—'} detalle="Ganados / cerrados" />
              </div>
            </Panel>
          </div>

          {/* 3 · Agenda (semana o mes) y lo que necesita una acción */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
            <AgendaInicio reuniones={d.reuniones} prospectos={d.prospectos} />
            <Panel className="flex flex-col">
              <h2 className="mb-1 text-[19px] font-bold">Pendientes</h2>
              <p className="mb-3 text-[13px] text-tenue">Lo que necesita una acción</p>
              {d.pendientes.length ? (
                <div className="flex max-h-[560px] flex-col gap-1.5 overflow-y-auto">
                  {d.pendientes.map((p, i) => (
                    <ItemPendiente key={i} p={p} />
                  ))}
                </div>
              ) : (
                <p className="py-4 text-center text-tenue">Todo al día.</p>
              )}
            </Panel>
          </div>

          {/* 4 · Cobros, costos y tipo de cambio */}
          <div className="mt-4">
            <FinanzasInicio
              cobros={d.cobros}
              costos={d.costos}
              tipoCambio={d.tipoCambio}
              guardarTipoCambio={d.guardarTipoCambio}
              prospectos={d.prospectos}
              cotizaciones={d.cotizaciones}
            />
          </div>

          {/* 5 · Propuestas y catálogo de servicios */}
          <div className="mt-4">
            <PropuestasInicio cotizaciones={d.tablaCotizaciones} servicios={d.tablaServicios} prospectos={d.prospectos} tipoCambio={d.tipoCambio} />
          </div>
        </div>
      )}

      <MetasForm
        abierto={editarMetas}
        metas={d.metas.filas}
        tasas={d.tasasIniciales}
        onCerrar={() => setEditarMetas(false)}
        onGuardar={async (metas, t) => {
          await d.metas.guardarVarias(metas)
          await d.guardarTasas(t)
        }}
      />
    </div>
  )
}
