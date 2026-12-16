import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Download, Loader2, Printer, Send, Sparkles } from 'lucide-react'
import {
  armarTextosPropuesta,
  linkPublicoPropuesta,
  sinTextosPropuesta,
  useCotizacionCompleta,
  useRedesPropuesta,
  useVideoPropuesta,
} from '../features/cotizador/useCotizador'
import { descargarPropuestaPdf, nombrePdfPropuesta } from '../features/cotizador/pdfPropuesta'
import { whatsapp } from '../features/mapa/useMapa'
import { BotonIcono } from '../components/ui/BotonIcono'
import { PropuestaImprimible } from '../features/cotizador/PropuestaImprimible'
import { CorregirPropuesta } from '../features/cotizador/CorregirPropuesta'
import { Button } from '../components/ui/Button'
import { PantallaCarga } from '../components/ui/Spinner'
import { ConEnlaces } from '../components/ui/ConEnlaces'
import { errorLegible } from '../lib/format'

/**
 * La propuesta lista para imprimir o guardar como PDF: siempre con el formato de la propuesta de Alcione (hojas A4:
 * portada, video, punto de partida, servicios e inversión). Si le faltan los textos, Claude los escribe con la
 * carpeta del cliente la primera vez que se abre (sin tocar precios). El video es el link cargado o el último
 * video guardado del cliente. Los cambios se piden con "Corregir con IA" (botón flotante que sabe en qué hoja estás);
 * ahí mismo está "Rehacer todo con la carpeta".
 */
export function CotizacionImprimiblePage() {
  const { id } = useParams()
  const { cotizacion: c, cargando, error, recargar } = useCotizacionCompleta(id)
  const videoHub = useVideoPropuesta(c)
  const [escribiendo, setEscribiendo] = useState(false)
  const [errorTextos, setErrorTextos] = useState<string | null>(null)
  const pedido = useRef(false)
  // La hoja de redes y competencia se arma sola (después de los textos, para no pisarse)
  const redes = useRedesPropuesta(c, recargar, escribiendo || (!!c && sinTextosPropuesta(c)))

  const [accion, setAccion] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const cliente = c?.prospectos?.empresa || c?.prospectos?.nombre || ''

  // Descargar: un PDF de verdad, sin pasar por el diálogo de imprimir
  const descargar = async () => {
    const raiz = document.querySelector<HTMLElement>('.propuesta')
    if (!raiz || accion) return
    setAviso(null)
    try {
      await descargarPropuestaPdf(raiz, nombrePdfPropuesta(cliente), (hecho, total) =>
        setAccion(`Armando el PDF · hoja ${Math.min(hecho + 1, total)} de ${total}…`),
      )
    } catch (e) {
      setAviso(e instanceof Error ? e.message : 'No se pudo armar el PDF.')
    } finally {
      setAccion(null)
    }
  }

  // Enviar: el link para el cliente por WhatsApp a su número; si no tiene, compartir o copiar el link
  const enviar = async () => {
    if (!c || accion) return
    setAviso(null)
    setAccion('Preparando el link…')
    try {
      const link = await linkPublicoPropuesta(c.id, c.token_publico)
      const nombre = c.prospectos?.nombre?.split(' ')[0]
      const texto = `Hola${nombre ? ` ${nombre}` : ''}, te paso la propuesta de brixx${cliente ? ` para ${cliente}` : ''}: ${link}`
      const wa = c.prospectos?.telefono ? whatsapp(c.prospectos.telefono) : null
      if (wa) window.open(`${wa}?text=${encodeURIComponent(texto)}`, '_blank', 'noopener')
      else if (navigator.share) await navigator.share({ title: `Propuesta para ${cliente}`, text: texto, url: link }).catch(() => undefined)
      else {
        await navigator.clipboard.writeText(link)
        setAviso('Link para el cliente copiado.')
      }
      if (!c.token_publico) await recargar()
    } catch (e) {
      setAviso(e instanceof Error ? e.message : 'No se pudo preparar el link.')
    } finally {
      setAccion(null)
    }
  }

  const escribir = async () => {
    if (!c) return
    pedido.current = true
    setEscribiendo(true)
    setErrorTextos(null)
    try {
      await armarTextosPropuesta(c.id)
      await recargar()
    } catch (e) {
      setErrorTextos(e instanceof Error ? e.message : 'No se pudieron escribir los textos.')
    } finally {
      setEscribiendo(false)
    }
  }

  // La primera vez que se abre una propuesta sin textos, se escriben solos
  useEffect(() => {
    if (c && !pedido.current && sinTextosPropuesta(c) && c.cotizacion_items.length) escribir()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c])

  if (cargando) return <PantallaCarga />
  if (!c) return <p className="p-10 text-center text-tenue">{error ?? 'No se encontró la cotización.'}</p>

  return (
    <div className="min-h-full bg-elevada py-8 print:bg-papel print:py-0">
      <div className="no-print mx-auto mb-4 flex max-w-[210mm] flex-wrap items-center justify-end gap-2 px-4">
        {escribiendo ? (
          <span className="mr-auto flex items-center gap-2 text-sm text-suave">
            <Loader2 className="size-4 animate-spin" /> Claude está escribiendo los textos con la carpeta del cliente (tarda un minuto)…
          </span>
        ) : errorTextos ? (
          <span className="mr-auto text-sm text-peligro">{errorTextos}</span>
        ) : (
          (redes.estado === 'trabajando' && (
            <span className="mr-auto flex items-center gap-2 text-sm text-suave">
              <Loader2 className="size-4 animate-spin" /> Analizando sus redes y la competencia para la propuesta (unos minutos)…
            </span>
          )) ||
          (redes.estado === 'sin_datos' && redes.motivo && (
            <span className="mr-auto text-sm text-tenue">
              <ConEnlaces texto={errorLegible(redes.motivo)} />
            </span>
          ))
        )}
        {sinTextosPropuesta(c) && (
          <Button variant="secundario" onClick={escribir} disabled={escribiendo} title="Claude escribe los textos con la carpeta del cliente (no toca precios)">
            <Sparkles className="size-[18px]" /> Armar los textos
          </Button>
        )}
        {(accion || aviso) && (
          <span className="flex items-center gap-2 text-sm text-suave">
            {accion && <Loader2 className="size-4 animate-spin" />}
            {accion ?? aviso}
          </span>
        )}
        <div className="flex items-center gap-1 rounded-xl bg-superficie p-1 ring-1 ring-borde">
          <BotonIcono nombre="Imprimir" onClick={() => window.print()} deshabilitado={escribiendo || !!accion} className="size-10">
            <Printer className="size-5" />
          </BotonIcono>
          <BotonIcono nombre="Descargar PDF" onClick={descargar} deshabilitado={escribiendo || !!accion} className="size-10">
            <Download className="size-5" />
          </BotonIcono>
          <BotonIcono
            nombre={c.prospectos?.telefono ? 'Enviar por WhatsApp' : 'Enviar el link al cliente'}
            onClick={enviar}
            deshabilitado={escribiendo || !!accion}
            className="size-10"
          >
            <Send className="size-5" />
          </BotonIcono>
        </div>
      </div>
      <PropuestaImprimible c={c} videoHub={videoHub} />
      {!sinTextosPropuesta(c) && <CorregirPropuesta id={c.id} recargar={recargar} rehacerTodo={escribir} ocupado={escribiendo} />}
    </div>
  )
}
