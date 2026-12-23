import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, Download, Film, Loader2, Music, RefreshCw, Sparkles, Wand2, X } from 'lucide-react'
import type { PanelContenido, PiezaContenido } from '../../../types/db'
import { useAuth } from '../../../auth/AuthProvider'
import { Button } from '../../../components/ui/Button'
import { ErrorBox } from '../../../components/ui/ErrorBox'
import { Field, Input, Select, Textarea } from '../../../components/ui/Field'
import { Modal } from '../../../components/ui/Modal'
import { borrarMedios, nombrePanel, subirBlob } from '../useContenido'
import { LETRAS, type EstiloReel } from './dibujo'
import { corregirTramo, textoTramo, type Palabra, type PlanReel } from './linea'
import { bajarLogo, guardarEstilo, leerMarca, pedirPlan, transcribir, type MarcaReel } from './useReel'
import { abrirClips, armarReel, audioParaTranscribir, Cancelado, cerrarClips, cuadrosDeMuestra, leerMusica, type Clip, type Reel } from './video'

const mensaje = (e: unknown) => (e instanceof Error ? e.message : 'No se pudo armar el reel.')
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`

/**
 * Reel solo (0107): se eligen los videos como salieron del celular y sale el reel con el estilo de la marca. Después se
 * corrige a mano o con un pedido, y se guarda como borrador. Cerrar sin guardar descarta todo.
 */
export default function FormReel({
  panel,
  fecha,
  guardar,
  onCerrar,
}: {
  panel: PanelContenido
  fecha: string
  guardar: (d: Partial<PiezaContenido>, id: string | null) => Promise<PiezaContenido>
  onCerrar: () => void
}) {
  const { miembro } = useAuth()
  const [marca, setMarca] = useState<MarcaReel | null>(null)
  const [estilo, setEstilo] = useState<EstiloReel | null>(null)
  const [archivos, setArchivos] = useState<File[]>([])
  const [indicacion, setIndicacion] = useState('')
  const [musica, setMusica] = useState<File | null>(null)
  const [plan, setPlan] = useState<PlanReel | null>(null)
  const [palabras, setPalabras] = useState<Palabra[]>([])
  const [acostados, setAcostados] = useState<boolean[]>([])
  const [reel, setReel] = useState<(Reel & { url: string; tapa: string }) | null>(null)
  const [paso, setPaso] = useState<string | null>(null)
  const [avance, setAvance] = useState<number | null>(null)
  const [cambios, setCambios] = useState(false)
  const [pedido, setPedido] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [seguro, setSeguro] = useState(false)
  const clips = useRef<Clip[]>([])
  const cuadros = useRef<{ s: number; jpg: string }[]>([])
  const corta = useRef<AbortController | null>(null)
  const elegir = useRef<HTMLInputElement>(null)
  const elegirMusica = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let vivo = true
    leerMarca(panel)
      .then((m) => {
        if (!vivo) return
        setMarca(m)
        setEstilo(m.estilo)
      })
      .catch((e) => vivo && setError(mensaje(e)))
    return () => {
      vivo = false
    }
  }, [panel])
  useEffect(
    () => () => {
      corta.current?.abort()
      cerrarClips(clips.current)
    },
    [],
  )
  useEffect(
    () => () => {
      if (!reel) return
      URL.revokeObjectURL(reel.url)
      URL.revokeObjectURL(reel.tapa)
    },
    [reel],
  )

  const cerrar = useCallback(() => {
    if ((paso || reel) && !seguro) return setSeguro(true)
    onCerrar()
  }, [paso, reel, seguro, onCerrar])

  /** Corre un trabajo largo; si se cierra la hoja, se corta y no toca nada más */
  const correr = async (f: (s: AbortSignal) => Promise<void>) => {
    const c = new AbortController()
    corta.current = c
    setError(null)
    setSeguro(false)
    try {
      await f(c.signal)
    } catch (e) {
      if (!c.signal.aborted && !(e instanceof Cancelado)) setError(mensaje(e))
    }
    if (c.signal.aborted) return
    setPaso(null)
    setAvance(null)
  }

  const montar = async (p: PlanReel, w: Palabra[], signal: AbortSignal) => {
    if (!marca || !estilo) return
    setPaso('Armando el video')
    setAvance(0)
    const [logo, cancion] = await Promise.all([bajarLogo(marca.logo), musica ? leerMusica(musica) : null])
    const r = await armarReel({ clips: clips.current, palabras: w, plan: p, capa: { titulo: p.titulo, handle: marca.handle, logo, estilo }, musica: cancion, avance: setAvance, signal })
    if (signal.aborted) return
    setReel({ ...r, url: URL.createObjectURL(r.video), tapa: URL.createObjectURL(r.portada) })
    setCambios(false)
  }

  const empezar = () =>
    correr(async (s) => {
      if (!estilo) return
      setPaso('Mirando los videos')
      cerrarClips(clips.current)
      clips.current = []
      const abiertos = await abrirClips(archivos)
      if (s.aborted) return cerrarClips(abiertos)
      clips.current = abiertos
      setAcostados(await Promise.all(abiertos.map(async (c) => (await c.video.getDisplayWidth()) / (await c.video.getDisplayHeight()) > 0.6)))
      cuadros.current = await cuadrosDeMuestra(abiertos, s)
      if (JSON.stringify(estilo) !== JSON.stringify(marca?.estilo)) await guardarEstilo(panel.id, estilo)
      setPaso('Escuchando lo que dicen')
      const audio = await audioParaTranscribir(abiertos, s)
      const w = audio ? await transcribir(audio, s) : []
      if (s.aborted) return
      setPalabras(w)
      setPaso('Eligiendo lo mejor')
      const p = await pedirPlan({ panel_id: panel.id, clips: abiertos.map((c) => c.dura), palabras: w, cuadros: cuadros.current, indicacion, tono: estilo.tono })
      if (s.aborted) return
      setPlan(p)
      // Con el plan ya decidido, si falla el armado se puede corregir y volver a armar
      setCambios(true)
      await montar(p, w, s)
    })

  const pedirCambio = () =>
    correr(async (s) => {
      if (!plan || !estilo || !pedido.trim()) return
      setPaso('Aplicando el cambio')
      const p = await pedirPlan({ panel_id: panel.id, clips: clips.current.map((c) => c.dura), palabras, cuadros: cuadros.current, indicacion: pedido, tono: estilo.tono, anterior: plan })
      if (s.aborted) return
      setPlan(p)
      setPedido('')
      setCambios(true)
      await montar(p, palabras, s)
    })

  const rearmar = () =>
    correr(async (s) => {
      if (!plan || !estilo) return
      if (JSON.stringify(estilo) !== JSON.stringify(marca?.estilo)) {
        await guardarEstilo(panel.id, estilo)
        setMarca((m) => m && { ...m, estilo })
      }
      await montar(plan, palabras, s)
    })

  const guardarReel = () =>
    correr(async () => {
      if (!plan || !reel) return
      setPaso('Guardando')
      const medios: { path: string }[] = []
      try {
        medios.push(await subirBlob(panel.id, reel.video, 'mp4'))
        medios.push(await subirBlob(panel.id, reel.portada, 'jpg'))
        await guardar(
          { panel_id: panel.id, titulo: plan.titulo, caption: plan.caption.trim(), medios, fecha: new Date(`${fecha}:00-03:00`).toISOString(), estado: 'borrador', creado_por: miembro?.nombre ?? null },
          null,
        )
      } catch (e) {
        await borrarMedios(medios.map((m) => m.path))
        throw e
      }
      onCerrar()
    })

  const cambiar = (d: Partial<PlanReel>) => {
    setPlan((p) => p && { ...p, ...d })
    setCambios(true)
  }
  const cambiarEstilo = (d: Partial<EstiloReel>) => {
    setEstilo((e) => e && { ...e, ...d })
    if (plan) setCambios(true)
  }
  const trabajando = !!paso

  return (
    <Modal
      abierto
      onCerrar={cerrar}
      titulo="Reel automático"
      subtitulo={`Para ${nombrePanel(panel)}`}
      pie={
        !plan ? (
          <Button onClick={empezar} disabled={trabajando || !archivos.length || !estilo}>
            {trabajando ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />} Armar el reel
          </Button>
        ) : cambios || !reel ? (
          <Button onClick={rearmar} disabled={trabajando}>
            {trabajando ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />} Armar de nuevo
          </Button>
        ) : (
          <>
            <Button onClick={guardarReel} disabled={trabajando}>
              {trabajando ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />} Guardar borrador
            </Button>
            <a
              href={reel.url}
              download={`reel-${plan.titulo.normalize('NFD').replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase().slice(0, 40)}.mp4`}
              className="inline-flex min-h-[44px] items-center gap-2 px-3 text-sm font-semibold text-suave hover:text-texto"
            >
              <Download className="size-4" /> Bajar
            </a>
          </>
        )
      }
    >
      <div className="space-y-5">
        {seguro && (
          <div className="flex flex-wrap items-center gap-3 rounded-lg bg-aviso-tenue px-3.5 py-3 text-sm">
            <span className="min-w-0 flex-1">{trabajando ? 'Si cerrás ahora, se pierde lo que se está armando.' : 'El reel no está guardado. Si cerrás, se pierde.'}</span>
            <Button size="sm" variant="secundario" onClick={() => setSeguro(false)}>
              Seguir
            </Button>
            <Button size="sm" variant="peligro" onClick={onCerrar}>
              Cerrar igual
            </Button>
          </div>
        )}
        {error && <ErrorBox mensaje={error} />}
        {trabajando && (
          <div className="rounded-xl border border-borde bg-superficie p-4" role="status">
            <p className="flex items-center gap-2 font-semibold">
              <Loader2 className="size-4 animate-spin text-acento-texto" /> {paso}
              {avance != null && <span className="ml-auto text-sm text-tenue tabular-nums">{Math.round(avance * 100)}%</span>}
            </p>
            {avance != null && (
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-elevada">
                <div className="h-full rounded-full bg-acento" style={{ width: `${avance * 100}%` }} />
              </div>
            )}
          </div>
        )}

        {!plan ? (
          <fieldset disabled={trabajando} className="min-w-0 space-y-5">
            <div>
              <button
                type="button"
                onClick={() => elegir.current?.click()}
                className="flex w-full cursor-pointer flex-col items-center gap-2 rounded-2xl border border-dashed border-borde-fuerte px-4 py-8 text-center hover:border-acento"
              >
                <Film className="size-6 text-tenue" />
                <span className="font-semibold">{archivos.length ? 'Agregar más videos' : 'Elegí los videos'}</span>
                <span className="text-sm text-tenue">Como salieron del celular. Hasta 8, 10 minutos en total.</span>
              </button>
              <input
                ref={elegir}
                type="file"
                accept="video/*"
                multiple
                hidden
                onChange={(e) => {
                  const l = Array.from(e.target.files ?? [])
                  e.target.value = ''
                  setArchivos((a) => [...a, ...l].slice(0, 8))
                }}
              />
              {archivos.length > 0 && (
                <ul className="mt-2 divide-y divide-borde">
                  {archivos.map((a, i) => (
                    <li key={i} className="flex items-center gap-3 py-1.5 text-sm">
                      <span className="min-w-0 flex-1 truncate">{a.name}</span>
                      <span className="shrink-0 text-tenue">{Math.max(1, Math.round(a.size / 1_048_576))} MB</span>
                      <Button size="icono" variant="fantasma" aria-label={`Sacar ${a.name}`} onClick={() => setArchivos((x) => x.filter((_, j) => j !== i))}>
                        <X className="size-4" />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <Field label="Qué tiene que contar (opcional)">
              <Input value={indicacion} onChange={(e) => setIndicacion(e.target.value)} maxLength={1000} placeholder="Ej.: que se destaque el envío gratis" />
            </Field>
            {estilo && <Estilo estilo={estilo} cambiar={cambiarEstilo} abierto />}
          </fieldset>
        ) : (
          <>
            {reel && (
              <div className="flex flex-wrap items-start gap-4">
                <video key={reel.url} src={reel.url} poster={reel.tapa} controls playsInline className="aspect-[9/16] w-56 rounded-xl bg-black" />
                <div>
                  <p className="mb-1.5 text-sm font-semibold">Portada</p>
                  <img src={reel.tapa} alt="Portada del reel" className="aspect-[9/16] w-24 rounded-lg" />
                  <p className="mt-2 text-sm text-tenue tabular-nums">{mmss(reel.dura)}</p>
                </div>
              </div>
            )}
            {cambios && !trabajando && reel && <p className="text-sm text-aviso">Hay cambios que todavía no están en el video. Tocá Armar de nuevo.</p>}
            <fieldset disabled={trabajando} className="min-w-0 space-y-5">
              <Field label="Pedir un cambio">
                <span className="flex gap-2">
                  <Input value={pedido} onChange={(e) => setPedido(e.target.value)} maxLength={1000} placeholder="Ej.: más corto y que arranque con el precio" />
                  <Button variant="secundario" onClick={pedirCambio} disabled={!pedido.trim()}>
                    <Wand2 className="size-4" /> Pedir
                  </Button>
                </span>
              </Field>
              <Field label="Gancho">
                <Input value={plan.titulo} onChange={(e) => cambiar({ titulo: e.target.value })} maxLength={90} />
              </Field>
              <div>
                <p className="mb-1.5 text-sm font-semibold">Partes</p>
                <ul className="space-y-2">
                  {plan.tramos.map((t, i) => (
                    <Parte
                      key={`${t.primera}-${t.desde}-${i}`}
                      texto={textoTramo(t, plan, palabras)}
                      fuera={!!t.fuera}
                      hablada={t.primera >= 0}
                      quitar={() => cambiar({ tramos: plan.tramos.map((x, j) => (j === i ? { ...x, fuera: !x.fuera } : x)) })}
                      corregir={(v) =>
                        cambiar(t.primera >= 0 ? { correcciones: corregirTramo(t, v, plan, palabras) } : { tramos: plan.tramos.map((x, j) => (j === i ? { ...x, texto: v.trim().slice(0, 80) } : x)) })
                      }
                    />
                  ))}
                </ul>
              </div>
              {acostados.some(Boolean) && (
                <div className="space-y-2">
                  <p className="text-sm font-semibold">Qué parte se ve</p>
                  {acostados.map(
                    (si, i) =>
                      si && (
                        <label key={i} className="flex items-center gap-3 text-sm">
                          <span className="w-32 truncate text-tenue">{clips.current[i]?.archivo.name}</span>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            value={plan.encuadres[i] ?? 50}
                            aria-label={`Encuadre de ${clips.current[i]?.archivo.name}`}
                            onChange={(e) => cambiar({ encuadres: acostados.map((_, j) => (j === i ? Number(e.target.value) : (plan.encuadres[j] ?? 50))) })}
                            className="min-w-0 flex-1 accent-acento"
                          />
                        </label>
                      ),
                  )}
                </div>
              )}
              {!estilo?.cierre && (
                <Field label="Cierre">
                  <Input value={plan.cierre} onChange={(e) => cambiar({ cierre: e.target.value })} maxLength={60} />
                </Field>
              )}
              <Field label={`Texto (${plan.caption.length}/2200)`}>
                <Textarea rows={7} value={plan.caption} onChange={(e) => setPlan({ ...plan, caption: e.target.value.slice(0, 2200) })} />
              </Field>
              {estilo && <Estilo estilo={estilo} cambiar={cambiarEstilo} />}
            </fieldset>
          </>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secundario" disabled={trabajando} onClick={() => elegirMusica.current?.click()}>
            <Music className="size-4" /> {musica ? 'Cambiar música' : 'Música de fondo'}
          </Button>
          {musica ? (
            <>
              <span className="min-w-0 truncate text-sm text-tenue">{musica.name}</span>
              <Button
                size="icono"
                variant="fantasma"
                aria-label="Sacar la música"
                disabled={trabajando}
                onClick={() => {
                  setMusica(null)
                  if (plan) setCambios(true)
                }}
              >
                <X className="size-4" />
              </Button>
            </>
          ) : (
            <span className="text-sm text-tenue">Opcional. Que sea propia o libre de derechos.</span>
          )}
          <input
            ref={elegirMusica}
            type="file"
            accept="audio/*"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              setMusica(f)
              if (plan) setCambios(true)
            }}
          />
        </div>
      </div>
    </Modal>
  )
}

function Parte({ texto, fuera, hablada, quitar, corregir }: { texto: string; fuera: boolean; hablada: boolean; quitar: () => void; corregir: (t: string) => void }) {
  const [v, setV] = useState(texto)
  useEffect(() => setV(texto), [texto])
  return (
    <li className={`flex items-start gap-2 ${fuera ? 'opacity-50' : ''}`}>
      <Textarea
        rows={Math.min(4, Math.ceil((v.length || 1) / 60))}
        value={v}
        disabled={fuera}
        aria-label={hablada ? 'Lo que se dice' : 'Frase en pantalla'}
        placeholder={hablada ? undefined : 'Sin texto'}
        onChange={(e) => setV(e.target.value)}
        onBlur={() => {
          if (v.trim() === texto) return
          // Lo que se dice no queda vacío: para sacarlo está el botón
          if (hablada && !v.trim()) setV(texto)
          else corregir(v)
        }}
      />
      <Button size="sm" variant="fantasma" onClick={quitar}>
        {fuera ? 'Poner' : 'Sacar'}
      </Button>
    </li>
  )
}

function Estilo({ estilo, cambiar, abierto }: { estilo: EstiloReel; cambiar: (d: Partial<EstiloReel>) => void; abierto?: boolean }) {
  const color = (label: string, k: 'color' | 'fondo') => (
    <Field label={label}>
      <input type="color" value={estilo[k]} onChange={(e) => cambiar({ [k]: e.target.value })} className="h-11 w-full cursor-pointer rounded-[10px] border border-borde bg-superficie p-1" />
    </Field>
  )
  return (
    <details open={abierto} className="rounded-2xl border border-borde bg-superficie p-4">
      <summary className="cursor-pointer font-semibold">Estilo de la marca</summary>
      <div className="mt-4 grid grid-cols-2 gap-4">
        <Field label="Letra">
          <Select value={estilo.letra} onChange={(e) => cambiar({ letra: e.target.value as EstiloReel['letra'] })}>
            {Object.entries(LETRAS).map(([k, l]) => (
              <option key={k} value={k}>
                {l.nombre}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Subtítulos">
          <Select value={estilo.subtitulos} onChange={(e) => cambiar({ subtitulos: e.target.value as EstiloReel['subtitulos'] })}>
            <option value="color">Palabra en color</option>
            <option value="caja">Palabra en caja</option>
            <option value="limpio">Limpios</option>
          </Select>
        </Field>
        {color('Color', 'color')}
        {color('Fondo', 'fondo')}
        <label className="flex min-h-[38px] cursor-pointer items-center gap-2 text-sm font-semibold">
          <input type="checkbox" className="size-4 accent-acento" checked={estilo.mayusculas} onChange={(e) => cambiar({ mayusculas: e.target.checked })} /> En mayúsculas
        </label>
        <label className="flex min-h-[38px] cursor-pointer items-center gap-2 text-sm font-semibold">
          <input type="checkbox" className="size-4 accent-acento" checked={estilo.logo} onChange={(e) => cambiar({ logo: e.target.checked })} /> Logo y @
        </label>
        <div className="col-span-2">
          <Field label="Cierre fijo (opcional)">
            <Input value={estilo.cierre} onChange={(e) => cambiar({ cierre: e.target.value })} maxLength={60} placeholder="Ej.: Escribinos por mensaje" />
          </Field>
        </div>
        <div className="col-span-2">
          <Field label="Cómo habla la marca y qué evitar (opcional)">
            <Textarea rows={2} value={estilo.tono} onChange={(e) => cambiar({ tono: e.target.value })} maxLength={600} />
          </Field>
        </div>
      </div>
      <p className="mt-3 text-[13px] text-tenue">Queda guardado para los próximos reels de este cliente.</p>
    </details>
  )
}
