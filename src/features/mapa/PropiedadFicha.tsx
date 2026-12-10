import { useEffect, useState } from 'react'
import { Clapperboard, ExternalLink, Home, Loader2, RotateCcw, Sparkles } from 'lucide-react'
import type { LugarBusqueda, ProveedoresVideo, ProveedorVideo } from '../../types/db'
import { demoColgada, linkDemo, useDemosCliente } from '../demos/useDemos'
import { errorLegible } from '../../lib/format'
import { cn } from '../../components/ui/cn'

/**
 * Lo propio de una propiedad que encontró Jarvis en la web de una inmobiliaria: fotos del aviso, precio, quién la
 * publica y la demo armada con esas fotos (landing inmobiliaria + video 3D de la mejor foto).
 */
export function PropiedadFicha({ l, onArmar }: { l: LugarBusqueda; onArmar: () => Promise<unknown> }) {
  const p = l.propiedad!
  return (
    <div className="flex flex-col gap-2">
      {p.fotos.length > 0 && (
        <div className="-mx-1 flex snap-x gap-1.5 overflow-x-auto px-1 pb-1">
          {p.fotos.map((f, i) => (
            <a key={f} href={f} target="_blank" rel="noreferrer" className="shrink-0 snap-start">
              <img
                src={f}
                alt={`Foto ${i + 1} del aviso`}
                loading="lazy"
                referrerPolicy="no-referrer"
                className="h-24 w-36 rounded-lg bg-elevada object-cover"
                onError={(e) => (e.currentTarget.parentElement!.style.display = 'none')}
              />
            </a>
          ))}
        </div>
      )}
      {p.precio && <p className="text-lg font-bold text-acento-claro">{p.precio}</p>}
      <p className="flex items-center gap-1.5 text-xs text-suave">
        <Home className="size-3.5 shrink-0" /> Publica <span className="font-semibold text-texto">{p.inmobiliaria}</span>
      </p>
      {p.aproximada && <p className="text-xs text-tenue">El aviso no da la dirección: el punto es el de la inmobiliaria.</p>}
      <a href={p.url} target="_blank" rel="noreferrer" className="inline-flex w-fit items-center gap-1.5 text-xs font-semibold text-acento-texto hover:underline">
        <ExternalLink className="size-3.5" /> Ver el aviso
      </a>
      <DemoPropiedad l={l} onArmar={onArmar} />
    </div>
  )
}

const NOMBRE: Record<ProveedorVideo, string> = { runway: 'Runway', higgsfield: 'Higgsfield' }

