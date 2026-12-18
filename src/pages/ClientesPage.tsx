import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Plus, Search, Sparkles } from 'lucide-react'
import { LogoCliente } from '../features/clientes/LogoCliente'
import { ETAPAS_ABIERTAS, ETAPAS_GANADAS, TIPOS_CLIENTE, type Prospecto, type TipoCliente } from '../types/db'
import { useAuth } from '../auth/AuthProvider'
import { useMiembros, useProspectos } from '../features/pipeline/useProspectos'
import { ProspectoForm } from '../features/pipeline/ProspectoForm'
import { useDemosParaSelector } from '../features/fichas/useFichas'
import { ESTILO_ETAPA } from '../features/pipeline/etapas'
import { useGrabaciones } from '../features/grabaciones/useGrabaciones'
import { IntervencionForm } from '../features/grabaciones/IntervencionForm'
import { describirClientes, useHistoriaClientes, useLogosClientes, type ItemHistoria } from '../features/clientes/useClientes'
import { LinksCliente } from '../features/clientes/LinksCliente'
import { PageHeader } from '../components/layout/PageHeader'
import { Button } from '../components/ui/Button'
import { Chip } from '../components/ui/Badge'
import { Input } from '../components/ui/Field'
import { EmptyState } from '../components/ui/EmptyState'
import { ErrorBox } from '../components/ui/ErrorBox'
import { PantallaCarga } from '../components/ui/Spinner'
import { ETAPA_LABEL } from '../lib/format'

type Filtro = 'todos' | 'potenciales' | 'clientes' | 'perdidos'

const FILTROS: { valor: Filtro; label: string; incluye: (p: Prospecto) => boolean }[] = [
  { valor: 'todos', label: 'Todos', incluye: () => true },
  { valor: 'potenciales', label: 'Potenciales', incluye: (p) => ETAPAS_ABIERTAS.includes(p.etapa) },
  { valor: 'clientes', label: 'Clientes', incluye: (p) => ETAPAS_GANADAS.includes(p.etapa) },
  { valor: 'perdidos', label: 'Perdidos', incluye: (p) => p.etapa === 'perdido' },
]

const sinTildes = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

function TarjetaCliente({ p, historia, logo }: { p: Prospecto; historia: ItemHistoria[]; logo?: string }) {
  const estilo = ESTILO_ETAPA[p.etapa]
  const ultima = historia[0]
  // Qué es la empresa (0090); mientras el hub la escribe, el rubro
  const descripcion = p.descripcion?.trim() || null
  const datos = [p.rubro, p.industria].filter(Boolean).join(' · ')
  const tipo = TIPOS_CLIENTE.find((t) => t.valor === p.tipo_cliente)
  return (
    <article className="relative flex min-w-0 flex-col rounded-2xl border border-borde bg-superficie p-4 transition-colors hover:border-borde-fuerte">
      <div className="flex items-start gap-3">
        <LogoCliente url={logo} nombre={p.empresa || p.nombre} className="size-11" />
        <div className="min-w-0 flex-1">
          <Link to={`/clientes/${p.id}`} className="block truncate text-[17px] font-semibold after:absolute after:inset-0 after:rounded-2xl">
            {p.empresa || p.nombre}
          </Link>
          <p className="truncate text-[13px] text-tenue">{[p.empresa ? p.nombre : null, datos].filter(Boolean).join(' · ') || 'Sin rubro cargado'}</p>
        </div>
        <span className={`shrink-0 rounded-md px-[9px] py-[3px] text-xs font-semibold ${estilo.fondo} ${estilo.texto}`}>{ETAPA_LABEL[p.etapa]}</span>
      </div>

      <p className={`mt-3 line-clamp-2 min-h-10 text-sm ${descripcion ? 'text-suave' : 'text-tenue'}`}>
        {descripcion ?? (datos ? `${datos}.` : 'Todavía sin descripción: cargala en Datos o cargá una intervención.')}
      </p>

      <div className="mt-3 flex items-center gap-2 border-t border-borde pt-2.5">
        {tipo && <span className="shrink-0 rounded-md border border-borde-fuerte px-2 py-0.5 text-xs font-medium text-suave">{tipo.corto}</span>}
        <span className="min-w-0 flex-1 truncate text-[13px] text-tenue">
          {historia.length
            ? `${historia.length} ${historia.length === 1 ? 'intervención' : 'intervenciones'} · última ${new Date(ultima.created_at).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })}`
            : 'Sin intervenciones'}
        </span>
        <LinksCliente p={p} compacto />
      </div>
    </article>
  )
}

