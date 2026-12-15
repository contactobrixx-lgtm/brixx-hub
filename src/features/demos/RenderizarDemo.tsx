import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, Check, Copy, ExternalLink, ImagePlus, Loader2, Plus, RotateCcw, Sparkles, Trash2, Upload, Wand2 } from 'lucide-react'
import { Modal } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { Input, Textarea } from '../../components/ui/Field'
import { Segmentado } from '../../components/ui/Badge'
import { NOMBRE_PROVEEDOR_RENDER, renderColgado, type DemoArmada, type MaterialDemo, type ProveedorRender, type RenderDemo } from '../../types/db'
import { urlDemos, type Ambiente, type OpcionesRender, type useDemosCliente } from './useDemos'

type Acciones = Pick<
  ReturnType<typeof useDemosCliente>,
  'subirImagen' | 'proveedoresRender' | 'ambientesRender' | 'pedidosRender' | 'renderizar' | 'renderManual' | 'borrarRender'
>

/** En sincronía con ESTILOS y LUCES de renders.ts */
const ESTILOS = [
  { valor: 'japandi', label: 'Japandi cálido' },
  { valor: 'moderno', label: 'Moderno' },
  { valor: 'nordico', label: 'Nórdico' },
  { valor: 'industrial', label: 'Industrial' },
  { valor: 'mediterraneo', label: 'Mediterráneo' },
]
const LUCES = [
  { valor: 'manana', label: 'Mañana' },
  { valor: 'tarde', label: 'Tarde' },
  { valor: 'atardecer', label: 'Atardecer' },
  { valor: 'noche', label: 'Noche' },
]
const GENTE: { valor: OpcionesRender['gente']; label: string }[] = [
  { valor: 'no', label: 'Sin gente' },
  { valor: 'algunas', label: 'En los livings' },
  { valor: 'todas', label: 'En todas' },
]

interface Fila extends Ambiente {
  elegido: boolean
}

/**
 * Renders con IA de una demo: se sube un plano, boceto o foto de obra, Claude dice qué ambientes hay, se eligen estilo,
 * luz y gente, y Gemini u OpenAI devuelven una foto hiperrealista de cada uno. Sin claves, se copia el pedido, se hace en
 * ChatGPT y se sube la foto. Cada render se suma al material de la demo con "Usar en la demo".
 */
