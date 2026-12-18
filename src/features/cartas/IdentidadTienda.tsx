import { useRef, useState } from 'react'
import { Eraser, Trash2, Undo2, Upload } from 'lucide-react'
import type { Carta } from '../../types/db'
import { BotonIcono } from '../../components/ui/BotonIcono'
import { IconoInstagram } from '../../components/ui/IconoInstagram'
import { errorLegible } from '../../lib/format'
import { urlCartas } from './useCartas'

/**
 * Identidad de una tienda (0101), en una franja: el logo de la marca (va en la barra de la tienda), la foto del local
 * (fondo del perchero) y las prendas sin fondo (las fotos de su web pasan a fondo blanco con IA, así cuelgan limpias).
 */
export function IdentidadTienda({
  carta,
  hayRecorte,
  onInstagram,
  onSubir,
  onQuitarFondos,
  onDeshacer,
}: {
  carta: Carta
  hayRecorte: boolean
  onInstagram: () => Promise<string | null>
  onSubir: (que: 'logo' | 'fondo', archivo: File | null) => Promise<void>
  onQuitarFondos: () => Promise<number>
  onDeshacer: (platoId: string) => Promise<unknown>
}) {
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [mensaje, setMensaje] = useState<{ texto: string; error?: boolean } | null>(null)
  const archivoLogo = useRef<HTMLInputElement>(null)
  const archivoFondo = useRef<HTMLInputElement>(null)

  const correr = async (clave: string, f: () => Promise<string | null | void>) => {
    setOcupado(clave)
    setMensaje(null)
    try {
      const aviso = await f()
      if (aviso) setMensaje({ texto: aviso })
    } catch (e) {
      setMensaje({ texto: errorLegible(e instanceof Error ? e.message : 'No se pudo.'), error: true })
    } finally {
      setOcupado(null)
    }
  }

  // Prendas con foto propia (de su web o subida): las que se pueden pasar a fondo blanco
  const reales = carta.platos.filter((p) => p.origen !== 'muestra' && p.foto?.estado === 'listo' && p.foto.real)
  const listas = reales.filter((p) => p.recorte === 'listo').length
  const enCola = reales.filter((p) => p.recorte === 'pendiente' || p.recorte === 'procesando').length
  const conError = reales.filter((p) => p.recorte === 'error')
  const faltan = reales.length - listas - enCola

  const pieza = (que: 'logo' | 'fondo', path: string | null | undefined, nombre: string, input: React.RefObject<HTMLInputElement | null>) => (
    <div className="flex min-w-0 items-center gap-2.5">
      <div className={`shrink-0 overflow-hidden border border-borde bg-elevada ${que === 'logo' ? 'size-11 rounded-full' : 'h-11 w-16 rounded-lg'}`}>
        {path ? <img src={urlCartas(path)} alt="" className="size-full object-cover" /> : null}
      </div>
      <div className="min-w-0">
        <p className="text-sm font-semibold">{nombre}</p>
        <div className="-ml-1 flex items-center">
          <BotonIcono nombre={path ? 'Cambiar' : 'Subir'} tono="tenue" deshabilitado={!!ocupado} onClick={() => input.current?.click()}>
            <Upload className="size-4" />
          </BotonIcono>
          {path && (
            <BotonIcono nombre="Sacar" tono="tenue" deshabilitado={!!ocupado} onClick={() => correr(que, () => onSubir(que, null))}>
              <Trash2 className="size-4" />
            </BotonIcono>
          )}
        </div>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) correr(que, () => onSubir(que, f))
          e.target.value = ''
        }}
      />
    </div>
  )

  return (
    <section className="mb-5 rounded-2xl border border-borde bg-superficie p-4 @container">
      <div className="grid grid-cols-1 items-center gap-4 @2xl:grid-cols-[auto_auto_minmax(0,1fr)]">
        {pieza('logo', carta.logo, 'Logo', archivoLogo)}
        {pieza('fondo', carta.fondo, 'Foto del local', archivoFondo)}
        <div className="flex min-w-0 items-center gap-1 @2xl:justify-end">
          <BotonIcono
            nombre={carta.instagram ? `Traer logo y local de @${carta.instagram.replace(/^@/, '')}` : 'Sin Instagram cargado'}
            deshabilitado={!carta.instagram || !!ocupado}
            onClick={() => correr('ig', onInstagram)}
          >
            <IconoInstagram className={`size-4 ${ocupado === 'ig' ? 'animate-pulse' : ''}`} />
          </BotonIcono>
          {reales.length > 0 && (
            <>
              <BotonIcono
                nombre={!hayRecorte ? 'Falta la clave de Gemini u OpenAI' : faltan > 0 ? `Sacar el fondo de ${faltan === 1 ? '1 prenda' : `${faltan} prendas`}` : 'Todas sin fondo'}
                deshabilitado={!hayRecorte || faltan === 0 || enCola > 0 || !!ocupado}
                onClick={() =>
                  correr('fondos', async () => {
                    const n = await onQuitarFondos()
                    return n ? null : 'No quedan fotos para pasar a fondo blanco.'
                  })
                }
              >
                <Eraser className={`size-4 ${enCola ? 'animate-pulse' : ''}`} />
              </BotonIcono>
              <span className="text-[13px] text-tenue tabular">
                {enCola ? `Sacando fondos · ${listas} de ${listas + enCola}` : `${listas} de ${reales.length} sin fondo`}
              </span>
            </>
          )}
        </div>
      </div>
      {conError.length > 0 && (
        <p className="mt-2 text-[13px] text-peligro">
          No se pudo con {conError.map((p) => p.nombre).join(', ')}: {errorLegible(conError[0].recorte_error ?? 'error')}
        </p>
      )}
      {listas > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {reales
            .filter((p) => p.recorte === 'listo' && p.foto_original)
            .map((p) => (
              <span key={p.id} className="inline-flex max-w-full items-center gap-1 rounded-lg border border-borde py-0.5 pr-0.5 pl-2 text-xs text-suave">
                <span className="truncate">{p.nombre}</span>
                <BotonIcono nombre="Volver a la foto original" tono="tenue" deshabilitado={!!ocupado} onClick={() => correr(`d-${p.id}`, async () => void (await onDeshacer(p.id)))}>
                  <Undo2 className="size-3.5" />
                </BotonIcono>
              </span>
            ))}
        </div>
      )}
      {mensaje && <p className={`mt-2 text-[13px] ${mensaje.error ? 'text-peligro' : 'text-tenue'}`}>{mensaje.texto}</p>}
    </section>
  )
}
