import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { AlertCircle, ExternalLink, ImagePlus, Link2, Loader2, Pencil, Plus, RefreshCw, Trash2, X } from 'lucide-react'
import { Button } from '../components/ui/Button'
import { BotonIcono } from '../components/ui/BotonIcono'
import { Field, Input } from '../components/ui/Field'
import { Modal } from '../components/ui/Modal'
import { PantallaCarga } from '../components/ui/Spinner'
import { ConEnlaces } from '../components/ui/ConEnlaces'
import { IconoInstagram } from '../components/ui/IconoInstagram'
import { urlFoto, useEstudio, type DatosPanel, type FotoPanel, type SubPanel } from '../features/redes/useEstudio'

/**
 * /estudio/:clave — portal de prueba de la herramienta "Panel de redes" (Estudio de contenido con IA). Lo usa un
 * creador de contenido, sin sesión y sin ver el hub: arma un sub-panel por marca (la suya y las de sus clientes)
 * pegando el Instagram y la web y, si hace falta, fotos (Drive, compu o celular). Cada panel tiene su link público.
 */
export function EstudioRedesPage() {
  const { clave } = useParams()
  const e = useEstudio(clave)
  const [editando, setEditando] = useState<SubPanel | 'nuevo' | null>(null)

  useEffect(() => {
    document.title = 'Panel de redes'
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex, nofollow'
    document.head.appendChild(meta)
    return () => meta.remove()
  }, [])

  if (e.cargando) return <PantallaCarga />
  if (!e.cuenta)
    return (
      <div className="grid min-h-dvh place-items-center bg-fondo p-6 text-center">
        <div className="max-w-md">
          <p className="text-lg font-semibold">{e.pausada ? 'Esta cuenta está pausada.' : 'Este link no está disponible.'}</p>
          <p className="mt-1 text-sm text-tenue">{e.pausada ? 'Escribinos para reactivarla.' : 'Pedile uno nuevo a quien te lo mandó.'}</p>
        </div>
      </div>
    )

  const lleno = e.cuenta.usados >= e.cuenta.tope
  return (
    <div className="min-h-dvh bg-fondo">
      <div className="mx-auto w-full max-w-[1240px] px-4 pt-8 pb-6 md:px-10">
        <header className="mb-6 flex flex-wrap items-end gap-3">
          <div className="min-w-0 basis-full sm:flex-1 sm:basis-auto">
            <p className="text-xs font-semibold tracking-[.14em] text-acento-texto uppercase">Panel de redes</p>
            <h1 className="mt-1 truncate text-[28px] leading-tight font-bold sm:text-[32px]">{e.cuenta.nombre}</h1>
          </div>
          <span className="mr-auto text-sm text-tenue sm:mr-0">
            {e.cuenta.usados} de {e.cuenta.tope} paneles
          </span>
          <Button onClick={() => setEditando('nuevo')} disabled={lleno} title={lleno ? 'Borrá un panel para armar otro' : undefined}>
            <Plus className="size-4" /> Nuevo panel
          </Button>
        </header>

        {e.error && (
          <p className="mb-4 rounded-xl border border-peligro-tenue px-4 py-3 text-sm text-peligro">
            <ConEnlaces texto={e.error} />
          </p>
        )}

        {e.paneles.length === 0 ? (
          <button
            type="button"
            onClick={() => setEditando('nuevo')}
            className="grid w-full cursor-pointer place-items-center rounded-2xl border border-dashed border-borde-fuerte px-6 py-16 text-center hover:border-tenue"
          >
            <span>
              <Plus className="mx-auto mb-2 size-6 text-acento-texto" />
              <span className="block font-semibold">Armá tu primer panel</span>
              <span className="mt-1 block text-sm text-tenue">Pegá el Instagram de la marca y se arma solo.</span>
            </span>
          </button>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {e.paneles.map((p) => (
              <Tarjeta key={p.id} p={p} onEditar={() => setEditando(p)} onRehacer={() => e.rehacer(p.id)} onBorrar={() => e.borrar(p.id)} />
            ))}
          </div>
        )}
      </div>
      <footer className="pb-8 text-center text-xs text-tenue">
        Tecnología de <b className="font-semibold text-suave">brixx</b>
      </footer>

      {editando && <FormPanel panel={editando === 'nuevo' ? null : editando} subir={e.subir} onGuardar={e.guardar} onCerrar={() => setEditando(null)} />}
    </div>
  )
}

