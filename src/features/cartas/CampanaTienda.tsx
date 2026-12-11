import { useState } from 'react'
import { Camera, RefreshCw } from 'lucide-react'
import type { Carta, EscenaCampana, PiezaCarta } from '../../types/db'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Field'
import { errorLegible } from '../../lib/format'
import { campanaEnCamino, urlCartas } from './useCartas'

/**
 * Bloque "Fotos de campaña" de una tienda: Claude escribe una foto editorial (una persona usando los productos en un
 * paisaje) para la portada y las primeras 2 categorías, y la IA la hace en dos formatos (compu y celular).
 * Van en la portada y en los bloques a todo el ancho de la tienda pública.
 */
export function CampanaTienda({
  carta,
  hayFotos,
  onPedir,
}: {
  carta: Carta
  hayFotos: boolean
  onPedir: (clave?: string, pedido?: string) => Promise<void>
}) {
  const [pedido, setPedido] = useState('')
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const escenas = carta.campana
  const trabajando = escenas.some(campanaEnCamino)

  const pedir = async (clave?: string) => {
    setOcupado(clave ?? 'todas')
    setError(null)
    try {
      await onPedir(clave, pedido.trim() || undefined)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo.')
    } finally {
      setOcupado(null)
    }
  }

  return (
    <section className="mb-5 rounded-2xl border border-borde bg-superficie p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-bold">Fotos de campaña</h2>
          <p className="mt-0.5 max-w-[60ch] text-sm text-tenue">
            Una persona usando los productos en un paisaje, para la portada y los bloques de las primeras categorías. Se hacen dos de cada una: ancha
            para la compu y alta para el celular.
          </p>
        </div>
        <Button size="sm" disabled={!hayFotos || !!ocupado || trabajando || !carta.platos.length} onClick={() => pedir()}>
          <Camera className="size-4" /> {escenas.length ? 'Rehacer todas' : 'Hacer fotos de campaña'}
        </Button>
      </div>
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        <Input
          value={pedido}
          onChange={(e) => setPedido(e.target.value)}
          placeholder="Opcional: cómo las querés (de noche en la ciudad, en la playa, con nieve…)"
          aria-label="Cómo querés las fotos de campaña"
        />
        {!hayFotos && <span className="text-xs text-tenue">Falta la clave de Hailuo o de Runway para hacer fotos.</span>}
      </div>
      {error && <p className="mt-2 text-sm text-peligro">{errorLegible(error)}</p>}

      {escenas.length > 0 && (
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
          {escenas.map((e) => (
            <Escena key={e.clave} e={e} ocupado={!!ocupado || campanaEnCamino(e)} onRehacer={() => pedir(e.clave)} />
          ))}
        </div>
      )}
    </section>
  )
}

function Escena({ e, ocupado, onRehacer }: { e: EscenaCampana; ocupado: boolean; onRehacer: () => void }) {
  const errores = [e.ancha?.error, e.alta?.error].filter((x): x is string => !!x)
  return (
    <article className="flex min-w-0 flex-col gap-2 rounded-xl border border-borde bg-elevada p-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="truncate text-sm font-semibold">{e.clave === 'portada' ? 'Portada' : e.clave}</h3>
        <Button size="sm" variant="fantasma" disabled={ocupado} onClick={onRehacer} title="Rehacer esta escena">
          <RefreshCw className="size-4" /> Rehacer
        </Button>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
        <Foto pieza={e.ancha} clase="aspect-video" texto="Compu" />
        <Foto pieza={e.alta} clase="aspect-[9/16] w-[68px]" texto="Celular" />
      </div>
      {errores.length > 0 && <p className="text-xs text-peligro">{errorLegible(errores[0])}</p>}
    </article>
  )
}

function Foto({ pieza, clase, texto }: { pieza: PiezaCarta | null | undefined; clase: string; texto: string }) {
  const generando = pieza?.estado === 'generando'
  return (
    <div className={`relative overflow-hidden rounded-lg bg-superficie ${clase}`}>
      {pieza?.path ? (
        <a href={urlCartas(pieza.path)} target="_blank" rel="noreferrer">
          <img src={urlCartas(pieza.path)} alt="" className={`size-full object-cover ${generando ? 'opacity-40' : ''}`} loading="lazy" />
        </a>
      ) : (
        <span className="grid size-full place-items-center px-1 text-center text-[11px] text-tenue">{generando ? 'Haciendo…' : pieza?.estado === 'error' ? 'Error' : '—'}</span>
      )}
      <span className="absolute bottom-1 left-1">
        {generando ? <Badge tono="acento">{texto}…</Badge> : <Badge>{texto}</Badge>}
      </span>
    </div>
  )
}