/** Armar demo → armando → Ver demo + Video 3D de la foto de portada (con el proveedor que tenga crédito) */
function DemoPropiedad({ l, onArmar }: { l: LugarBusqueda; onArmar: () => Promise<unknown> }) {
  const { demos, rehacer, pedirVideo, proveedoresVideo } = useDemosCliente(l.prospecto_id ?? undefined)
  const demo = demos.find((d) => d.id === l.propiedad?.demo_id) ?? null
  const [pidiendo, setPidiendo] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [prov, setProv] = useState<ProveedoresVideo | null>(null)
  const [eligiendo, setEligiendo] = useState(false)

  const lista = demo?.estado === 'lista'
  useEffect(() => {
    if (lista) proveedoresVideo().then(setProv).catch(() => null)
  }, [lista, proveedoresVideo])

  const boton = 'flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-[11px] text-sm font-semibold disabled:opacity-50'
  const correr = async (f: () => Promise<unknown>) => {
    setPidiendo(true)
    setError(null)
    try {
      await f()
    } catch (e) {
      setError(errorLegible(e instanceof Error ? e.message : 'No se pudo.'))
    } finally {
      setPidiendo(false)
    }
  }

  // Todavía sin demo (o la demo de la búsqueda todavía no se leyó)
  if (!l.propiedad?.demo_id || (!demo && !l.prospecto_id))
    return (
      <>
        <button onClick={() => correr(onArmar)} disabled={pidiendo} className={cn(boton, 'mt-1 bg-acento text-white hover:brightness-110')}>
          {pidiendo ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />} {pidiendo ? 'Pidiendo la demo…' : 'Armar demo con esta propiedad'}
        </button>
        <p className="text-[11px] leading-snug text-tenue">Crea la carpeta de la inmobiliaria y arma la landing con las fotos del aviso (uno o dos minutos).</p>
        {error && <p className="text-xs text-peligro">{error}</p>}
      </>
    )

  if (!demo) return <p className="flex items-center gap-1.5 text-xs text-tenue"><Loader2 className="size-3.5 animate-spin" /> Buscando la demo…</p>

  if (demo.estado === 'armando' && !demoColgada(demo))
    return (
      <p className="mt-1 flex items-center gap-2 rounded-[11px] border border-acento/40 px-3 py-2.5 text-sm text-acento-claro">
        <Loader2 className="size-4 animate-spin" /> Armando la demo con las fotos…
      </p>
    )

  if (demo.estado === 'error' || demoColgada(demo))
    return (
      <>
        <p className="text-xs text-peligro">{errorLegible(demo.error ?? 'La demo se cortó.')}</p>
        <button
          onClick={() => correr(() => rehacer(demo.id, demo.material, demo.instrucciones ?? demo.solucion, 'inmobiliaria'))}
          disabled={pidiendo}
          className={cn(boton, 'border border-borde-fuerte text-suave hover:text-texto')}
        >
          <RotateCcw className="size-4" /> Reintentar la demo
        </button>
      </>
    )

  // Lista: ver la demo y pedir el video 3D de la portada
  const foto = demo.material[0]?.path
  const generando = demo.videos.some((v) => v.estado === 'generando')
  const conVideo = demo.videos.some((v) => v.estado === 'listo')
  const ambos = !!prov?.runway.disponible && !!prov?.higgsfield.disponible
  const ninguno = prov && !prov.runway.disponible && !prov.higgsfield.disponible
  const video = (proveedor?: ProveedorVideo | 'ambos') =>
    correr(async () => {
      setEligiendo(false)
      const avisos = await pedirVideo(demo.id, foto!, '', proveedor)
      setAviso(['Video pedido: tarda unos minutos y aparece solo en la portada de la demo.', ...avisos].join(' '))
    })
  return (
    <>
      <a href={linkDemo(demo)} target="_blank" rel="noreferrer" className={cn(boton, 'mt-1 bg-acento text-white hover:brightness-110')}>
        <ExternalLink className="size-4" /> Ver demo
      </a>
      {foto && !conVideo && !generando && !ninguno && (
        eligiendo ? (
          <div className="flex flex-wrap gap-1.5">
            <button onClick={() => video('ambos')} className="min-h-9 cursor-pointer rounded-lg bg-elevada px-2.5 text-xs font-semibold text-acento-texto">
              Comparar los dos
            </button>
            {(['runway', 'higgsfield'] as ProveedorVideo[]).map((k) => (
              <button key={k} onClick={() => video(k)} className="min-h-9 cursor-pointer rounded-lg bg-elevada px-2.5 text-xs text-suave hover:text-texto">
                Solo {NOMBRE[k]}
              </button>
            ))}
          </div>
        ) : (
          <button
            onClick={() => (ambos ? setEligiendo(true) : video())}
            disabled={pidiendo || !prov}
            className={cn(boton, 'border border-acento-claro/60 text-acento-claro hover:bg-acento-tenue')}
          >
            {pidiendo ? <Loader2 className="size-4 animate-spin" /> : <Clapperboard className="size-4" />} Video 3D de la foto principal
          </button>
        )
      )}
      {generando && (
        <p className="flex items-center gap-1.5 text-xs text-tenue">
          <Loader2 className="size-3.5 animate-spin" /> Haciendo el video 3D…
        </p>
      )}
      {conVideo && <p className="text-xs text-ok">La demo ya tiene su video 3D en la portada.</p>}
      {ninguno && !conVideo && (
        <p className="text-[11px] leading-snug text-tenue">Para el video 3D falta clave o crédito en Runway o Higgsfield; la demo igual mueve las fotos con el efecto cine.</p>
      )}
      {aviso && <p className="text-xs text-suave">{aviso}</p>}
      {error && <p className="text-xs text-peligro">{error}</p>}
    </>
  )
}