function Tarjeta({ p, onEditar, onRehacer, onBorrar }: { p: SubPanel; onEditar: () => void; onRehacer: () => Promise<void>; onBorrar: () => Promise<void> }) {
  const [copiado, setCopiado] = useState(false)
  const [borrando, setBorrando] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const link = `${window.location.origin}/redes/${p.token}`
  const trabajando = p.estado === 'trabajando'
  const listo = p.estado === 'listo'
  const accion = async (f: () => Promise<void>) => {
    setAviso(null)
    try {
      await f()
    } catch (err) {
      setAviso(err instanceof Error ? err.message : 'No se pudo.')
    }
  }
  const nombre = p.marca || p.handle || 'Panel'
  return (
    <article className="flex flex-col rounded-2xl border border-borde bg-superficie p-4">
      <div className="flex items-center gap-3">
        {p.logo ? (
          <img src={p.logo} alt="" className="size-11 shrink-0 rounded-full object-cover" />
        ) : (
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-elevada text-sm font-semibold text-suave">
            {nombre.slice(0, 2).toUpperCase()}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{nombre}</p>
          <p className="flex items-center gap-1 truncate text-[13px] text-tenue">
            {p.handle && <IconoInstagram className="size-3 shrink-0" />}
            {[p.handle && `@${p.handle}`, p.seguidores ? `${p.seguidores.toLocaleString('es-AR')} seguidores` : null].filter(Boolean).join(' · ') ||
              (p.media.length ? `${p.media.length} ${p.media.length === 1 ? 'foto' : 'fotos'}` : '')}
          </p>
        </div>
      </div>

      <div className="mt-3 min-h-5 text-[13px]">
        {trabajando ? (
          <span className="inline-flex items-center gap-1.5 text-acento-texto">
            <Loader2 className="size-3.5 animate-spin" /> Armando el panel…
          </span>
        ) : p.estado === 'error' ? (
          <span className="flex items-start gap-1.5 text-peligro">
            <AlertCircle className="mt-px size-3.5 shrink-0" />
            <span className="line-clamp-2" title={p.error ?? undefined}>
              <ConEnlaces texto={p.error ?? 'No se pudo armar.'} />
            </span>
          </span>
        ) : listo ? (
          <span className="text-tenue">
            Actualizado{' '}
            {new Date(p.actualizado).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}
            {p.avisos[0] && (
              <span className="mt-0.5 line-clamp-1 text-tenue/80" title={p.avisos.join('\n')}>
                {p.avisos[0]}
              </span>
            )}
          </span>
        ) : null}
        {aviso && <span className="mt-1 block text-peligro">{aviso}</span>}
      </div>

      <div className="mt-3 flex items-center gap-1 border-t border-borde pt-2.5">
        <BotonIcono nombre="Abrir el panel" href={listo ? link : undefined} deshabilitado={!listo} className={listo ? undefined : 'opacity-35'}>
          <ExternalLink className="size-4" />
        </BotonIcono>
        <BotonIcono
          nombre={copiado ? 'Link copiado' : 'Copiar el link para el cliente'}
          tono={copiado ? 'ok' : 'acento'}
          deshabilitado={!listo}
          className={listo ? undefined : 'opacity-35'}
          onClick={async () => {
            if (navigator.share && matchMedia('(pointer: coarse)').matches) {
              await navigator.share({ title: `Panel de redes · ${nombre}`, url: link }).catch(() => {})
              return
            }
            await navigator.clipboard.writeText(link)
            setCopiado(true)
            setTimeout(() => setCopiado(false), 1800)
          }}
        >
          <Link2 className="size-4" />
        </BotonIcono>
        <BotonIcono nombre="Editar" tono="tenue" deshabilitado={trabajando} className={trabajando ? 'opacity-35' : undefined} onClick={onEditar}>
          <Pencil className="size-4" />
        </BotonIcono>
        <BotonIcono
          nombre="Actualizar con lo último de Instagram"
          tono="tenue"
          deshabilitado={trabajando}
          className={trabajando ? 'opacity-35' : undefined}
          onClick={() => accion(onRehacer)}
        >
          <RefreshCw className="size-4" />
        </BotonIcono>
        <span className="flex-1" />
        <BotonIcono
          nombre={borrando ? 'Tocá otra vez para borrar' : 'Borrar'}
          tono={borrando ? 'peligro' : 'tenue'}
          onClick={() => (borrando ? accion(onBorrar) : (setBorrando(true), setTimeout(() => setBorrando(false), 3000)))}
        >
          <Trash2 className="size-4" />
        </BotonIcono>
      </div>
    </article>
  )
}

function FormPanel({
  panel,
  subir,
  onGuardar,
  onCerrar,
}: {
  panel: SubPanel | null
  subir: (f: File) => Promise<FotoPanel>
  onGuardar: (d: DatosPanel) => Promise<void>
  onCerrar: () => void
}) {
  const [marca, setMarca] = useState(panel?.marca ?? '')
  const [instagram, setInstagram] = useState(panel?.instagram ? `@${panel.instagram}` : '')
  const [web, setWeb] = useState(panel?.web ?? '')
  const [drive, setDrive] = useState(panel?.drive ?? '')
  const [media, setMedia] = useState<FotoPanel[]>(panel?.media ?? [])
  const [subiendo, setSubiendo] = useState(0)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const archivos = useRef<HTMLInputElement>(null)

  const sumar = async (lista: FileList | null) => {
    if (!lista?.length) return
    setError(null)
    const fotos = [...lista].slice(0, 40 - media.length)
    setSubiendo((n) => n + fotos.length)
    for (const f of fotos) {
      try {
        const m = await subir(f)
        setMedia((v) => [...v, m])
      } catch (err) {
        setError(err instanceof Error ? err.message : 'No se pudo subir una foto.')
      } finally {
        setSubiendo((n) => n - 1)
      }
    }
  }

  const guardar = async () => {
    setGuardando(true)
    setError(null)
    try {
      await onGuardar({ id: panel?.id, marca, instagram, web, drive, media })
      onCerrar()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal
      abierto
      onCerrar={onCerrar}
      titulo={panel ? `Editar ${panel.marca ?? 'panel'}` : 'Nuevo panel'}
      pie={
        <Button onClick={guardar} disabled={guardando || subiendo > 0 || !marca.trim()} className="w-full">
          {guardando ? <Loader2 className="size-4 animate-spin" /> : null}
          {panel ? 'Guardar y actualizar' : 'Armar el panel'}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="Marca">
          <Input value={marca} onChange={(ev) => setMarca(ev.target.value)} placeholder="Nombre de la marca o del cliente" autoFocus={!panel} />
        </Field>
        <Field label="Instagram" ayuda="Cuenta de empresa o de creador: las personales no se pueden leer.">
          <Input value={instagram} onChange={(ev) => setInstagram(ev.target.value)} placeholder="instagram.com/marca o @marca" inputMode="url" />
        </Field>
        <Field label="Web" ayuda="Opcional: para entender qué hace la marca.">
          <Input value={web} onChange={(ev) => setWeb(ev.target.value)} placeholder="marca.com" inputMode="url" />
        </Field>
        <Field label="Fotos de la marca" ayuda="Opcional: completan el panel si Instagram tiene pocas publicaciones o no se puede leer.">
          <div className="flex flex-col gap-2.5">
            <Input value={drive} onChange={(ev) => setDrive(ev.target.value)} placeholder="Link de una carpeta de Google Drive compartida" inputMode="url" />
            <div className="grid grid-cols-5 gap-2 sm:grid-cols-6">
              {media.map((m) => (
                <div key={m.path} className="group relative aspect-square overflow-hidden rounded-lg bg-elevada">
                  <img src={urlFoto(m.path)} alt="" className="size-full object-cover" />
                  <button
                    type="button"
                    aria-label="Sacar"
                    onClick={() => setMedia((v) => v.filter((x) => x.path !== m.path))}
                    className="absolute top-1 right-1 grid size-5 cursor-pointer place-items-center rounded-full bg-black/70 text-white"
                  >
                    <X className="size-3" />
                  </button>
                </div>
              ))}
              {Array.from({ length: subiendo }).map((_, i) => (
                <div key={`s${i}`} className="grid aspect-square place-items-center rounded-lg bg-elevada">
                  <Loader2 className="size-4 animate-spin text-tenue" />
                </div>
              ))}
              {media.length < 40 && (
                <button
                  type="button"
                  onClick={() => archivos.current?.click()}
                  aria-label="Subir fotos"
                  className="grid aspect-square cursor-pointer place-items-center rounded-lg border border-dashed border-borde-fuerte text-tenue hover:border-tenue hover:text-texto"
                >
                  <ImagePlus className="size-5" />
                </button>
              )}
            </div>
            <input
              ref={archivos}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(ev) => {
                void sumar(ev.target.files)
                ev.target.value = ''
              }}
            />
          </div>
        </Field>
        {error && (
          <p className="text-sm text-peligro">
            <ConEnlaces texto={error} />
          </p>
        )}
      </div>
    </Modal>
  )
}