export function ClientesPage() {
  const { prospectos, cargando, error, guardar, eliminar, ordenAlFinal, recargar } = useProspectos()
  const logos = useLogosClientes(prospectos)
  // Las carpetas sin descripción de la empresa: el hub la escribe (una vez por sesión) y se relee
  // (y sin tipo de cliente, 0096, si nadie lo eligió a mano)
  const faltanDescripciones = prospectos.some(
    (p) => p.etapa !== 'perdido' && (('descripcion' in p && !p.descripcion?.trim()) || ('tipo_cliente' in p && !p.tipo_cliente && !p.tipo_cliente_manual)),
  )
  useEffect(() => {
    if (!faltanDescripciones) return
    describirClientes().then((n) => {
      if (n > 0) recargar()
    })
  }, [faltanDescripciones, recargar])
  const { porCliente, cargando: cargandoHistoria } = useHistoriaClientes()
  const { crearIntervencion } = useGrabaciones()
  const { miembro } = useAuth()
  const miembros = useMiembros()
  const demos = useDemosParaSelector()
  const navigate = useNavigate()

  const [filtro, setFiltro] = useState<Filtro>('todos')
  const [tipo, setTipo] = useState<TipoCliente | 'todos'>('todos')
  const [busqueda, setBusqueda] = useState('')
  const [nuevoCliente, setNuevoCliente] = useState(false)
  const [nuevaIntervencion, setNuevaIntervencion] = useState(false)

  // Más reciente primero: por la última intervención o el último cambio
  const ordenados = useMemo(() => {
    const actividad = (p: Prospecto) => {
      const u = porCliente.get(p.id)?.[0]?.created_at
      return Math.max(new Date(p.updated_at).getTime(), u ? new Date(u).getTime() : 0)
    }
    return [...prospectos].sort((a, b) => actividad(b) - actividad(a))
  }, [prospectos, porCliente])

  const q = sinTildes(busqueda.trim())
  // Los dos filtros se cruzan: la cantidad de cada chip cuenta con el otro filtro puesto
  const deTipo = (p: Prospecto) => tipo === 'todos' || p.tipo_cliente === tipo
  const deEstado = FILTROS.find((f) => f.valor === filtro)!.incluye
  const visibles = ordenados.filter(
    (p) =>
      deEstado(p) && deTipo(p) && (!q || sinTildes([p.nombre, p.empresa, p.rubro, p.industria, p.email, p.instagram].filter(Boolean).join(' ')).includes(q)),
  )

  return (
    <div className="mx-auto w-full max-w-[1240px] px-4 pt-6 pb-16 md:px-10 md:pt-8">
      <PageHeader
        titulo="Clientes"
        subtitulo="Una carpeta por cliente y cliente potencial: sus datos, objetivos y lo que le proponemos."
        acciones={
          <div className="flex flex-wrap gap-2">
            <Button variant="secundario" onClick={() => setNuevoCliente(true)}>
              <Plus className="size-[18px]" /> Nuevo cliente
            </Button>
            <Button onClick={() => setNuevaIntervencion(true)}>
              <Sparkles className="size-[18px]" /> Nueva intervención
            </Button>
          </div>
        }
      />
      {error && <ErrorBox mensaje={error} />}

      {/* Tipo de cliente (0096): tocar el elegido otra vez lo saca */}
      <div className="-mx-4 mb-2.5 flex items-center gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 [&>*]:shrink-0">
        {TIPOS_CLIENTE.map((t) => (
          <Chip
            key={t.valor}
            activo={tipo === t.valor}
            onClick={() => setTipo(tipo === t.valor ? 'todos' : t.valor)}
            cantidad={prospectos.filter((p) => deEstado(p) && p.tipo_cliente === t.valor).length}
          >
            <span title={t.ayuda} className="whitespace-nowrap">
              {t.label}
            </span>
          </Chip>
        ))}
      </div>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        {FILTROS.map((f) => (
          <Chip
            key={f.valor}
            activo={filtro === f.valor}
            onClick={() => setFiltro(f.valor)}
            cantidad={prospectos.filter((p) => f.incluye(p) && deTipo(p)).length}
          >
            {f.label}
          </Chip>
        ))}
        <div className="relative ml-auto w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-tenue" />
          <Input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar cliente…" className="pl-9" aria-label="Buscar cliente" />
        </div>
      </div>

      {cargando || cargandoHistoria ? (
        <PantallaCarga />
      ) : prospectos.length === 0 ? (
        <EmptyState
          titulo="Todavía no hay clientes"
          texto="Cargá una intervención (un audio o un chat de un cliente) y su carpeta se crea sola."
          accion={
            <Button onClick={() => setNuevaIntervencion(true)}>
              <Sparkles className="size-[18px]" /> Nueva intervención
            </Button>
          }
        />
      ) : visibles.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-borde-fuerte px-6 py-10 text-center text-tenue">No hay clientes con ese filtro.</p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {visibles.map((p) => (
            <TarjetaCliente key={p.id} p={p} historia={porCliente.get(p.id) ?? []} logo={logos[p.id]} />
          ))}
        </div>
      )}

      <ProspectoForm
        abierto={nuevoCliente}
        prospecto={null}
        etapaInicial="contacto"
        miembros={miembros}
        demos={demos}
        emailActual={miembro?.email ?? ''}
        ordenAlFinal={ordenAlFinal}
        onCerrar={() => setNuevoCliente(false)}
        onGuardar={guardar}
        onEliminar={eliminar}
      />
      <IntervencionForm
        abierto={nuevaIntervencion}
        prospectos={prospectos}
        onCerrar={() => setNuevaIntervencion(false)}
        onGuardar={async (d) => {
          const id = await crearIntervencion({ ...d, grabado_por: miembro?.email ?? null })
          setNuevaIntervencion(false)
          navigate(`/grabaciones/${id}`)
        }}
      />
    </div>
  )
}
