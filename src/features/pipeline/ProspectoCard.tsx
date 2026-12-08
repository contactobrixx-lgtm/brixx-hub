import { Circle, CircleCheck } from 'lucide-react'
import type { Miembro, Prospecto } from '../../types/db'
import { formatFecha, formatMonto, hoyISO, iniciales } from '../../lib/format'
import { cn } from '../../components/ui/cn'
import { ESTILO_ETAPA } from './etapas'
import { LinksTarjeta } from './LinksTarjeta'
import type { LinkCliente } from './useLinksPipeline'

interface Props {
  prospecto: Prospecto
  miembros: Miembro[]
  /** Propuestas, demos, fichas y videos del cliente (ícono de links) */
  links?: LinkCliente[]
  arrastrando?: boolean
  overlay?: boolean
}

export function ProspectoCard({ prospecto: p, miembros, links = [], arrastrando, overlay }: Props) {
  const responsable = miembros.find((m) => m.email.toLowerCase() === p.responsable?.toLowerCase())
  const abierto = p.etapa !== 'perdido'
  const hecha = !!p.proxima_accion_hecha
  const vencida = abierto && !hecha && !!p.fecha_proxima_accion && p.fecha_proxima_accion < hoyISO()
  const esHoy = abierto && !hecha && p.fecha_proxima_accion === hoyISO()

  return (
    <div
      className={cn(
        'rounded-xl border border-transparent bg-elevada p-3 text-left transition-[border-color,opacity]',
        'hover:border-borde-fuerte',
        arrastrando && 'opacity-30',
        overlay && 'rotate-[1.5deg] border-acento shadow-2xl',
      )}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] font-semibold">{p.empresa || p.nombre}</div>
          {/* Debajo: el contacto o, si no hay empresa aparte, de qué se trata */}
          {(p.empresa ? p.nombre : p.industria || p.rubro) && (
            <div className="truncate text-[13px] text-tenue">{p.empresa ? p.nombre : p.industria || p.rubro}</div>
          )}
        </div>
        {responsable && (
          <div
            className={cn(
              'grid size-7 shrink-0 place-items-center rounded-full text-[11px] font-semibold ring-1 ring-current/25 ring-inset',
              // Del color de la etapa: cambia sola al mover la tarjeta de columna
              p.etapa === 'contacto' ? 'bg-superficie' : ESTILO_ETAPA[p.etapa].fondo,
              ESTILO_ETAPA[p.etapa].texto,
            )}
            title={responsable.nombre}
          >
            {iniciales(responsable.nombre)}
          </div>
        )}
      </div>

      {(p.valor_estimado != null || p.servicio || links.length > 0) && (
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]">
          {p.valor_estimado != null && (
            <span className="tabular font-semibold text-texto">
              {Number(p.valor_estimado) === 0 ? <span className="font-medium text-tenue">A definir</span> : formatMonto(p.valor_estimado, p.moneda)}
              {p.valor_mensual != null && p.valor_mensual > 0 && (
                <span className="font-normal text-tenue"> + {formatMonto(p.valor_mensual, p.moneda_mensual ?? p.moneda)}/mes</span>
              )}
            </span>
          )}
          {p.servicio && <span className="min-w-0 max-w-full truncate text-suave">{p.servicio}</span>}
          {links.length > 0 && !overlay && (
            <span className="ml-auto shrink-0">
              <LinksTarjeta links={links} />
            </span>
          )}
        </div>
      )}

      {abierto && p.proxima_accion && (
        <div
          className={cn(
            'mt-2.5 flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium',
            hecha
              ? 'bg-superficie text-tenue'
              : vencida
                ? 'bg-peligro-tenue text-peligro'
                : esHoy
                  ? 'bg-aviso-tenue text-aviso'
                  : 'bg-superficie text-suave ring-1 ring-acento/60 ring-inset',
          )}
        >
          {hecha ? (
            <CircleCheck className="size-3.5 shrink-0 text-ok" aria-label="Hecha" />
          ) : (
            <Circle className="size-3.5 shrink-0" aria-label="Pendiente" />
          )}
          <span className={cn('truncate', hecha && 'line-through')}>{p.proxima_accion}</span>
          {p.fecha_proxima_accion && (
            <span className="ml-auto shrink-0">{esHoy ? 'hoy' : formatFecha(p.fecha_proxima_accion)}</span>
          )}
        </div>
      )}

      {p.etapa === 'perdido' && p.motivo_perdida && (
        <div className="mt-2 truncate text-xs text-tenue">✕ {p.motivo_perdida}</div>
      )}
    </div>
  )
}
