import { useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Box, Copy, ExternalLink, Image as ImagenIcono, Link2, Pencil, Play, Plus, RefreshCw, Trash2, Upload, Wand2, X } from 'lucide-react'
import type { Carta, DisenoTienda, PiezaCarta, PlatoCarta, TipoCarta } from '../types/db'
import { Button } from '../components/ui/Button'
import { Badge } from '../components/ui/Badge'
import { ErrorBox } from '../components/ui/ErrorBox'
import { Field, Input, Textarea } from '../components/ui/Field'
import { Modal } from '../components/ui/Modal'
import { Segmentado } from '../components/ui/Badge'
import { PantallaCarga } from '../components/ui/Spinner'
import { cartaColgada, linkCarta, linkPlato, palabras, precioCarta, urlCartas, useCarta, useCartas } from '../features/cartas/useCartas'
import { LineaProveedores } from './CartasPage'
import { CampanaTienda } from '../features/cartas/CampanaTienda'
import { LooksTienda } from '../features/cartas/LooksTienda'
import { IdentidadTienda } from '../features/cartas/IdentidadTienda'
import { CartaForm } from '../features/cartas/CartaForm'
import { useProspectos } from '../features/pipeline/useProspectos'

/** /cartas/:id — una carta (o tienda): platos o productos con su foto, video y modelo 3D */
export function CartaPage() {
  const { id } = useParams()
  const navegar = useNavigate()
  const c = useCarta(id)
  const { eliminar, crear } = useCartas()
  const { prospectos } = useProspectos()
  const [personalizar, setPersonalizar] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [editando, setEditando] = useState(false)
  const [borrar, setBorrar] = useState(false)
  const [ocupado, setOcupado] = useState<string | null>(null)

  if (c.cargando) return <PantallaCarga />
  if (!c.carta)
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <p className="font-semibold">No encontré esta carta.</p>
        <Link to="/cartas" className="mt-2 inline-block text-acento-texto hover:underline">
          Volver a las plantillas
        </Link>
      </div>
    )
  const carta = c.carta
  const w = palabras(carta.tipo)
  const armando = carta.estado === 'armando' && !cartaColgada(carta)
  const p = c.proveedores

  /** Corre una acción sobre un plato mostrando el error o los avisos */
  const correr = async (clave: string, f: () => Promise<string[] | void>) => {
    setOcupado(clave)
    setError(null)
    setAviso(null)
    try {
      const avisos = await f()
      if (avisos && avisos.length) setAviso(avisos.join(' '))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo.')
    } finally {
      setOcupado(null)
    }
  }

  /** Lo mismo para varios platos, uno detrás de otro */
  const todos = (clave: string, lista: PlatoCarta[], f: (pl: PlatoCarta) => Promise<unknown>) =>
    correr(clave, async () => {
      for (const pl of lista) await f(pl)
    })

  const sinFoto = carta.platos.filter((x) => !x.foto || x.foto.estado === 'error')
  const conFoto = carta.platos.filter((x) => x.foto?.estado === 'listo')
  const sinVideo = conFoto.filter((x) => !x.video || x.video.estado === 'error')
  const sinModelo = conFoto.filter((x) => !x.modelo || x.modelo.estado === 'error')

  const copiar = async () => {
    await navigator.clipboard.writeText(`${location.origin}${linkCarta(carta)}`).catch(() => {})
    setAviso(
      carta.tipo === 'tienda'
        ? 'Link copiado. Sirve para la web, la bio de Instagram o un QR.'
        : 'Link copiado. Sirve para el QR de la mesa o la bio de Instagram.',
    )
  }

  /** El link de un solo producto o plato: abre la carta con él abierto (para el QR al lado del producto) */
  const copiarPlato = async (pl: PlatoCarta) => {
    await navigator.clipboard.writeText(`${location.origin}${linkPlato(carta, pl.id)}`).catch(() => {})
    setAviso(`Link de «${pl.nombre}» copiado: abre directo ese ${w.uno}. Sirve para el QR al lado del ${w.uno}.`)
  }

  return (
    <div className="mx-auto w-full max-w-[1100px] px-4 pt-6 pb-16 md:px-10 md:pt-8">
      <Link to={carta.es_plantilla ? '/cartas' : '/demos'} className="mb-4 inline-flex items-center gap-1.5 text-sm text-tenue hover:text-texto">
        <ArrowLeft className="size-4" /> {carta.es_plantilla ? 'Plantillas 3D' : 'Demos web'}
      </Link>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="mb-1.5 flex items-center gap-2">
            {armando && <Badge tono="acento">Claude está armando {w.tipoArticulo}…</Badge>}
            {(carta.estado === 'error' || cartaColgada(carta)) && <Badge tono="peligro">Con error</Badge>}
            {carta.es_plantilla ? <Badge tono="acento">Plantilla{carta.rubro ? ` · ${carta.rubro}` : ''}</Badge> : <Badge>Personalizada · en Demos web</Badge>}
            {carta.tipo === 'tienda' && <Badge>{carta.diseno === 'urbana' ? 'Tienda urbana' : 'Tienda'}</Badge>}
            <span className="text-xs text-tenue">
              {carta.platos.length} {w.varios}
            </span>
          </div>
          <h1 className="truncate text-[28px] leading-[1.1] font-bold sm:text-[34px]">{carta.titulo || carta.nombre}</h1>
          {carta.subtitulo && <p className="mt-1 text-tenue">{carta.subtitulo}</p>}
          <Fuentes carta={carta} />
        </div>
        <div className="flex flex-wrap gap-2">
          {carta.titulo && (
            <>
              <a href={linkCarta(carta)} target="_blank" rel="noreferrer">
                <Button>
                  <ExternalLink className="size-4" /> Ver {w.carta}
                </Button>
              </a>
              <Button variant="secundario" onClick={copiar}>
                <Copy className="size-4" /> Copiar link
              </Button>
            </>
          )}
          {carta.es_plantilla && carta.estado === 'lista' && (
            <Button variant="secundario" onClick={() => setPersonalizar(true)}>
              <Wand2 className="size-4" /> Personalizar para una marca
            </Button>
          )}
          <Button variant="secundario" onClick={() => setEditando(true)} disabled={armando}>
            <Pencil className="size-4" /> Editar
          </Button>
          <Button variant="fantasma" size="icono" onClick={() => setBorrar(true)} aria-label={`Borrar ${w.tipoArticulo}`} title={`Borrar ${w.tipoArticulo}`}>
            <Trash2 className="size-4" />
          </Button>
        </div>
      </div>

      {p && <LineaProveedores p={p} />}
      {carta.error && <ErrorBox mensaje={carta.error} />}
      {error && <ErrorBox mensaje={error} />}
      {aviso && (
        <div className="mb-4 flex items-start justify-between gap-3 rounded-xl border border-borde bg-elevada px-4 py-3 text-sm">
          <span>{aviso}</span>
          <button onClick={() => setAviso(null)} aria-label="Cerrar aviso" className="text-tenue hover:text-texto">
            <X className="size-4" />
          </button>
        </div>
      )}

      {borrar && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-peligro-tenue bg-superficie px-4 py-3 text-sm">
          <span>¿Borrar {w.tipoArticulo}, sus fotos, videos y modelos? No se puede deshacer.</span>
          <div className="flex gap-2">
            <Button size="sm" variant="secundario" onClick={() => setBorrar(false)}>
              Cancelar
            </Button>
            <Button
              size="sm"
              variant="peligro"
              onClick={() =>
                correr('borrar', async () => {
                  await eliminar(carta)
                  navegar(carta.es_plantilla ? '/cartas' : '/demos')
                })
              }
            >
              Borrar
            </Button>
          </div>
        </div>
      )}

      {carta.platos.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-2">
          {sinFoto.length > 0 && !!p?.fotos.length && (
            <Button size="sm" variant="secundario" disabled={!!ocupado} onClick={() => todos('fotos', sinFoto, (x) => c.foto(x.id))}>
              <ImagenIcono className="size-4" /> Fotos de los {sinFoto.length} que faltan
            </Button>
          )}
          {sinVideo.length > 0 && !!p?.videos.length && (
            <Button size="sm" variant="secundario" disabled={!!ocupado} onClick={() => todos('videos', sinVideo, (x) => c.video(x.id))}>
              <Play className="size-4" /> Video de {sinVideo.length === 1 ? 'uno' : `los ${sinVideo.length}`}
            </Button>
          )}
          {sinModelo.length > 0 && !!p?.modelos.length && (
            <Button size="sm" variant="secundario" disabled={!!ocupado} onClick={() => todos('modelos', sinModelo, (x) => c.modelo(x.id))}>
              <Box className="size-4" /> 3D de {sinModelo.length === 1 ? 'uno' : `los ${sinModelo.length}`}
            </Button>
          )}
        </div>
      )}

      {carta.tipo === 'tienda' && carta.estado !== 'armando' && (
        <IdentidadTienda
          carta={carta}
          hayRecorte={!!p?.recorte}
          onInstagram={c.identidad}
          onSubir={c.subirIdentidad}
          onQuitarFondos={() => c.quitarFondos()}
          onDeshacer={c.deshacerFondo}
        />
      )}

      {carta.tipo === 'tienda' && carta.diseno === 'urbana' && carta.estado !== 'armando' && (
        <LooksTienda carta={carta} onSubir={c.subirLook} onGuardar={c.guardarLooks} />
      )}

      {carta.tipo === 'tienda' && carta.estado !== 'armando' && (
        <CampanaTienda carta={carta} hayFotos={!!p?.fotos.length} onPedir={c.campana} onSubir={c.subirCampana} />
      )}

      <div className="grid grid-cols-1 gap-3">
        {carta.platos.map((pl) => (
          <FilaPlato
            key={pl.id}
            pl={pl}
            carta={carta}
            ocupado={ocupado}
            onLink={carta.titulo ? () => copiarPlato(pl) : undefined}
            hay={{ fotos: !!p?.fotos.length, videos: !!p?.videos.length, modelos: !!p?.modelos.length }}
            onFoto={() => correr(`foto-${pl.id}`, () => c.foto(pl.id))}
            onSubir={(f) => correr(`foto-${pl.id}`, () => c.subirFoto(pl.id, f))}
            onVideo={() => correr(`video-${pl.id}`, () => c.video(pl.id))}
            onModelo={() => correr(`modelo-${pl.id}`, () => c.modelo(pl.id))}
            onSubirModelo={(fs) => correr(`modelo-${pl.id}`, () => c.subirModelo(pl.id, fs))}
          />
        ))}
      </div>

      {personalizar && (
        <CartaForm
          prospectos={prospectos}
          hayFotos={!!p?.fotos.length}
          plantilla={carta}
          onCrear={crear}
          onCerrar={() => setPersonalizar(false)}
          onCreada={(nuevo) => {
            setPersonalizar(false)
            navegar(`/cartas/${nuevo}`)
          }}
        />
      )}
      {editando && (
        <EditarCarta
          carta={carta}
          onCerrar={() => setEditando(false)}
          onGuardar={async (datos, platos) => {
            await c.editarDatos(datos)
            await c.editarPlatos(platos)
            setEditando(false)
          }}
        />
      )}
    </div>
  )
}

