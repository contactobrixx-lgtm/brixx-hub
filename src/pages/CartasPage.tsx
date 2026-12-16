import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Box, ExternalLink, Image as ImagenIcono, Play, Plus, UtensilsCrossed, Wand2 } from 'lucide-react'
import type { Carta } from '../types/db'
import { PageHeader } from '../components/layout/PageHeader'
import { Button } from '../components/ui/Button'
import { Badge, Chip } from '../components/ui/Badge'
import { EmptyState } from '../components/ui/EmptyState'
import { ErrorBox } from '../components/ui/ErrorBox'
import { PantallaCarga } from '../components/ui/Spinner'
import { useProspectos } from '../features/pipeline/useProspectos'
import { cartaColgada, linkCarta, palabras, urlCartas, useCartas, type ProveedoresCarta } from '../features/cartas/useCartas'
import { CartaForm } from '../features/cartas/CartaForm'
import { supabase } from '../lib/supabase'

/**
 * /cartas — Plantillas 3D: cartas para bares y tiendas para e-commerce, generales por rubro o industria (marca
 * inventada, para mostrárselas a cualquier negocio del rubro). "Personalizar" arma una para una marca a partir de una
 * plantilla: esas no se listan acá, van a Demos web (y a la carpeta del cliente).
 */
export function CartasPage() {
  const { cartas, cargando, error, crear } = useCartas()
  const { prospectos } = useProspectos()
  const [nueva, setNueva] = useState(false)
  const [personalizar, setPersonalizar] = useState<Carta | null>(null)
  const [rubroElegido, setRubroElegido] = useState<string | null>(null)
  const [proveedores, setProveedores] = useState<ProveedoresCarta | null>(null)
  const navegar = useNavigate()

  useEffect(() => {
    supabase.functions
      .invoke('agentes', { body: { accion: 'proveedores_carta' } })
      .then(({ data }) => setProveedores((data?.proveedores as ProveedoresCarta) ?? { fotos: [], videos: [], modelos: [] }))
      .catch(() => setProveedores({ fotos: [], videos: [], modelos: [] }))
  }, [])

  const plantillas = cartas.filter((c) => c.es_plantilla)
  const personalizadas = cartas.length - plantillas.length
  // Por rubro, en orden alfabético
  const grupos = useMemo(() => {
    const m = new Map<string, Carta[]>()
    for (const c of plantillas) {
      const r = c.rubro?.trim() || 'Sin rubro'
      m.set(r, [...(m.get(r) ?? []), c])
    }
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b, 'es'))
  }, [plantillas])
  const rubros = grupos.map(([r]) => r).filter((r) => r !== 'Sin rubro')

  return (
    <div className="mx-auto w-full max-w-[1240px] px-4 pt-6 pb-16 md:px-10 md:pt-8">
      <PageHeader
        titulo="Plantillas 3D"
        subtitulo="Cartas para bares y tiendas para e-commerce, por rubro: cada plato o producto en foto de estudio, video girando y 3D para verlo en la mesa o en tu casa. Con «Personalizar» se arma una para una marca, que queda en Demos web."
        acciones={
          <Button onClick={() => setNueva(true)}>
            <Plus className="size-4" /> Nueva plantilla
          </Button>
        }
      />
      {proveedores && <LineaProveedores p={proveedores} />}
      {error && <ErrorBox mensaje={error} />}
      {cargando ? (
        <PantallaCarga />
      ) : plantillas.length === 0 ? (
        <EmptyState
          icono={<UtensilsCrossed className="size-6" />}
          titulo="Todavía no hay plantillas"
          texto="Armá la primera: elegí el rubro (hamburguesería, cafetería, running, moda urbana…) y Claude arma una carta o tienda típica, con marca inventada."
          accion={
            <Button onClick={() => setNueva(true)}>
              <Plus className="size-4" /> Nueva plantilla
            </Button>
          }
        />
      ) : (
        <>
          {/* Una sola grilla de 3 por fila (sin huecos entre rubros); el rubro va en cada tarjeta y se filtra arriba */}
          {grupos.length > 1 && (
            <div className="mb-4 flex flex-wrap gap-2">
              <Chip activo={!rubroElegido} onClick={() => setRubroElegido(null)} cantidad={plantillas.length}>
                Todos
              </Chip>
              {grupos.map(([r, lista]) => (
                <Chip key={r} activo={rubroElegido === r} onClick={() => setRubroElegido(rubroElegido === r ? null : r)} cantidad={lista.length}>
                  {r}
                </Chip>
              ))}
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {grupos
              .filter(([r]) => !rubroElegido || r === rubroElegido)
              .flatMap(([, lista]) => lista)
              .map((c) => (
                <TarjetaCarta key={c.id} c={c} onPersonalizar={() => setPersonalizar(c)} />
              ))}
          </div>
        </>
      )}
      {personalizadas > 0 && (
        <Link to="/demos" className="mt-8 inline-flex items-center gap-1.5 text-sm text-acento-texto hover:underline">
          {personalizadas === 1 ? 'Hay 1 personalizada para una marca' : `Hay ${personalizadas} personalizadas para marcas`}: están en Demos web{' '}
          <ArrowRight className="size-3.5" />
        </Link>
      )}
      {(nueva || personalizar) && (
        <CartaForm
          prospectos={prospectos}
          hayFotos={!!proveedores?.fotos.length}
          plantilla={personalizar}
          rubros={rubros}
          onCrear={crear}
          onCerrar={() => {
            setNueva(false)
            setPersonalizar(null)
          }}
          onCreada={(id) => navegar(`/cartas/${id}`)}
        />
      )}
    </div>
  )
}

export function LineaProveedores({ p }: { p: ProveedoresCarta }) {
  const item = (label: string, lista: string[], falta: string) => (
    <span className="inline-flex items-center gap-1.5">
      <span className={lista.length ? 'size-2 rounded-full bg-ok' : 'size-2 rounded-full bg-borde-fuerte'} aria-hidden />
      {label}: {lista.length ? lista.join(' o ') : <span className="text-tenue">{falta}</span>}
    </span>
  )
  return (
    <div className="mb-5 flex flex-wrap gap-x-5 gap-y-1.5 rounded-2xl border border-borde bg-superficie px-4 py-3 text-sm">
      {item('Fotos', p.fotos, 'falta la clave de Hailuo o Runway')}
      {item('Video girando', p.videos, 'sin crédito en Runway, Higgsfield ni Hailuo')}
      {item('Modelo 3D', p.modelos, 'falta la clave de Meshy o Tripo')}
    </div>
  )
}

function TarjetaCarta({ c, onPersonalizar }: { c: Carta; onPersonalizar: () => void }) {
  const portada = c.platos.find((p) => p.foto?.estado === 'listo' && p.foto.path)?.foto?.path
  const n = (k: 'foto' | 'video' | 'modelo') => c.platos.filter((p) => p[k]?.estado === 'listo').length
  const colgada = cartaColgada(c)
  const w = palabras(c.tipo)
  return (
    <article className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-borde bg-superficie">
      {/* Todas las portadas a la misma proporción (4:3): la foto va absoluta para que su tamaño no estire la tarjeta */}
      <Link to={`/cartas/${c.id}`} className="relative block aspect-[4/3] overflow-hidden bg-elevada">
        {portada ? (
          <img src={urlCartas(portada)} alt="" className="absolute inset-0 size-full object-cover" loading="lazy" />
        ) : (
          <span className="grid size-full place-items-center text-tenue">
            <UtensilsCrossed className="size-8" />
          </span>
        )}
      </Link>
      <div className="flex min-w-0 flex-1 flex-col gap-2 p-4">
        <div className="flex items-center gap-2">
          {c.estado === 'armando' && !colgada && <Badge tono="acento">Armando…</Badge>}
          {(c.estado === 'error' || colgada) && <Badge tono="peligro">Con error</Badge>}
          {c.estado === 'lista' && <Badge tono="ok">Lista</Badge>}
          {c.rubro && <Badge tono="acento">{c.rubro}</Badge>}
          {c.tipo === 'tienda' && <Badge>Tienda</Badge>}
          <span className="truncate text-xs text-tenue">
            {c.platos.length} {w.varios}
          </span>
        </div>
        <Link to={`/cartas/${c.id}`} className="min-w-0">
          {/* En la plantilla manda su nombre en el hub ("Ecommerce Moda"); la marca de la demo va abajo */}
          <h2 className="truncate text-lg font-bold">{c.nombre || c.titulo}</h2>
          {(c.titulo || c.subtitulo) && (
            <p className="truncate text-sm text-suave">{[c.titulo !== c.nombre ? c.titulo : null, c.subtitulo].filter(Boolean).join(' · ')}</p>
          )}
        </Link>
        <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-xs text-tenue">
          <span className="inline-flex items-center gap-1">
            <ImagenIcono className="size-3.5" /> {n('foto')}
          </span>
          <span className="inline-flex items-center gap-1">
            <Play className="size-3.5" /> {n('video')}
          </span>
          <span className="inline-flex items-center gap-1">
            <Box className="size-3.5" /> {n('modelo')}
          </span>
          {c.estado === 'lista' && (
            <span className="ml-auto flex items-center gap-3">
              <a
                href={linkCarta(c)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-acento-texto hover:underline"
              >
                <ExternalLink className="size-3.5" /> Ver
              </a>
              <button
                type="button"
                onClick={onPersonalizar}
                className="inline-flex cursor-pointer items-center gap-1 font-semibold text-acento-texto hover:underline"
              >
                <Wand2 className="size-3.5" /> Personalizar
              </button>
            </span>
          )}
        </div>
      </div>
    </article>
  )
}