export function RenderizarDemo({
  demo,
  acciones,
  enLaDemo,
  onUsar,
  onCerrar,
}: {
  demo: DemoArmada
  acciones: Acciones
  /** Rutas que ya están en el material (para marcar "En la demo") */
  enLaDemo: Set<string>
  onUsar: (m: MaterialDemo) => void
  onCerrar: () => void
}) {
  const renders = [...demo.renders].reverse()
  const [base, setBase] = useState<string | null>(renders[0]?.base ?? null)
  const [filas, setFilas] = useState<Fila[]>([])
  const [nuevo, setNuevo] = useState('')
  const [estilo, setEstilo] = useState('japandi')
  const [luz, setLuz] = useState('tarde')
  const [gente, setGente] = useState<OpcionesRender['gente']>('algunas')
  const [cambio, setCambio] = useState('')
  const [prov, setProv] = useState<Record<ProveedorRender, { configurado: boolean }> | null>(null)
  const [proveedor, setProveedor] = useState<ProveedorRender>('gemini')
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [copiado, setCopiado] = useState<string | null>(null)
  const [borrando, setBorrando] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const archivoBase = useRef<HTMLInputElement>(null)
  const archivoManual = useRef<HTMLInputElement>(null)
  const manualPara = useRef<Ambiente | null>(null)

  const { proveedoresRender } = acciones
  useEffect(() => {
    proveedoresRender()
      .then((p) => {
        setProv(p)
        if (!p.gemini?.configurado && p.openai?.configurado) setProveedor('openai')
      })
      .catch(() => null)
  }, [proveedoresRender])
  const conClave = (['gemini', 'openai'] as ProveedorRender[]).filter((k) => prov?.[k]?.configurado)

  // Con un plano ya usado, los ambientes salen de sus renders
  useEffect(() => {
    if (!base || filas.length) return
    const vistos = new Map<string, Ambiente>()
    demo.renders.filter((r) => r.base === base).forEach((r) => vistos.set(r.ambiente, { nombre: r.ambiente, vista: r.vista }))
    if (vistos.size) setFilas([...vistos.values()].map((a) => ({ ...a, elegido: false })))
  }, [base, demo.renders, filas.length])

  const opciones = (): OpcionesRender => ({ estilo, luz, gente, cambio })
  const elegidos = filas.filter((f) => f.elegido)

  const fallar = (e: unknown, texto: string) => setError(e instanceof Error ? e.message : texto)

  const subirBase = async (archivo: File | undefined) => {
    if (!archivo) return
    setOcupado('base')
    setError(null)
    setAviso(null)
    try {
      const path = await acciones.subirImagen(demo.id, archivo, 'base')
      setBase(path)
      setFilas([])
      setOcupado('ambientes')
      const ambientes = await acciones.ambientesRender(demo.id, path)
      setFilas(ambientes.map((a, i) => ({ ...a, elegido: i < 5 })))
      if (!ambientes.length) setAviso('Claude no encontró ambientes en esa imagen: sumalos a mano abajo.')
    } catch (e) {
      fallar(e, 'No se pudo leer el plano.')
    } finally {
      setOcupado(null)
      if (archivoBase.current) archivoBase.current.value = ''
    }
  }

  /** Con un plano ya cargado: Claude dice qué ambientes hay (se suman los que faltan) */
  const leerAmbientes = async () => {
    if (!base) return
    setOcupado('ambientes')
    setError(null)
    try {
      const ambientes = await acciones.ambientesRender(demo.id, base)
      setFilas((f) => [...f, ...ambientes.filter((a) => !f.some((x) => x.nombre.toLowerCase() === a.nombre.toLowerCase())).map((a) => ({ ...a, elegido: true }))])
    } catch (e) {
      fallar(e, 'No se pudo leer el plano.')
    } finally {
      setOcupado(null)
    }
  }

  const sumarAmbiente = () => {
    const nombre = nuevo.trim()
    if (!nombre) return
    setFilas((f) => [...f, { nombre, vista: '', elegido: true }])
    setNuevo('')
  }

  const generar = async (ambientes: Ambiente[], conCambio = cambio) => {
    if (!base || !ambientes.length) return
    setOcupado('generar')
    setError(null)
    setAviso(null)
    try {
      const r = await acciones.renderizar(demo.id, { ...opciones(), cambio: conCambio, base, ambientes, proveedor })
      setAviso(`Pedí ${r.renders.length === 1 ? 'el render' : `${r.renders.length} renders`} a ${r.proveedor}: tarda alrededor de un minuto. Aparecen abajo solos.`)
    } catch (e) {
      fallar(e, 'No se pudieron pedir los renders.')
    } finally {
      setOcupado(null)
    }
  }

  const copiar = async (clave: string, texto: string) => {
    try {
      await navigator.clipboard.writeText(texto)
      setCopiado(clave)
      setTimeout(() => setCopiado((c) => (c === clave ? null : c)), 2500)
    } catch {
      setError('No se pudo copiar: el navegador no dejó usar el portapapeles.')
    }
  }

  /** Todos los pedidos juntos, para pegarlos de a uno en el mismo chat de ChatGPT */
  const copiarPedidos = async () => {
    if (!elegidos.length) return
    setError(null)
    try {
      const pedidos = await acciones.pedidosRender(elegidos, opciones())
      await copiar(
        'todos',
        pedidos.map((p, i) => `— ${i + 1}. ${elegidos[i].nombre}${i === 0 ? ' (subí el plano junto con este)' : ' (en el mismo chat)'} —\n${p}`).join('\n\n'),
      )
    } catch (e) {
      fallar(e, 'No se pudieron armar los pedidos.')
    }
  }

  const pedirManual = (a: Ambiente) => {
    manualPara.current = a
    archivoManual.current?.click()
  }
  const subirManual = async (archivo: File | undefined) => {
    const a = manualPara.current
    if (!archivo || !a || !base) return
    setOcupado(`manual:${a.nombre}`)
    setError(null)
    try {
      const [pedido] = await acciones.pedidosRender([a], opciones())
      await acciones.renderManual(demo.id, { base, ambiente: a, pedido: pedido ?? '', archivo })
      setAviso(`Listo: sumé el render de ${a.nombre}. Tocá "Usar en la demo" para que aparezca en la página.`)
    } catch (e) {
      fallar(e, 'No se pudo subir la foto.')
    } finally {
      setOcupado(null)
      if (archivoManual.current) archivoManual.current.value = ''
    }
  }

  const usar = (r: RenderDemo) => {
    if (!r.path) return
    onUsar({ path: r.path, nombre: `Render · ${r.ambiente}`, de: 'socio', ancho: 1600, alto: 900 })
    setAviso(`${r.ambiente} quedó en el material. Cerrá esta hoja y tocá "Mejorar la demo con esto".`)
  }

  const borrar = async (r: RenderDemo) => {
    if (borrando !== r.id) return setBorrando(r.id)
    setBorrando(null)
    try {
      await acciones.borrarRender(demo.id, r.id)
    } catch (e) {
      fallar(e, 'No se pudo borrar.')
    }
  }

  return (
    <Modal
      abierto
      encima
      onCerrar={onCerrar}
      titulo="Renderizar con IA"
      subtitulo="Del plano a una foto hiperrealista de cada ambiente"
      pie={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button variant="secundario" onClick={copiarPedidos} disabled={!base || !elegidos.length}>
            {copiado === 'todos' ? <Check className="size-4" /> : <Copy className="size-4" />} {copiado === 'todos' ? 'Copiados' : 'Pedidos para ChatGPT'}
          </Button>
          <Button onClick={() => generar(elegidos)} disabled={!base || !elegidos.length || !conClave.length || ocupado !== null}>
            {ocupado === 'generar' ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
            Renderizar {elegidos.length || ''} {elegidos.length === 1 ? 'ambiente' : 'ambientes'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        <section className="flex flex-col gap-2">
          <p className="text-sm font-semibold">1. Plano, boceto o foto de obra</p>
          {base ? (
            <div className="flex min-w-0 items-center gap-3 rounded-xl border border-borde bg-superficie p-2.5">
              <img src={urlDemos(base)} alt="Base" className="h-20 w-28 shrink-0 rounded-lg bg-white object-contain" />
              <div className="min-w-0 flex-1 text-sm">
                {ocupado === 'ambientes' ? (
                  <span className="flex items-center gap-2 text-tenue">
                    <Loader2 className="size-4 animate-spin" /> Claude está mirando el plano…
                  </span>
                ) : (
                  <span className="flex flex-col items-start gap-1">
                    <span className="text-tenue">La IA respeta paredes, ventanas y muebles de esta imagen.</span>
                    <button type="button" onClick={leerAmbientes} disabled={ocupado !== null} className="cursor-pointer text-xs font-semibold text-acento-texto hover:underline disabled:opacity-50">
                      Buscar los ambientes del plano
                    </button>
                  </span>
                )}
              </div>
              <Button size="sm" variant="secundario" onClick={() => archivoBase.current?.click()} disabled={ocupado !== null}>
                Cambiar
              </Button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => archivoBase.current?.click()}
              disabled={ocupado !== null}
              className="flex min-h-28 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-borde-fuerte text-sm text-tenue hover:bg-hover hover:text-texto"
            >
              {ocupado === 'base' ? <Loader2 className="size-5 animate-spin" /> : <ImagePlus className="size-5" />}
              {ocupado === 'base' ? 'Subiendo…' : 'Subir el plano (o una captura de SketchUp, un boceto o una foto de la obra)'}
            </button>
          )}
          <input ref={archivoBase} type="file" accept="image/*" hidden onChange={(e) => subirBase(e.target.files?.[0])} />
        </section>

        {base && (
          <section className="flex flex-col gap-2">
            <p className="text-sm font-semibold">2. Ambientes</p>
            <ul className="flex flex-col gap-1.5">
              {filas.map((f, i) => (
                <li key={`${f.nombre}-${i}`} className="flex min-w-0 items-center gap-2.5 rounded-xl border border-borde bg-superficie px-3 py-2">
                  <input
                    type="checkbox"
                    checked={f.elegido}
                    onChange={(e) => setFilas((l) => l.map((x, j) => (j === i ? { ...x, elegido: e.target.checked } : x)))}
                    className="size-[18px] shrink-0 accent-acento"
                    aria-label={f.nombre}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{f.nombre}</span>
                    {f.vista && <span className="block truncate text-xs text-tenue">{f.vista}</span>}
                  </span>
                  <button
                    type="button"
                    onClick={() => pedirManual(f)}
                    disabled={ocupado !== null}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1 text-xs font-semibold text-acento-texto hover:underline disabled:opacity-50"
                    title="Subí la foto que hiciste en ChatGPT para este ambiente"
                  >
                    {ocupado === `manual:${f.nombre}` ? <Loader2 className="size-3 animate-spin" /> : <Upload className="size-3" />} Subir la de ChatGPT
                  </button>
                </li>
              ))}
            </ul>
            <div className="flex gap-2">
              <Input value={nuevo} onChange={(e) => setNuevo(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && sumarAmbiente()} placeholder="Sumar un ambiente (ej. Terraza)" className="min-w-0 flex-1" />
              <Button variant="secundario" onClick={sumarAmbiente} disabled={!nuevo.trim()}>
                <Plus className="size-4" />
              </Button>
            </div>
            <input ref={archivoManual} type="file" accept="image/*" hidden onChange={(e) => subirManual(e.target.files?.[0])} />
          </section>
        )}

        {base && (
          <section className="flex flex-col gap-3">
            <p className="text-sm font-semibold">3. Cómo se ve</p>
            {(
              [
                ['Estilo', ESTILOS, estilo, setEstilo],
                ['Luz', LUCES, luz, setLuz],
                ['Gente', GENTE, gente, setGente],
              ] as const
            ).map(([titulo, ops, valor, cambiar]) => (
              <div key={titulo} className="flex flex-col gap-1">
                <span className="text-xs text-tenue">{titulo}</span>
                <div className="max-w-full overflow-x-auto">
                  <Segmentado opciones={ops as { valor: string; label: string }[]} valor={valor} onChange={cambiar as (v: string) => void} />
                </div>
              </div>
            ))}
            <Textarea rows={2} value={cambio} onChange={(e) => setCambio(e.target.value)} maxLength={400} placeholder="Algo más (opcional): «piso de madera», «cocina blanca», «vista al cerro»" />
            {conClave.length > 1 && (
              <div className="flex flex-col gap-1">
                <span className="text-xs text-tenue">Con</span>
                <div>
                  <Segmentado opciones={conClave.map((k) => ({ valor: k, label: NOMBRE_PROVEEDOR_RENDER[k] }))} valor={proveedor} onChange={setProveedor} />
                </div>
              </div>
            )}
            {prov && !conClave.length && (
              <p className="rounded-xl bg-elevada p-3 text-sm text-tenue">
                Para que el hub los haga solo falta la clave de Gemini (<code>GEMINI_API_KEY</code>) o de OpenAI (<code>OPENAI_API_KEY</code>) en
                los secrets de Supabase. Mientras tanto: <b className="text-texto">Pedidos para ChatGPT</b>, pegalos en un chat con el plano y subí
                cada foto con <b className="text-texto">Subir la de ChatGPT</b>.
              </p>
            )}
          </section>
        )}

        {aviso && <p className="rounded-xl bg-elevada p-3 text-sm">{aviso}</p>}
        {error && (
          <p className="flex gap-2 rounded-xl bg-peligro-tenue p-3 text-sm text-peligro">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {error}
          </p>
        )}

        {renders.length > 0 && (
          <section className="flex flex-col gap-2">
            <p className="text-sm font-semibold">Renders</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {renders.map((r) => {
                const cortado = renderColgado(r)
                const usado = !!r.path && enLaDemo.has(r.path)
                return (
                  <figure key={r.id} className="m-0 min-w-0 overflow-hidden rounded-xl border border-borde bg-elevada">
                    <div className="relative aspect-video bg-superficie">
                      {r.estado === 'listo' && r.path ? (
                        <a href={urlDemos(r.path)} target="_blank" rel="noreferrer" title="Ver en grande">
                          <img src={urlDemos(r.path)} alt={r.ambiente} className="size-full object-cover" loading="lazy" />
                        </a>
                      ) : r.estado === 'generando' && !cortado ? (
                        <span className="absolute inset-0 grid place-items-center text-sm text-tenue">
                          <span className="flex items-center gap-2">
                            <Loader2 className="size-4 animate-spin" /> Renderizando…
                          </span>
                        </span>
                      ) : (
                        <span className="absolute inset-0 grid place-items-center p-3 text-center text-xs text-peligro" title={r.error}>
                          {cortado ? 'Se cortó: probá de nuevo.' : `No salió: ${r.error ?? 'error'}`}
                        </span>
                      )}
                      <span className="absolute top-1.5 left-1.5 rounded-full bg-black/60 px-2 py-0.5 text-[11px] text-white">
                        {r.ambiente} · {NOMBRE_PROVEEDOR_RENDER[r.proveedor]}
                      </span>
                    </div>
                    <figcaption className="flex flex-wrap items-center gap-x-3 gap-y-1.5 p-2.5 text-xs">
                      {r.estado === 'listo' &&
                        (usado ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-ok">
                            <Check className="size-3" /> En la demo
                          </span>
                        ) : (
                          <button type="button" onClick={() => usar(r)} className="inline-flex cursor-pointer items-center gap-1 font-semibold text-acento-texto hover:underline">
                            <Wand2 className="size-3" /> Usar en la demo
                          </button>
                        ))}
                      {conClave.length > 0 && r.estado !== 'generando' && (
                        <button
                          type="button"
                          onClick={() => generar([{ nombre: r.ambiente, vista: r.vista }])}
                          disabled={ocupado !== null}
                          className="inline-flex cursor-pointer items-center gap-1 text-suave hover:text-texto disabled:opacity-50"
                          title="Otra versión con el estilo y el cambio de arriba"
                        >
                          <RotateCcw className="size-3" /> Otra versión
                        </button>
                      )}
                      <button type="button" onClick={() => copiar(r.id, r.pedido)} className="inline-flex cursor-pointer items-center gap-1 text-suave hover:text-texto">
                        <Copy className="size-3" /> {copiado === r.id ? 'Copiado' : 'Pedido'}
                      </button>
                      {r.path && (
                        <a href={urlDemos(r.path)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-suave hover:text-texto">
                          <ExternalLink className="size-3" /> Abrir
                        </a>
                      )}
                      <button type="button" onClick={() => borrar(r)} className="ml-auto inline-flex cursor-pointer items-center gap-1 text-tenue hover:text-peligro">
                        <Trash2 className="size-3" /> {borrando === r.id ? 'Tocá de nuevo' : ''}
                      </button>
                    </figcaption>
                  </figure>
                )
              })}
            </div>
          </section>
        )}
      </div>
    </Modal>
  )
}