function Estado({ pieza, nombre }: { pieza: PiezaCarta | null | undefined; nombre: string }) {
  if (!pieza) return null
  if (pieza.estado === 'generando')
    return (
      <Badge tono="acento">
        {nombre}: haciendo{pieza.progreso ? ` ${pieza.progreso}%` : '…'}
      </Badge>
    )
  if (pieza.estado === 'error') return <Badge tono="peligro">{nombre}: error</Badge>
  return (
    <Badge tono="ok">
      {nombre}
      {pieza.real ? ' propia' : ''}
    </Badge>
  )
}

function FilaPlato({
  pl,
  carta,
  ocupado,
  hay,
  onFoto,
  onSubir,
  onVideo,
  onModelo,
  onSubirModelo,
  onLink,
}: {
  pl: PlatoCarta
  carta: Carta
  ocupado: string | null
  onLink?: () => void
  hay: { fotos: boolean; videos: boolean; modelos: boolean }
  onFoto: () => void
  onSubir: (f: File) => void
  onVideo: () => void
  onModelo: () => void
  onSubirModelo: (fs: File[]) => void
}) {
  const archivo = useRef<HTMLInputElement>(null)
  const archivoModelo = useRef<HTMLInputElement>(null)
  const foto = pl.foto?.estado === 'listo' && pl.foto.path ? pl.foto.path : null
  const errores = [pl.foto, pl.video, pl.modelo].map((x) => x?.error).filter(Boolean)
  const generandoFoto = pl.foto?.estado === 'generando' || ocupado === `foto-${pl.id}`
  return (
    <article className="flex min-w-0 flex-col gap-4 rounded-2xl border border-borde bg-superficie p-4 sm:flex-row">
      <div className="relative aspect-square w-full shrink-0 overflow-hidden rounded-xl bg-elevada sm:w-36">
        {pl.video?.estado === 'listo' && pl.video.path ? (
          <video
            src={urlCartas(pl.video.path)}
            poster={foto ? urlCartas(foto) : undefined}
            muted
            loop
            playsInline
            autoPlay
            className="size-full object-cover"
          />
        ) : foto ? (
          <img src={urlCartas(foto)} alt="" className="size-full object-cover" loading="lazy" />
        ) : (
          <span className="grid size-full place-items-center text-sm text-tenue">{generandoFoto ? 'Haciendo la foto…' : 'Sin foto'}</span>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex min-w-0 items-baseline justify-between gap-3">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-xs text-tenue">
              {pl.categoria}
              {pl.origen === 'muestra' && <span className="rounded border border-acento/50 px-1.5 text-[11px] text-acento-texto">Muestra 3D de brixx</span>}
              {pl.origen === 'web' &&
                (pl.url ? (
                  <a href={pl.url} target="_blank" rel="noreferrer" className="rounded border border-borde-fuerte px-1.5 text-[11px] hover:text-texto">
                    De su web ↗
                  </a>
                ) : (
                  <span className="rounded border border-borde-fuerte px-1.5 text-[11px]">De su web</span>
                ))}
            </p>
            <h2 className="truncate text-lg font-bold">{pl.nombre}</h2>
          </div>
          <span className="shrink-0 font-semibold tabular">{precioCarta(pl.precio, carta.moneda)}</span>
        </div>
        {carta.tipo === 'tienda' && (
          <p className="text-xs text-tenue">
            {pl.medida ? `${pl.medida.toLocaleString('es-AR')} cm de largo (en 3D, a tamaño real)` : 'Sin medida: cargala en Editar para verlo a tamaño real'}
          </p>
        )}
        {pl.descripcion && <p className="text-sm text-suave">{pl.descripcion}</p>}
        <div className="flex flex-wrap gap-1.5">
          <Estado pieza={pl.foto} nombre="Foto" />
          <Estado pieza={pl.video} nombre="Video" />
          <Estado pieza={pl.modelo} nombre="3D" />
        </div>
        {errores.length > 0 && <p className="text-[13px] text-peligro">{errores.join(' · ')}</p>}
        <div className="mt-auto flex flex-wrap gap-2 pt-1">
          <Button
            size="sm"
            variant="secundario"
            disabled={!hay.fotos || generandoFoto}
            onClick={onFoto}
            title={hay.fotos ? undefined : 'Falta la clave de Hailuo o Runway'}
          >
            <RefreshCw className="size-4" /> {foto ? 'Otra foto con IA' : 'Foto con IA'}
          </Button>
          <Button size="sm" variant="secundario" disabled={generandoFoto} onClick={() => archivo.current?.click()}>
            <Upload className="size-4" /> Subir foto
          </Button>
          {onLink && (
            <Button size="sm" variant="secundario" onClick={onLink} title="Copia el link que abre directo este producto o plato (para un QR)">
              <Link2 className="size-4" /> Link
            </Button>
          )}
          <input
            ref={archivo}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) onSubir(f)
              e.target.value = ''
            }}
          />
          <Button
            size="sm"
            variant="secundario"
            disabled={!foto || !hay.videos || pl.video?.estado === 'generando' || ocupado === `video-${pl.id}`}
            onClick={onVideo}
            title={!hay.videos ? 'Sin crédito en Runway, Higgsfield ni Hailuo' : !foto ? 'Primero la foto' : undefined}
          >
            <Play className="size-4" /> {pl.video?.estado === 'listo' ? 'Otro video' : 'Video girando'}
          </Button>
          <Button
            size="sm"
            variant="secundario"
            disabled={!foto || !hay.modelos || pl.modelo?.estado === 'generando' || ocupado === `modelo-${pl.id}`}
            onClick={onModelo}
            title={!hay.modelos ? 'Falta la clave de Meshy o Tripo' : !foto ? 'Primero la foto' : undefined}
          >
            <Box className="size-4" /> {pl.modelo?.estado === 'listo' ? 'Otro 3D' : 'Modelo 3D'}
          </Button>
          <Button
            size="sm"
            variant="secundario"
            disabled={pl.modelo?.estado === 'generando' || ocupado === `modelo-${pl.id}`}
            onClick={() => archivoModelo.current?.click()}
            title="El .glb (y el .usdz para el iPhone) bajados de Meshy u otra app"
          >
            <Upload className="size-4" /> Subir 3D
          </Button>
          <input
            ref={archivoModelo}
            type="file"
            accept=".glb,.usdz,model/gltf-binary,model/vnd.usdz+zip"
            multiple
            className="hidden"
            onChange={(e) => {
              const fs = Array.from(e.target.files ?? [])
              if (fs.length) onSubirModelo(fs)
              e.target.value = ''
            }}
          />
        </div>
      </div>
    </article>
  )
}

