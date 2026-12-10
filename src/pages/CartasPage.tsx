import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Box, ExternalLink, Image as ImagenIcono, Play, Plus, UtensilsCrossed } from 'lucide-react'
import type { Carta } from '../types/db'
import { PageHeader } from '../components/layout/PageHeader'
import { Button } from '../components/ui/Button'
import { Badge } from '../components/ui/Badge'
import { EmptyState } from '../components/ui/EmptyState'
import { ErrorBox } from '../components/ui/ErrorBox'
import { PantallaCarga } from '../components/ui/Spinner'
import { useProspectos } from '../features/pipeline/useProspectos'
import { cartaColgada, linkCarta, palabras, urlCartas, useCartas, type ProveedoresCarta } from '../features/cartas/useCartas'
import { CartaForm } from '../features/cartas/CartaForm'
import { supabase } from '../lib/supabase'

/** /cartas — Cartas 3D para bares y Tiendas 3D para e-commerce: lista y alta */
export function CartasPage() {
  const { cartas, cargando, error, crear } = useCartas()
  const { prospectos } = useProspectos()
  const [nueva, setNueva] = useState(false)
  const [proveedores, setProveedores] = useState<ProveedoresCarta | null>(null)
  const navegar = useNavigate()

  useEffect(() => {
    supabase.functions
      .invoke('agentes', { body: { accion: 'proveedores_carta' } })
      .then(({ data }) => setProveedores((data?.proveedores as ProveedoresCarta) ?? { fotos: [], videos: [], modelos: [] }))
      .catch(() => setProveedores({ fotos: [], videos: [], modelos: [] }))
  }, [])

  return (
    <div className="mx-auto w-full max-w-[1240px] px-4 pt-6 pb-16 md:px-10 md:pt-8">
      <PageHeader
        titulo="Cartas 3D"
        subtitulo="Cartas para bares y tiendas para e-commerce: cada plato o producto en foto de estudio, video girando y 3D para verlo en la mesa o en tu casa. Claude las escribe y la IA hace las imágenes."
        acciones={
          <Button onClick={() => setNueva(true)}>
            <Plus className="size-4" /> Nueva carta
          </Button>
        }
      />
      {proveedores && <LineaProveedores p={proveedores} />}
      {error && <ErrorBox mensaje={error} />}
      {cargando ? (
        <PantallaCarga />
      ) : cartas.length === 0 ? (
        <EmptyState
          icono={<UtensilsCrossed className="size-6" />}
          titulo="Todavía no hay cartas"
          texto="Armá la primera: con el nombre de un bar o una tienda alcanza para una demo. Si tenés la lista de platos o productos, mejor."
          accion={
            <Button onClick={() => setNueva(true)}>
              <Plus className="size-4" /> Nueva carta
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {cartas.map((c) => (
            <TarjetaCarta key={c.id} c={c} />
          ))}
        </div>
      )}
      {nueva && (
        <CartaForm
          prospectos={prospectos}
          hayFotos={!!proveedores?.fotos.length}
          onCrear={crear}
          onCerrar={() => setNueva(false)}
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

function TarjetaCarta({ c }: { c: Carta }) {
  const portada = c.platos.find((p) => p.foto?.estado === 'listo' && p.foto.path)?.foto?.path
  const n = (k: 'foto' | 'video' | 'modelo') => c.platos.filter((p) => p[k]?.estado === 'listo').length
  const colgada = cartaColgada(c)
  const w = palabras(c.tipo)
  return (
    <article className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-borde bg-superficie">
      <Link to={`/cartas/${c.id}`} className="relative block aspect-[16/9] bg-elevada">
        {portada ? (
          <img src={urlCartas(portada)} alt="" className="size-full object-cover" loading="lazy" />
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
          {c.tipo === 'tienda' && <Badge>Tienda</Badge>}
          <span className="truncate text-xs text-tenue">
            {c.platos.length} {w.varios}
          </span>
        </div>
        <Link to={`/cartas/${c.id}`} className="min-w-0">
          <h2 className="truncate text-lg font-bold">{c.titulo || c.nombre}</h2>
          {c.subtitulo && <p className="truncate text-sm text-suave">{c.subtitulo}</p>}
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
            <a href={linkCarta(c)} target="_blank" rel="noreferrer" className="ml-auto inline-flex items-center gap-1 font-semibold text-acento-texto hover:underline">
              <ExternalLink className="size-3.5" /> Ver {w.carta}
            </a>
          )}
        </div>
      </div>
    </article>
  )
}
