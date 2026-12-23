import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ExternalLink, Images, Pencil, Users } from 'lucide-react'
import type { Herramienta, Servicio } from '../../types/db'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { cn } from '../../components/ui/cn'
import { precioServicio } from '../../lib/format'
import { CuentasPrueba } from './CuentasPrueba'
import { avance, COBRO_HERRAMIENTA, ESTADO_FUNCION, ESTADO_HERRAMIENTA } from './useHerramientas'

const PUNTO = { hecho: 'bg-ok', en_curso: 'bg-aviso', pendiente: 'bg-borde-fuerte' } as const

/** Tarjeta de una herramienta: para quién, qué hace, cómo se cobra, avance y sus funciones */
export function HerramientaCard({ h, servicio, onEditar }: { h: Herramienta; servicio: Servicio | undefined; onEditar: () => void }) {
  const estado = ESTADO_HERRAMIENTA[h.estado]
  const pct = avance(h)
  const precio = servicio ? precioServicio(servicio) : null
  const [cuentas, setCuentas] = useState(false)
  return (
    <article className="flex min-w-0 flex-col gap-4 rounded-2xl border border-borde bg-superficie p-5">
      <header className="flex min-w-0 items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex flex-wrap items-center gap-2">
            <Badge tono={estado.tono}>{estado.label}</Badge>
            {h.publico && <span className="truncate text-xs text-tenue">{h.publico}</span>}
          </div>
          <h2 className="text-xl font-bold">{h.nombre}</h2>
        </div>
        {h.url && (
          <a
            href={h.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[11px] bg-acento px-3 text-sm font-semibold text-white hover:opacity-90"
            title="Abrir la demo en una pestaña nueva"
          >
            <ExternalLink className="size-4" /> Demo
          </a>
        )}
        {h.cuentas_prueba && (
          <Link
            to="/contenido"
            aria-label="Contenido de clientes"
            title="Contenido de clientes: cargar, aprobar y publicar"
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-[11px] text-suave hover:bg-elevada hover:text-texto"
          >
            <Images className="size-4" />
          </Link>
        )}
        {h.cuentas_prueba && (
          <Button variant="fantasma" size="icono" onClick={() => setCuentas(true)} aria-label="Cuentas de prueba" title="Cuentas de prueba">
            <Users className="size-4" />
          </Button>
        )}
        <Button variant="fantasma" size="icono" onClick={onEditar} aria-label={`Editar ${h.nombre}`} title="Editar">
          <Pencil className="size-4" />
        </Button>
      </header>

      {h.resumen && <p className="text-[15px] text-suave">{h.resumen}</p>}
      {h.problema && (
        <details className="group text-sm">
          <summary className="cursor-pointer font-semibold text-acento-texto">Por qué la pagan todos los meses</summary>
          <p className="mt-1.5 text-suave">{h.problema}</p>
        </details>
      )}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <span className="text-tenue">{COBRO_HERRAMIENTA[h.cobro]}</span>
        <span className="font-semibold">{precio ?? (servicio ? 'Precio a definir en el catálogo' : 'Precio a definir')}</span>
        {servicio && <span className="truncate text-tenue">· {servicio.nombre}</span>}
      </div>

      {h.funciones.length > 0 && (
        <div>
          <div className="mb-2 flex items-center justify-between text-xs text-tenue">
            <span>Funciones</span>
            <span className="tabular">{pct}% hecho</span>
          </div>
          <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-elevada">
            <div className="h-full rounded-full bg-acento" style={{ width: `${pct}%` }} />
          </div>
          <ul className="flex flex-col gap-2">
            {h.funciones.map((f, i) => (
              <li key={i} className="flex min-w-0 gap-2.5 text-sm" title={f.detalle}>
                <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', PUNTO[f.estado])} aria-hidden />
                <span className="min-w-0">
                  <span className={cn('font-medium', f.estado === 'pendiente' && 'text-suave')}>{f.titulo}</span>
                  <span className="text-tenue"> · {ESTADO_FUNCION[f.estado]}</span>
                  {f.detalle && <span className="block text-[13px] text-tenue">{f.detalle}</span>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {h.cuentas_prueba && <CuentasPrueba abierto={cuentas} onCerrar={() => setCuentas(false)} />}
    </article>
  )
}
