import { useState } from 'react'
import { ArrowLeft, ArrowRight, Check, Copy, ImagePlus, RefreshCw, Trash2 } from 'lucide-react'
import type { Carta, LookTienda } from '../../types/db'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Field'
import { errorLegible } from '../../lib/format'
import { urlCartas } from './useCartas'

/**
 * Bloque "Looks" de una tienda urbana: cada look es una foto de cuerpo entero (por ejemplo hecha con ChatGPT) y las
 * prendas de la tienda que tiene puestas. En la tienda pública se ven en "Probate el look": la fila de personas y, al
 * costado, las prendas del look que está en el centro. También da los pedidos para ChatGPT (looks y fotos de prendas).
 */
export function LooksTienda({
  carta,
  onSubir,
  onGuardar,
}: {
  carta: Carta
  onSubir: (archivo: File) => Promise<string>
  onGuardar: (looks: LookTienda[]) => Promise<void>
}) {
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copiado, setCopiado] = useState<string | null>(null)
  const looks = carta.looks
  const marca = carta.titulo || carta.nombre

  const correr = async (clave: string, f: () => Promise<void>) => {
    setOcupado(clave)
    setError(null)
    try {
      await f()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo.')
    } finally {
      setOcupado(null)
    }
  }
  const guardar = (lista: LookTienda[]) => onGuardar(lista)
  const cambiar = (id: string, x: Partial<LookTienda>) => guardar(looks.map((l) => (l.id === id ? { ...l, ...x } : l)))
  const mover = (i: number, dir: number) => {
    const lista = [...looks]
    const [l] = lista.splice(i, 1)
    lista.splice(i + dir, 0, l)
    return guardar(lista)
  }

  const nuevo = (archivo: File) =>
    correr('nuevo', async () => {
      const foto = await onSubir(archivo)
      await guardar([...looks, { id: Date.now().toString(36), nombre: `Look ${String(looks.length + 1).padStart(2, '0')}`, foto, productos: [] }])
    })

  const copiar = async (clave: string, texto: string) => {
    try {
      await navigator.clipboard.writeText(texto)
      setCopiado(clave)
      setTimeout(() => setCopiado(null), 2000)
    } catch {
      window.prompt('Copiá el pedido:', texto)
    }
  }

  const nombres = (ids: string[]) => carta.platos.filter((p) => ids.includes(p.id)).map((p) => p.nombre)
  const pedidoLook = (ids: string[]) =>
    [
      `Foto de moda urbana para la tienda online de ${marca}, una marca de ropa urbana.`,
      `Una persona joven de cuerpo entero, parada de frente y relajada, con ${ids.length ? nombres(ids).join(', ') : 'las prendas de las fotos que te adjunto'}. Que use exactamente las prendas de las fotos que te adjunto, sin logos ni texto en ningún lado.`,
      'Fondo blanco puro y liso, luz de estudio pareja, sin sombras fuertes. La persona entera, de la cabeza a los pies, centrada, con un poco de aire arriba y abajo.',
      'Formato vertical (2:3). Que parezca una foto real de lookbook.',
    ].join('\n')
  const pedidoPrenda = [
    `Foto de producto para la tienda online de ${marca}, ropa urbana.`,
    'La prenda de la foto que te adjunto sola, de frente, en maniquí invisible (sin persona ni percha), entera y centrada con aire alrededor.',
    'Fondo blanco puro (#ffffff) y liso, luz de estudio pareja, sin logos ni texto. Formato cuadrado.',
  ].join('\n')

  return (
    <section className="mb-5 rounded-2xl border border-borde bg-superficie p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-bold">Looks</h2>
          <p className="mt-0.5 max-w-[62ch] text-sm text-tenue">
            Personas de cuerpo entero con un outfit, para «Probate el look». Subí la foto y marcá qué prendas de la tienda tiene puestas. «Copiar pedido» te
            da el texto para ChatGPT (adjuntale las fotos de las prendas).
          </p>
        </div>
        <label
          className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[11px] border border-acento bg-acento px-[18px] text-[15px] font-medium text-white hover:bg-acento-fuerte focus-within:ring-2 focus-within:ring-acento-claro ${ocupado ? 'pointer-events-none opacity-50' : ''}`}
        >
          <ImagePlus className="size-4" /> {ocupado === 'nuevo' ? 'Subiendo…' : 'Agregar look'}
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            disabled={!!ocupado}
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) nuevo(f)
            }}
          />
        </label>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-borde bg-elevada px-3 py-2 text-sm">
        <span className="min-w-0 flex-1 text-tenue">
          Para el perchero, las fotos de las prendas van de frente, solas y sobre <span className="text-texto">blanco puro</span>: la tienda las «cuelga»
          sola.
        </span>
        <Button size="sm" variant="secundario" onClick={() => copiar('prenda', pedidoPrenda)}>
          {copiado === 'prenda' ? <Check className="size-4" /> : <Copy className="size-4" />} {copiado === 'prenda' ? 'Copiado' : 'Pedido de prenda'}
        </Button>
      </div>

      {error && <p className="mt-2 text-sm text-peligro">{errorLegible(error)}</p>}

      {looks.length === 0 ? (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-borde p-4 text-sm text-tenue">
          <span className="min-w-0 flex-1">Todavía no hay looks. Sin looks, la tienda muestra el perchero, la campaña y el catálogo.</span>
          <Button size="sm" variant="secundario" onClick={() => copiar('primero', pedidoLook([]))}>
            {copiado === 'primero' ? <Check className="size-4" /> : <Copy className="size-4" />} {copiado === 'primero' ? 'Copiado' : 'Copiar pedido de look'}
          </Button>
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {looks.map((l, i) => (
            <article key={l.id} className="flex min-w-0 gap-3 rounded-xl border border-borde bg-elevada p-3">
              <a href={urlCartas(l.foto)} target="_blank" rel="noreferrer" className="block w-24 shrink-0 overflow-hidden rounded-lg bg-white">
                <img src={urlCartas(l.foto)} alt={l.nombre} className="aspect-[2/3] w-full object-contain" loading="lazy" />
              </a>
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <Input
                  defaultValue={l.nombre}
                  aria-label="Nombre del look"
                  onBlur={(e) => e.target.value.trim() !== l.nombre && correr(l.id, () => cambiar(l.id, { nombre: e.target.value.trim() }))}
                />
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Prendas del look">
                  {carta.platos.map((p) => {
                    const puesto = l.productos.includes(p.id)
                    return (
                      <button
                        key={p.id}
                        type="button"
                        aria-pressed={puesto}
                        disabled={!!ocupado}
                        onClick={() =>
                          correr(l.id, () => cambiar(l.id, { productos: puesto ? l.productos.filter((x) => x !== p.id) : [...l.productos, p.id] }))
                        }
                        className={`max-w-full truncate rounded-full border px-2.5 py-1 text-xs ${puesto ? 'border-texto bg-texto text-fondo' : 'border-borde text-suave hover:border-tenue'}`}
                      >
                        {p.nombre}
                      </button>
                    )
                  })}
                </div>
                <div className="mt-auto flex flex-wrap items-center gap-1">
                  <Button size="sm" variant="fantasma" onClick={() => copiar(l.id, pedidoLook(l.productos))} title="Copiar el pedido para ChatGPT con estas prendas">
                    {copiado === l.id ? <Check className="size-4" /> : <Copy className="size-4" />} Pedido
                  </Button>
                  <label
                    className={`inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-[11px] px-3 text-sm text-suave hover:bg-superficie hover:text-texto focus-within:ring-2 focus-within:ring-acento ${ocupado ? 'pointer-events-none opacity-50' : ''}`}
                    title="Cambiar la foto"
                  >
                    <RefreshCw className="size-4" /> Foto
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      disabled={!!ocupado}
                      onChange={(e) => {
                        const f = e.target.files?.[0]
                        e.target.value = ''
                        if (f) correr(l.id, async () => cambiar(l.id, { foto: await onSubir(f) }))
                      }}
                    />
                  </label>
                  <span className="ml-auto flex">
                    <Button size="icono" variant="fantasma" disabled={!!ocupado || i === 0} onClick={() => correr(l.id, () => mover(i, -1))} aria-label="Mover antes">
                      <ArrowLeft className="size-4" />
                    </Button>
                    <Button
                      size="icono"
                      variant="fantasma"
                      disabled={!!ocupado || i === looks.length - 1}
                      onClick={() => correr(l.id, () => mover(i, 1))}
                      aria-label="Mover después"
                    >
                      <ArrowRight className="size-4" />
                    </Button>
                    <Button
                      size="icono"
                      variant="fantasma"
                      disabled={!!ocupado}
                      onClick={() => correr(l.id, () => guardar(looks.filter((x) => x.id !== l.id)))}
                      aria-label="Sacar el look"
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </span>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}