type Datos = Pick<Carta, 'titulo' | 'subtitulo' | 'whatsapp' | 'tipo' | 'diseno' | 'rubro'>

/** Datos de la carta y lista de platos o productos (agregar, sacar, cambiar textos, precios y medidas) */
function EditarCarta({ carta, onCerrar, onGuardar }: { carta: Carta; onCerrar: () => void; onGuardar: (d: Datos, p: Partial<PlatoCarta>[]) => Promise<void> }) {
  const [titulo, setTitulo] = useState(carta.titulo ?? '')
  const [subtitulo, setSubtitulo] = useState(carta.subtitulo ?? '')
  const [whatsapp, setWhatsapp] = useState(carta.whatsapp ?? '')
  const [tipo, setTipo] = useState<TipoCarta>(carta.tipo ?? 'bar')
  const [diseno, setDiseno] = useState<DisenoTienda>(carta.diseno ?? 'running')
  const [rubro, setRubro] = useState(carta.rubro ?? '')
  const w = palabras(tipo)
  const [platos, setPlatos] = useState<Partial<PlatoCarta>[]>(
    carta.platos.map(({ id, categoria, nombre, descripcion, precio, medida }) => ({ id, categoria, nombre, descripcion, precio, medida })),
  )
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const cambiar = (i: number, x: Partial<PlatoCarta>) => setPlatos((l) => l.map((p, k) => (k === i ? { ...p, ...x } : p)))

  const guardar = async () => {
    setGuardando(true)
    setError(null)
    try {
      await onGuardar(
        {
          titulo: titulo.trim() || carta.nombre,
          subtitulo: subtitulo.trim() || null,
          whatsapp: whatsapp.replace(/[^0-9]/g, '') || null,
          tipo,
          diseno: tipo === 'tienda' ? diseno : 'running',
          rubro: rubro.trim() || null,
        },
        platos,
      )
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar.')
      setGuardando(false)
    }
  }

  return (
    <Modal
      abierto
      onCerrar={onCerrar}
      titulo={`Editar ${w.tipoArticulo}`}
      subtitulo={`Los ${w.varios} que saques se borran con su foto, video y 3D. Los nuevos quedan sin foto: pedila después.`}
      pie={
        <>
          <Button variant="secundario" onClick={onCerrar}>
            Cancelar
          </Button>
          <Button onClick={guardar} disabled={guardando}>
            {guardando ? 'Guardando…' : 'Guardar'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {error && <ErrorBox mensaje={error} />}
        <Field label="Para quién">
          <Segmentado
            opciones={[
              { valor: 'bar' as TipoCarta, label: 'Bar o restaurante' },
              { valor: 'tienda' as TipoCarta, label: 'Tienda (e-commerce)' },
            ]}
            valor={tipo}
            onChange={setTipo}
          />
        </Field>
        {tipo === 'tienda' && (
          <Field label="Diseño de la tienda" ayuda="Urbana: perchero interactivo y «Probate el look». Deportiva: portada a pantalla completa y carruseles.">
            <Segmentado
              opciones={[
                { valor: 'running' as DisenoTienda, label: 'Deportiva' },
                { valor: 'urbana' as DisenoTienda, label: 'Urbana (moda)' },
              ]}
              valor={diseno}
              onChange={setDiseno}
            />
          </Field>
        )}
        {carta.es_plantilla && (
          <Field label="Rubro o industria" ayuda="Las plantillas se agrupan por rubro en Plantillas 3D.">
            <Input value={rubro} onChange={(e) => setRubro(e.target.value)} placeholder="Ej.: Hamburguesería" />
          </Field>
        )}
        <Field label={`Nombre en ${w.tipoArticulo}`}>
          <Input value={titulo} onChange={(e) => setTitulo(e.target.value)} />
        </Field>
        <Field label="Bajada">
          <Input value={subtitulo} onChange={(e) => setSubtitulo(e.target.value)} />
        </Field>
        <Field label={tipo === 'tienda' ? 'WhatsApp para las compras' : 'WhatsApp para los pedidos'} ayuda="Con código de país, sin espacios: 5493815551234.">
          <Input value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} inputMode="tel" />
        </Field>
        <div className="flex flex-col gap-3">
          <p className="text-sm font-semibold">{tipo === 'tienda' ? 'Productos' : 'Platos'}</p>
          {platos.map((pl, i) => (
            <div key={pl.id ?? `nuevo-${i}`} className="grid grid-cols-1 gap-2 rounded-xl border border-borde p-3">
              <div className="flex gap-2">
                <Input
                  value={pl.nombre ?? ''}
                  onChange={(e) => cambiar(i, { nombre: e.target.value })}
                  placeholder="Nombre"
                  aria-label={`Nombre del ${w.uno}`}
                />
                <Button variant="fantasma" size="icono" onClick={() => setPlatos((l) => l.filter((_, k) => k !== i))} aria-label={`Sacar ${w.uno}`}>
                  <Trash2 className="size-4" />
                </Button>
              </div>
              <div className={tipo === 'tienda' ? 'grid grid-cols-3 gap-2' : 'grid grid-cols-2 gap-2'}>
                <Input value={pl.categoria ?? ''} onChange={(e) => cambiar(i, { categoria: e.target.value })} placeholder="Categoría" aria-label="Categoría" />
                <Input
                  value={pl.precio ?? ''}
                  onChange={(e) => cambiar(i, { precio: e.target.value ? Number(e.target.value.replace(/[^0-9]/g, '')) : null })}
                  placeholder="Precio"
                  inputMode="numeric"
                  aria-label="Precio"
                />
                {tipo === 'tienda' && (
                  <Input
                    value={pl.medida ?? ''}
                    onChange={(e) => {
                      const v = e.target.value.replace(/[^0-9]/g, '')
                      cambiar(i, { medida: v ? Number(v) : null })
                    }}
                    placeholder="Largo (cm)"
                    inputMode="numeric"
                    aria-label="Largo real en cm"
                    title="El lado más largo del producto real, en cm: para verlo en tu casa a tamaño real"
                  />
                )}
              </div>
              <Textarea
                rows={2}
                value={pl.descripcion ?? ''}
                onChange={(e) => cambiar(i, { descripcion: e.target.value })}
                placeholder="Descripción"
                aria-label="Descripción"
              />
            </div>
          ))}
          <Button
            variant="secundario"
            onClick={() => setPlatos((l) => [...l, { categoria: l[l.length - 1]?.categoria ?? '', nombre: '', descripcion: '', precio: null }])}
          >
            <Plus className="size-4" /> Agregar {w.uno}
          </Button>
        </div>
      </div>
    </Modal>
  )
}

/** Personalizada con su Instagram y su web (0099): qué encontraron los agentes, en una línea */
function Fuentes({ carta }: { carta: Carta }) {
  const f = carta.fuentes
  if (!f) return null
  const muestras = carta.platos.filter((p) => p.origen === 'muestra').length
  const partes = [
    f.instagram && `@${f.instagram.usuario} · ${f.instagram.seguidores.toLocaleString('es-AR')} seguidores`,
    f.web && `${f.web.productos} ${palabras(carta.tipo).varios} de su web`,
    muestras && `${muestras} ${muestras === 1 ? 'muestra' : 'muestras'} en 3D`,
  ].filter(Boolean)
  return (
    <p className="mt-1.5 text-[13px] text-tenue" title={f.avisos.join('\n') || undefined}>
      {partes.join(' · ')}
      {f.avisos.length > 0 && <span className="text-aviso"> · {f.avisos[0]}</span>}
    </p>
  )
}
