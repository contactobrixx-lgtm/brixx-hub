import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { FileText, Link2, Loader2, Plus, RefreshCw, Sparkles, Trash2 } from 'lucide-react'
import { armarTextosPropuesta, escribirIntroduccion, linkPublicoPropuesta, sinTextosPropuesta } from './useCotizador'
import { useVideos } from '../videos/useVideos'
import { ESTADO_ETAPA_LABEL } from '../../types/db'
import type {
  ContenidoPropuesta,
  EtapaCotizacion,
  EstadoEtapa,
  Cotizacion,
  CotizacionInput,
  CotizacionItemInput,
  EstadoCotizacion,
  Moneda,
  Prospecto,
  Servicio,
} from '../../types/db'
import { Modal } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { Field, Input, Select, Textarea } from '../../components/ui/Field'
import { Segmentado } from '../../components/ui/Badge'
import { ErrorBox } from '../../components/ui/ErrorBox'
import { ESTADO_COTIZACION_LABEL, formatMonto, isoLocal, numeroCotizacion, parseNumero, vacioANull } from '../../lib/format'
import { totalesCotizacion } from '../finanzas/calculos'

interface ItemEditable {
  key: string
  servicio_id: string | null
  descripcion: string
  cantidad: string
  impl: string
  mensual: string
  etapa: string
  opcional: boolean
  resumen: string
  incluye: string
  entregable: string
}

/** Textos de varias líneas ↔ listas (una por línea; "Título: detalle" para los puntos) */
const aLineas = (l?: string[]) => (l ?? []).join('\n')
const deLineas = (t: string) =>
  t
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean)
const aPuntos = (l?: { titulo: string; detalle: string }[]) => (l ?? []).map((x) => `${x.titulo}: ${x.detalle}`).join('\n')
const dePuntos = (t: string) =>
  deLineas(t).map((x) => {
    const i = x.indexOf(':')
    return i > 0 ? { titulo: x.slice(0, i).trim(), detalle: x.slice(i + 1).trim() } : { titulo: x, detalle: '' }
  })

interface EtapaEditable {
  key: string
  titulo: string
  detalle: string
  plazo: string
  estado: EstadoEtapa | ''
}

/**
 * Una etapa de la carpeta ("Soluciones que le proponemos") como etapa posible de la propuesta. Las soluciones con el
 * mismo "Etapa N:" van juntas: título = sus servicios ("Tienda online + Meta Ads"), detalle = sus textos sin "Etapa N:",
 * y entran todos sus servicios del catálogo. Las soluciones sin etapa van una por una.
 */
interface EtapaSugerida {
  titulo: string
  detalle: string
  servicio_ids: string[]
  /** Costo de cada servicio en la carpeta (por servicio_id), si lo tiene */
  precios: Record<string, { implementacion: number; mensual: number }>
  /** Número de la etapa en la carpeta (null: solución sin etapa) */
  numero: number | null
}
function etapasSugeridas(p: Prospecto | undefined): EtapaSugerida[] {
  const grupos: {
    clave: string
    numero: number | null
    titulos: string[]
    detalles: string[]
    ids: string[]
    precios: Record<string, { implementacion: number; mensual: number }>
  }[] = []
  for (const s of p?.sintesis?.soluciones ?? []) {
    const m = /^\s*etapa\s*(\d+)\s*(\([^)]*\))?\s*[:.\-–—]\s*/i.exec(s.solucion)
    const detalle = s.solucion.slice(m ? m[0].length : 0).trim()
    const titulo = (s.servicio?.trim() || detalle.split(/[,:.(]/)[0].trim()).slice(0, 80)
    if (!titulo) continue
    const clave = m ? `etapa-${m[1]}` : `suelta-${titulo.toLowerCase()}`
    let g = grupos.find((x) => x.clave === clave)
    if (!g) grupos.push((g = { clave, numero: m ? Number(m[1]) : null, titulos: [], detalles: [], ids: [], precios: {} }))
    if (!g.titulos.some((t) => t.toLowerCase() === titulo.toLowerCase())) g.titulos.push(titulo)
    g.detalles.push(detalle.charAt(0).toUpperCase() + detalle.slice(1))
    if (s.servicio_id) g.ids.push(s.servicio_id)
    // El costo de la solución en la carpeta (estimado por el hub o puesto por un socio) manda sobre el del catálogo
    if (s.servicio_id && s.precio) g.precios[s.servicio_id] = s.precio
  }
  return grupos.map((g) => ({
    titulo: g.titulos.join(' + ').slice(0, 120),
    detalle: g.detalles.join(' '),
    servicio_ids: g.ids,
    precios: g.precios,
    numero: g.numero,
  }))
}

interface Props {
  abierto: boolean
  cotizacion: Cotizacion | null
  prospectoInicial?: string | null
  prospectos: Prospecto[]
  servicios: Servicio[]
  tipoCambio: number | null
  onCerrar: () => void
  onGuardar: (input: CotizacionInput, items: CotizacionItemInput[], id: string | null) => Promise<string>
  onEliminar: (id: string) => Promise<void>
  /** Claude terminó de escribir los textos de la propuesta: el formulario se vuelve a abrir con lo nuevo */
  onTextosListos?: (id: string) => void | Promise<void>
}

export function CotizacionForm(props: Props) {
  if (!props.abierto) return null
  return <FormInterno key={props.cotizacion ? `${props.cotizacion.id}:${props.cotizacion.updated_at}` : 'nueva'} {...props} />
}

let contador = 0
const nuevaKey = () => `it-${++contador}`

function enDias(dias: number) {
  const d = new Date()
  d.setDate(d.getDate() + dias)
  return isoLocal(d)
}

function FormInterno({ cotizacion: c, prospectoInicial, prospectos, servicios, tipoCambio, onCerrar, onGuardar, onEliminar, onTextosListos }: Props) {
  const [prospectoId, setProspectoId] = useState(c?.prospecto_id ?? prospectoInicial ?? '')
  const [titulo, setTitulo] = useState(c?.titulo ?? '')
  const [estado, setEstado] = useState<EstadoCotizacion>(c?.estado ?? 'borrador')
  const [fecha, setFecha] = useState(c?.fecha ?? isoLocal(new Date()))
  const [validaHasta, setValidaHasta] = useState(c?.valida_hasta ?? enDias(15))
  const [moneda, setMoneda] = useState<Moneda>(c?.moneda ?? 'USD')
  const [descuento, setDescuento] = useState(String(c?.descuento_pct ?? 0))
  // Precio acordado: lo que finalmente se cobra de implementación si se cerró distinto a la lista (0042)
  const [acordado, setAcordado] = useState(c?.precio_acordado != null ? String(c.precio_acordado) : '')
  const [monedaAcordado, setMonedaAcordado] = useState<Moneda>(c?.moneda_acordado ?? c?.moneda ?? 'USD')
  const [notas, setNotas] = useState(c?.notas ?? '')
  const [items, setItems] = useState<ItemEditable[]>(() =>
    [...(c?.cotizacion_items ?? [])]
      .sort((a, b) => a.orden - b.orden)
      .map((it) => ({
        key: nuevaKey(),
        servicio_id: it.servicio_id,
        descripcion: it.descripcion,
        cantidad: String(it.cantidad),
        impl: String(it.precio_implementacion),
        mensual: String(it.precio_mensual),
        etapa: it.etapa ? String(it.etapa) : '',
        opcional: !!it.opcional,
        resumen: it.resumen ?? '',
        incluye: aLineas(it.incluye),
        entregable: it.entregable ?? '',
      })),
  )
  const [introduccion, setIntroduccion] = useState(c?.introduccion ?? '')
  const [videoUrl, setVideoUrl] = useState(c?.video_url ?? '')
  const p0: ContenidoPropuesta = c?.propuesta ?? {}
  // Video del hub: "auto" = el último video guardado del cliente; "ninguno"; o el id de un video
  const [sinSeguridad, setSinSeguridad] = useState(!!p0.sin_seguridad)
  const [sinRedes, setSinRedes] = useState(!!p0.sin_redes)
  const [videoSel, setVideoSel] = useState<string>(c?.video_id ?? (p0.sin_video ? 'ninguno' : 'auto'))
  const [escribiendo, setEscribiendo] = useState(false)
  const [confirmarTextos, setConfirmarTextos] = useState(false)
  const [prop, setProp] = useState({
    subtitulo: p0.subtitulo ?? '',
    punto_texto: p0.punto_texto ?? '',
    puntos: aPuntos(p0.puntos),
    seguridad_intro: p0.seguridad?.intro ?? '',
    seguridad_puntos: aPuntos(p0.seguridad?.puntos),
    seguridad_recomendaciones: aLineas(p0.seguridad?.recomendaciones),
    objetivos: aLineas(p0.objetivos),
    comparacion: (p0.comparacion ?? []).map((x) => `${x.antes} | ${x.despues}`).join('\n'),
    plan_titulo: p0.plan_titulo ?? '',
    plan_texto: p0.plan_texto ?? '',
    mantenimiento: aLineas(p0.mantenimiento),
    mantenimiento_nota: p0.mantenimiento_nota ?? '',
    aviso_titulo: p0.aviso?.titulo ?? '',
    aviso_texto: p0.aviso?.texto ?? '',
    pago: p0.pago ?? '',
    financiacion: p0.financiacion ?? '',
    moneda_texto: p0.moneda_texto ?? '',
    validez: p0.validez ?? '',
    cierre: p0.cierre ?? '',
    conclusion: p0.conclusion ?? '',
    telefono: p0.telefono ?? '',
  })
  const campoProp = (k: keyof typeof prop) => ({
    value: prop[k],
    onChange: (e: { target: { value: string } }) => setProp((x) => ({ ...x, [k]: e.target.value })),
  })
  const [etapas, setEtapas] = useState<EtapaEditable[]>(() =>
    (c?.etapas ?? []).map((e) => ({ key: nuevaKey(), titulo: e.titulo, detalle: e.detalle, plazo: e.plazo ?? '', estado: e.estado ?? '' })),
  )
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [confirmar, setConfirmar] = useState(false)
  const [link, setLink] = useState<string | null>(null)
  // Introducción automática: Claude la escribe con la carpeta del cliente y las etapas marcadas.
  // Se rehace sola mientras nadie la toque; si el socio la edita (o ya venía guardada), no se pisa.
  const [introAuto, setIntroAuto] = useState<string | null>(null)
  const [escribiendoIntro, setEscribiendoIntro] = useState(false)
  const [errorIntro, setErrorIntro] = useState<string | null>(null)
  const pedidoIntro = useRef(0)
  const titulosEtapas = etapas.map((e) => e.titulo.trim()).filter(Boolean)
  const claveIntro = `${prospectoId}|${titulosEtapas.join('|')}`
  const introTocada = introduccion.trim() !== '' && introduccion !== introAuto
  const pedirIntro = async (forzar = false) => {
    if (!prospectoId) return
    const n = ++pedidoIntro.current
    setEscribiendoIntro(true)
    setErrorIntro(null)
    try {
      const texto = await escribirIntroduccion(prospectoId, titulosEtapas)
      if (n !== pedidoIntro.current || !texto) return
      setIntroduccion((actual) => (forzar || actual.trim() === '' || actual === introAutoRef.current ? texto : actual))
      setIntroAuto(texto)
    } catch (err) {
      if (n === pedidoIntro.current) setErrorIntro(err instanceof Error ? err.message : 'No se pudo escribir la introducción.')
    } finally {
      if (n === pedidoIntro.current) setEscribiendoIntro(false)
    }
  }
  const introAutoRef = useRef<string | null>(null)
  introAutoRef.current = introAuto
  useEffect(() => {
    if (!prospectoId || introTocada) return
    const t = window.setTimeout(() => void pedirIntro(), 900)
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [claveIntro])

  const { videos } = useVideos({ prospecto_id: prospectoId || null })
  const videosCliente = videos.filter((v) => v.estado === 'listo' && v.enfoque !== 'interno')

  /** Claude escribe los textos de la propuesta (formato Alcione) con la carpeta del cliente; no toca precios */
  const escribirTextos = async () => {
    if (!c) return
    if (!sinTextosPropuesta(c) && !confirmarTextos) return setConfirmarTextos(true)
    setConfirmarTextos(false)
    setEscribiendo(true)
    setError(null)
    try {
      await armarTextosPropuesta(c.id)
      await onTextosListos?.(c.id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron escribir los textos.')
    } finally {
      setEscribiendo(false)
    }
  }

  /** Link de la propuesta para el cliente: se abre sin iniciar sesión. En el celular abre el menú para mandarlo. */
  const compartir = async () => {
    if (!c) return
    setError(null)
    try {
      const url = await linkPublicoPropuesta(c.id, c.token_publico)
      setLink(url)
      const nombre = prospectos.find((p) => p.id === c.prospecto_id)
      const titulo = `Propuesta para ${nombre?.empresa || nombre?.nombre || 'vos'}`
      if (navigator.share) await navigator.share({ title: titulo, text: `${titulo} · brixx`, url }).catch(() => {})
      else await navigator.clipboard?.writeText(url).catch(() => {})
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo armar el link.')
    }
  }

  // Precios del catálogo están en USD; si la cotización es en ARS se convierten con el tipo de cambio.
  const convertir = (usd: number) => (moneda === 'ARS' && tipoCambio ? Math.round(usd * tipoCambio) : usd)

  const agregarServicio = (id: string) => {
    const s = servicios.find((x) => x.id === id)
    if (!s) return
    setItems((l) => [
      ...l,
      {
        key: nuevaKey(),
        servicio_id: s.id,
        descripcion: s.descripcion ? `${s.nombre} — ${s.descripcion}` : s.nombre,
        cantidad: '1',
        impl: String(convertir(Number(s.precio_implementacion))),
        mensual: String(convertir(Number(s.precio_mensual))),
        etapa: etapas.length ? String(etapas.length) : '',
        opcional: false,
        resumen: '',
        incluye: '',
        entregable: '',
      },
    ])
  }

  // Etapas posibles: las soluciones de la carpeta del cliente. Se marcan las que van en esta propuesta.
  const sugeridas = etapasSugeridas(prospectos.find((p) => p.id === prospectoId))
  const mismaEtapa = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
  const quitarEtapa = (key: string) => {
    const n = etapas.findIndex((x) => x.key === key)
    if (n < 0) return
    setEtapas((l) => l.filter((x) => x.key !== key))
    // Los ítems de esta etapa quedan sin etapa; los de las siguientes bajan un número
    setItems((l) =>
      l.map((it) => {
        const k = Number(it.etapa)
        if (!k) return it
        return { ...it, etapa: k === n + 1 ? '' : k > n + 1 ? String(k - 1) : it.etapa }
      }),
    )
  }
  // Solo las primeras etapas de la carpeta llevan precio (1 o 2, según la carpeta); las demás van "A definir" (0), para no
  // abrumar al cliente. Cuando las primeras se completan y quiere seguir, "Poner precio" las completa con el de la carpeta.
  const carpeta = prospectos.find((p) => p.id === prospectoId)
  const etapasConPrecio = carpeta?.sintesis?.etapas_con_precio === 1 ? 1 : 2
  const alternarSugerida = (s: EtapaSugerida) => {
    const ya = etapas.find((e) => mismaEtapa(e.titulo, s.titulo))
    if (ya) return quitarEtapa(ya.key)
    const numero = etapas.length + 1
    const aDefinir = s.numero != null && s.numero > etapasConPrecio
    setEtapas((l) => [...l, { key: nuevaKey(), titulo: s.titulo, detalle: s.detalle, plazo: '', estado: '' }])
    // Sus servicios del catálogo entran como ítems de esa etapa (los que no estaban ya)
    for (const id of s.servicio_ids) {
      const serv = servicios.find((x) => x.id === id)
      if (!serv) continue
      if (!items.some((it) => it.servicio_id === serv.id)) {
        setItems((l) => [
          ...l,
          {
            key: nuevaKey(),
            servicio_id: serv.id,
            descripcion: serv.descripcion ? `${serv.nombre} — ${serv.descripcion}` : serv.nombre,
            cantidad: '1',
            impl: aDefinir ? '0' : String(convertir(Number(s.precios[serv.id]?.implementacion ?? serv.precio_implementacion))),
            mensual: aDefinir ? '0' : String(convertir(Number(s.precios[serv.id]?.mensual ?? serv.precio_mensual))),
            etapa: String(numero),
            opcional: false,
            resumen: '',
            incluye: '',
            entregable: '',
          },
        ])
      } else {
        setItems((l) => l.map((it) => (it.servicio_id === serv.id && !it.etapa ? { ...it, etapa: String(numero) } : it)))
      }
    }
  }

  /** Pone el precio de la carpeta (o, si no tiene, el del catálogo) en los ítems "A definir" de una etapa */
  const ponerPrecio = (n: number) => {
    const precios = Object.assign({}, ...sugeridas.map((x) => x.precios)) as EtapaSugerida['precios']
    setItems((l) =>
      l.map((it) => {
        if (Number(it.etapa) !== n || it.opcional || parseNumero(it.impl || '0') || parseNumero(it.mensual || '0')) return it
        const serv = servicios.find((x) => x.id === it.servicio_id)
        if (!serv) return it
        return {
          ...it,
          impl: String(convertir(Number(precios[serv.id]?.implementacion ?? serv.precio_implementacion))),
          mensual: String(convertir(Number(precios[serv.id]?.mensual ?? serv.precio_mensual))),
        }
      }),
    )
  }
  const sinPrecio = (n: number) => {
    const deLaEtapa = items.filter((it) => Number(it.etapa) === n && !it.opcional)
    return deLaEtapa.length > 0 && deLaEtapa.every((it) => !parseNumero(it.impl || '0') && !parseNumero(it.mensual || '0'))
  }

  const cambiar = (key: string, campo: Exclude<keyof ItemEditable, 'opcional' | 'key'>, valor: string) =>
    setItems((l) => l.map((it) => (it.key === key ? { ...it, [campo]: valor } : it)))

  const itemsNumericos = (): CotizacionItemInput[] | null => {
    const res: CotizacionItemInput[] = []
    for (const [i, it] of items.entries()) {
      const cantidad = parseNumero(it.cantidad)
      const impl = it.impl.trim() ? parseNumero(it.impl) : 0
      const mensual = it.mensual.trim() ? parseNumero(it.mensual) : 0
      if (cantidad == null || impl == null || mensual == null || !it.descripcion.trim()) return null
      res.push({
        servicio_id: it.servicio_id,
        descripcion: it.descripcion.trim(),
        cantidad,
        precio_implementacion: impl,
        precio_mensual: mensual,
        orden: i,
        etapa: it.etapa && Number(it.etapa) <= etapas.length ? Number(it.etapa) : null,
        opcional: it.opcional,
        resumen: vacioANull(it.resumen),
        incluye: deLineas(it.incluye),
        entregable: vacioANull(it.entregable),
      })
    }
    return res
  }

  const numericos = itemsNumericos()
  const desc = parseNumero(descuento) ?? 0
  const acordadoNum = acordado.trim() ? parseNumero(acordado) : null
  const totales = totalesCotizacion({
    descuento_pct: desc,
    moneda,
    precio_acordado: acordadoNum,
    moneda_acordado: acordadoNum != null ? monedaAcordado : null,
    cotizacion_items: (numericos ?? []).map((it) => ({ ...it, id: '', cotizacion_id: '' })),
  })

  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!prospectoId) return setError('Elegí para quién es la cotización.')
    if (items.length === 0) return setError('Agregá al menos un ítem.')
    if (!numericos) return setError('Revisá los ítems: cada uno necesita descripción y números válidos.')
    if (desc < 0 || desc > 100) return setError('El descuento tiene que estar entre 0 y 100.')
    if (acordado.trim() && (acordadoNum == null || acordadoNum < 0)) return setError('Revisá el precio acordado: tiene que ser un número.')
    setGuardando(true)
    try {
      await onGuardar(
        {
          prospecto_id: prospectoId,
          titulo: vacioANull(titulo),
          estado,
          fecha,
          valida_hasta: validaHasta || null,
          moneda,
          descuento_pct: desc,
          precio_acordado: acordadoNum,
          moneda_acordado: acordadoNum != null ? monedaAcordado : null,
          notas: vacioANull(notas),
          introduccion: vacioANull(introduccion),
          video_url: vacioANull(videoUrl),
          video_id: videoSel !== 'auto' && videoSel !== 'ninguno' ? videoSel : null,
          etapas: etapas
            .filter((e) => e.titulo.trim())
            .map((e): EtapaCotizacion => ({
              titulo: e.titulo.trim(),
              detalle: e.detalle.trim(),
              plazo: vacioANull(e.plazo),
              ...(e.estado ? { estado: e.estado } : {}),
            })),
          // Lo que el formulario no edita (la hoja de redes, los reemplazos de "Corregir con IA"…) se conserva
          propuesta: Object.fromEntries(
            Object.entries({
              ...p0,
              subtitulo: prop.subtitulo.trim(),
              punto_texto: prop.punto_texto.trim(),
              puntos: dePuntos(prop.puntos),
              objetivos: deLineas(prop.objetivos),
              comparacion: deLineas(prop.comparacion)
                .map((l) => l.split('|').map((x) => x.trim()))
                .filter(([a, d]) => a && d)
                .map(([antes, despues]) => ({ antes, despues })),
              plan_titulo: prop.plan_titulo.trim(),
              plan_texto: prop.plan_texto.trim(),
              mantenimiento: deLineas(prop.mantenimiento),
              mantenimiento_nota: prop.mantenimiento_nota.trim(),
              aviso: prop.aviso_titulo.trim() ? { titulo: prop.aviso_titulo.trim(), texto: prop.aviso_texto.trim() } : undefined,
              pago: prop.pago.trim(),
              financiacion: prop.financiacion.trim(),
              moneda_texto: prop.moneda_texto.trim(),
              validez: prop.validez.trim(),
              cierre: prop.cierre.trim(),
              conclusion: prop.conclusion.trim(),
              telefono: prop.telefono.trim(),
              sin_video: videoSel === 'ninguno' || undefined,
              sin_seguridad: sinSeguridad || undefined,
              sin_redes: sinRedes || undefined,
              seguridad: dePuntos(prop.seguridad_puntos).length
                ? {
                    intro: prop.seguridad_intro.trim() || undefined,
                    puntos: dePuntos(prop.seguridad_puntos),
                    recomendaciones: deLineas(prop.seguridad_recomendaciones),
                  }
                : undefined,
            }).filter(([, v]) => (Array.isArray(v) ? v.length : !!v)),
          ) as ContenidoPropuesta,
        },
        numericos,
        c?.id ?? null,
      )
      onCerrar()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar.')
      setGuardando(false)
    }
  }

  const eliminar = async () => {
    if (!c) return
    if (!confirmar) return setConfirmar(true)
    setGuardando(true)
    try {
      await onEliminar(c.id)
      onCerrar()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar.')
      setGuardando(false)
    }
  }

  const activos = servicios.filter((s) => s.activo)
  const ordenados = [...prospectos]
    .filter((p) => p.etapa !== 'perdido' || p.id === prospectoId)
    .sort((a, b) => (a.empresa || a.nombre).localeCompare(b.empresa || b.nombre))

  return (
    <Modal
      abierto
      onCerrar={onCerrar}
      titulo={c ? numeroCotizacion(c.numero) : 'Nueva propuesta'}
      pie={
        <>
          {c && (
            <Button variant={confirmar ? 'peligro' : 'fantasma'} size="sm" onClick={eliminar} disabled={guardando}>
              {confirmar ? '¿Seguro? Eliminar' : 'Eliminar'}
            </Button>
          )}
          <div className="ml-auto flex flex-wrap gap-2">
            {c && (
              <Button
                variant="secundario"
                onClick={compartir}
                disabled={guardando}
                title="Link para mandarle la propuesta al cliente (se abre sin iniciar sesión)"
              >
                <Link2 className="size-[18px]" /> Link para el cliente
              </Button>
            )}
            {c && (
              <Link
                to={`/cotizaciones/${c.id}/imprimir`}
                target="_blank"
                className="inline-flex min-h-11 items-center gap-2 rounded-[11px] border border-borde-fuerte px-[18px] font-semibold hover:border-tenue"
              >
                <FileText className="size-[18px]" /> PDF
              </Link>
            )}
            <Button variant="secundario" onClick={onCerrar} disabled={guardando}>
              Cancelar
            </Button>
            <Button type="submit" form="form-cotizacion" disabled={guardando}>
              {guardando ? 'Guardando…' : 'Guardar'}
            </Button>
          </div>
        </>
      }
    >
      <form id="form-cotizacion" onSubmit={guardar} className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Para *" className="sm:col-span-2">
            <Select value={prospectoId} onChange={(e) => setProspectoId(e.target.value)}>
              <option value="">— Elegí un prospecto o cliente —</option>
              {ordenados.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.empresa ? `${p.empresa} · ${p.nombre}` : p.nombre}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Título" className="sm:col-span-2" ayuda="Opcional. Ej: Sistema de gestión y bot de WhatsApp">
            <Input value={titulo} onChange={(e) => setTitulo(e.target.value)} />
          </Field>
          <Field label="Estado">
            <Select value={estado} onChange={(e) => setEstado(e.target.value as EstadoCotizacion)}>
              {(Object.keys(ESTADO_COTIZACION_LABEL) as EstadoCotizacion[]).map((e) => (
                <option key={e} value={e}>
                  {ESTADO_COTIZACION_LABEL[e]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Moneda">
            <Select value={moneda} onChange={(e) => setMoneda(e.target.value as Moneda)}>
              <option value="USD">USD</option>
              <option value="ARS">ARS</option>
            </Select>
          </Field>
          <Field label="Fecha">
            <Input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
          </Field>
          <Field label="Válida hasta">
            <Input type="date" value={validaHasta} onChange={(e) => setValidaHasta(e.target.value)} />
          </Field>
        </div>
        {estado === 'aceptada' && c?.estado !== 'aceptada' && (
          <p className="rounded-[10px] bg-ok-tenue px-3.5 py-3 text-sm text-ok">
            Al guardar, el prospecto pasa a "Demo" y su valor estimado se actualiza con el total.
          </p>
        )}

        {/* Propuesta: primera hoja, video y etapas */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="min-w-0 flex-1 text-[19px] font-bold">Propuesta</h3>
            {c && (
              <Button size="sm" variant={confirmarTextos ? 'peligro' : 'secundario'} onClick={escribirTextos} disabled={escribiendo || guardando}>
                {escribiendo ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
                {escribiendo ? 'Escribiendo… (un minuto)' : confirmarTextos ? 'Reemplaza los textos: tocá de nuevo' : 'Armar los textos con Claude'}
              </Button>
            )}
          </div>
          <p className="-mt-2 text-xs text-tenue">
            {c
              ? 'Claude escribe la introducción, las etapas, el punto de partida, la tarjeta de cada servicio y las condiciones con la carpeta del cliente, como la propuesta de Alcione. No toca precios. Lo que no guardaste se pierde.'
              : 'Guardala y después Claude puede escribir los textos con la carpeta del cliente (también se escriben solos al abrir el PDF).'}
          </p>
          <Field label="Introducción" ayuda="Primera hoja del PDF: para quién es y qué resuelve.">
            <Textarea
              value={introduccion}
              onChange={(e) => setIntroduccion(e.target.value)}
              rows={4}
              placeholder={
                prospectoId ? (escribiendoIntro ? 'Escribiendo con la carpeta del cliente…' : '') : 'Elegí el cliente y se completa sola con su carpeta.'
              }
            />
            {prospectoId && (
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-tenue">
                {escribiendoIntro ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Loader2 className="size-3.5 animate-spin" /> Escribiendo con la carpeta y las etapas…
                  </span>
                ) : errorIntro ? (
                  <span className="text-peligro">{errorIntro}</span>
                ) : introTocada ? (
                  <span>Editada a mano: ya no se reescribe sola.</span>
                ) : introAuto ? (
                  <span>Escrita con la carpeta del cliente. Se actualiza sola al cambiar las etapas mientras no la edites.</span>
                ) : null}
                <button
                  type="button"
                  onClick={() => void pedirIntro(true)}
                  disabled={escribiendoIntro}
                  className="inline-flex cursor-pointer items-center gap-1 font-semibold text-acento-texto hover:underline disabled:cursor-default disabled:opacity-50"
                >
                  <RefreshCw className="size-3.5" /> {introduccion.trim() ? 'Rehacer con la carpeta' : 'Escribir con la carpeta'}
                </button>
              </div>
            )}
          </Field>
          <Field
            label="Video del hub"
            ayuda="Va en la segunda hoja. Solo los videos ya guardados (abrilo y tocá Descargar una vez). En el PDF queda como link a la propuesta."
          >
            <Select value={videoSel} onChange={(e) => setVideoSel(e.target.value)}>
              <option value="auto">Automático: el último video guardado del cliente</option>
              {videosCliente.map((v) => (
                <option key={v.id} value={v.id} disabled={!v.archivo_path}>
                  {v.titulo} · {new Date(v.created_at).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })}
                  {v.archivo_path ? '' : ' (sin guardar: descargalo una vez)'}
                </option>
              ))}
              <option value="ninguno">Sin video</option>
            </Select>
          </Field>
          <Field
            label="O un link de video"
            ayuda='Si lo cargás, va este en lugar del video del hub: una página del hub ("/material/….html"), un link de YouTube o un .mp4.'
          >
            <Input value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} placeholder="/material/setter-alcione-deco.html" />
          </Field>
          <div>
            <div className="mb-2 text-sm font-semibold">Etapas</div>
            {sugeridas.length > 0 && (
              <div className="mb-3 rounded-xl bg-superficie p-3 ring-1 ring-borde">
                <div className="text-sm font-semibold">De "Soluciones que le proponemos"</div>
                <p className="mt-0.5 text-xs text-tenue">
                  Marcá las que van en esta propuesta: cada etapa de la carpeta entra como una etapa, en el orden en que las marcás, con todos sus servicios del
                  catálogo.
                </p>
                <div className="mt-2 flex flex-col gap-1.5">
                  {sugeridas.map((s) => {
                    const n = etapas.findIndex((e) => mismaEtapa(e.titulo, s.titulo))
                    const marcada = n >= 0
                    return (
                      <button
                        key={s.titulo}
                        type="button"
                        onClick={() => alternarSugerida(s)}
                        aria-pressed={marcada}
                        className={`flex min-h-11 w-full min-w-0 cursor-pointer items-start gap-2.5 rounded-[10px] px-3 py-2 text-left ring-1 transition-colors ${
                          marcada ? 'bg-acento-tenue ring-acento' : 'ring-borde hover:bg-elevada'
                        }`}
                      >
                        <span
                          className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-md text-[11px] font-bold ${
                            marcada ? 'bg-acento text-white' : 'ring-1 ring-borde-fuerte'
                          }`}
                        >
                          {marcada ? n + 1 : ''}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold">{s.titulo}</span>
                          <span className="line-clamp-2 block text-xs text-tenue">{s.detalle}</span>
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
            <div className="flex flex-col gap-2">
              {etapas.map((e, n) => (
                <div key={e.key} className="rounded-xl bg-superficie p-3 ring-1 ring-borde">
                  <div className="flex items-center gap-2">
                    <span className="w-16 shrink-0 text-sm font-semibold text-acento-texto">Etapa {n + 1}</span>
                    <Input
                      value={e.titulo}
                      onChange={(ev) => setEtapas((l) => l.map((x) => (x.key === e.key ? { ...x, titulo: ev.target.value } : x)))}
                      placeholder="Título de la etapa"
                      aria-label={`Título de la etapa ${n + 1}`}
                    />
                    <Button
                      variant="fantasma"
                      size="icono"
                      className="size-11 text-peligro"
                      onClick={() => quitarEtapa(e.key)}
                      aria-label={`Quitar la etapa ${n + 1}`}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Segmentado<EstadoEtapa | ''>
                      opciones={[
                        { valor: '', label: 'Por empezar' },
                        { valor: 'en_curso', label: ESTADO_ETAPA_LABEL.en_curso },
                        { valor: 'terminada', label: ESTADO_ETAPA_LABEL.terminada },
                      ]}
                      valor={e.estado}
                      onChange={(v) => setEtapas((l) => l.map((x) => (x.key === e.key ? { ...x, estado: v } : x)))}
                    />
                    {sinPrecio(n + 1) && (
                      <Button
                        variant="secundario"
                        size="sm"
                        onClick={() => ponerPrecio(n + 1)}
                        title="La etapa está A definir: le pone a sus servicios el costo de la carpeta (o el del catálogo)"
                      >
                        <Plus className="size-4" /> Poner precio
                      </Button>
                    )}
                  </div>
                  <Input
                    className="mt-2"
                    value={e.plazo}
                    onChange={(ev) => setEtapas((l) => l.map((x) => (x.key === e.key ? { ...x, plazo: ev.target.value } : x)))}
                    placeholder='Plazo estimado (ej.: "3 a 4 semanas")'
                    aria-label={`Plazo de la etapa ${n + 1}`}
                  />
                  <Textarea
                    className="mt-2"
                    value={e.detalle}
                    onChange={(ev) => setEtapas((l) => l.map((x) => (x.key === e.key ? { ...x, detalle: ev.target.value } : x)))}
                    rows={3}
                    placeholder="Qué incluye esta etapa"
                    aria-label={`Detalle de la etapa ${n + 1}`}
                  />
                </div>
              ))}
            </div>
            <Button
              variant="secundario"
              className="mt-2"
              onClick={() => setEtapas((l) => [...l, { key: nuevaKey(), titulo: '', detalle: '', plazo: '', estado: '' }])}
            >
              <Plus className="size-4" /> Agregar etapa
            </Button>
          </div>
          <details className="rounded-xl bg-superficie p-3 ring-1 ring-borde">
            <summary className="cursor-pointer text-sm font-semibold">Textos de la propuesta (portada, punto de partida, condiciones)</summary>
            <div className="mt-3 grid gap-3">
              <Field label="Segunda línea del título" ayuda='Ej.: "en automatización y gestión."'>
                <Input {...campoProp('subtitulo')} />
              </Field>
              <Field label="Dónde está hoy (texto)">
                <Textarea {...campoProp('punto_texto')} rows={3} />
              </Field>
              <Field label="Dónde está hoy (puntos)" ayuda='Uno por línea, "Título: detalle".'>
                <Textarea {...campoProp('puntos')} rows={4} />
              </Field>
              <Field label="Objetivos" ayuda="Uno por línea.">
                <Textarea {...campoProp('objetivos')} rows={4} />
              </Field>
              <Field label="Antes y después (conclusión)" ayuda='Uno por línea, "antes | después". Vacío: los puntos de hoy y los objetivos.'>
                <Textarea {...campoProp('comparacion')} rows={4} />
              </Field>
              <Field label="El plan (título)">
                <Input {...campoProp('plan_titulo')} />
              </Field>
              <Field label="El plan (texto)">
                <Textarea {...campoProp('plan_texto')} rows={2} />
              </Field>
              <Field label="Qué incluye el mantenimiento" ayuda="Uno por línea.">
                <Textarea {...campoProp('mantenimiento')} rows={3} />
              </Field>
              <Field label="Nota del mantenimiento">
                <Input {...campoProp('mantenimiento_nota')} placeholder="Comienza al terminar la etapa 1. Sin permanencia mínima." />
              </Field>
              <Field label="Aviso (título)" ayuda="Ej.: costos de terceros que paga el cliente.">
                <Input {...campoProp('aviso_titulo')} />
              </Field>
              <Field label="Aviso (texto)">
                <Textarea {...campoProp('aviso_texto')} rows={2} />
              </Field>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Forma de pago">
                  <Textarea {...campoProp('pago')} rows={2} />
                </Field>
                <Field label="Financiación" ayuda='Va en grande debajo de la forma de pago. Vacío: "Pagás cada etapa por separado… consultanos por cuotas".'>
                  <Textarea {...campoProp('financiacion')} rows={2} />
                </Field>
                <Field label="Moneda">
                  <Textarea {...campoProp('moneda_texto')} rows={2} />
                </Field>
                <Field label="Validez">
                  <Textarea {...campoProp('validez')} rows={2} />
                </Field>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Conclusión" ayuda="El párrafo de la última hoja. Vacío: va la introducción.">
                  <Textarea {...campoProp('conclusion')} rows={3} />
                </Field>
                <Field label="Frase de cierre">
                  <Input {...campoProp('cierre')} placeholder="Empecemos por la base." />
                </Field>
                <Field label="WhatsApp del encargado" ayuda="El botón de WhatsApp del cierre lleva a este número.">
                  <Input {...campoProp('telefono')} inputMode="tel" placeholder="+549381…" />
                </Field>
              </div>
            </div>
          </details>
          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl bg-superficie p-3 text-sm ring-1 ring-borde">
            <input type="checkbox" checked={!sinRedes} onChange={(e) => setSinRedes(!e.target.checked)} className="size-4 accent-(--color-acento)" />
            <span>
              <b>Hoja de redes y competencia</b>
              <span className="block text-xs text-tenue">Un adelanto del análisis de su Instagram frente a su rubro. Se arma sola al abrir la propuesta.</span>
            </span>
          </label>
          <details className="rounded-xl bg-superficie p-3 ring-1 ring-borde">
            <summary className="cursor-pointer text-sm font-semibold">Hoja de seguridad (va sola si hay un bot o asistente)</summary>
            <div className="mt-3 grid gap-3">
              <label className="flex cursor-pointer items-center gap-2.5 text-sm">
                <input type="checkbox" checked={sinSeguridad} onChange={(e) => setSinSeguridad(e.target.checked)} className="size-4 accent-(--color-acento)" />
                Sacar la hoja de seguridad de esta propuesta
              </label>
              <Field
                label="Introducción"
                ayuda="Vacío: el texto por defecto (las cuentas siguen siendo del cliente; el asistente solo lee y contesta). En palabras simples, sin Meta ni Business Manager."
              >
                <Textarea {...campoProp('seguridad_intro')} rows={3} />
              </Field>
              <Field
                label="Puntos"
                ayuda='Uno por línea, "Título: detalle". Cortos. Los 3 primeros van como garantías grandes y el resto en un checklist. Vacío: los de siempre (nunca te pedimos contraseñas, no toca plata, lo apagás cuando quieras, si no sabe le pasa a tu equipo, si falla nada se pierde, tus datos cuidados, solo contesta).'
              >
                <Textarea {...campoProp('seguridad_puntos')} rows={5} />
              </Field>
              <Field label="Lo que recomendamos" ayuda="Uno por línea.">
                <Textarea {...campoProp('seguridad_recomendaciones')} rows={3} />
              </Field>
            </div>
          </details>
        </section>

        {/* Ítems */}
        <section>
          <div className="mb-3 flex items-baseline justify-between">
            <h3 className="text-[19px] font-bold">Ítems</h3>
            {moneda === 'ARS' && !tipoCambio && <span className="text-[13px] text-aviso">Sin tipo de cambio: los precios del catálogo se copian en USD.</span>}
          </div>
          <div className="flex flex-col gap-2">
            {items.map((it) => (
              <div key={it.key} className="rounded-xl bg-superficie p-3 ring-1 ring-borde">
                <div className="flex gap-2">
                  <Input
                    value={it.descripcion}
                    onChange={(e) => cambiar(it.key, 'descripcion', e.target.value)}
                    placeholder="Descripción"
                    aria-label="Descripción"
                  />
                  <Button
                    variant="fantasma"
                    size="icono"
                    className="size-11 text-peligro"
                    onClick={() => setItems((l) => l.filter((x) => x.key !== it.key))}
                    aria-label="Quitar ítem"
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
                <div
                  className={
                    etapas.length ? 'mt-2 grid grid-cols-[70px_1fr_1fr] gap-2 sm:grid-cols-[70px_1fr_1fr_110px]' : 'mt-2 grid grid-cols-[70px_1fr_1fr] gap-2'
                  }
                >
                  <label className="text-xs text-tenue">
                    Cant.
                    <Input value={it.cantidad} onChange={(e) => cambiar(it.key, 'cantidad', e.target.value)} inputMode="decimal" />
                  </label>
                  <label className="text-xs text-tenue">
                    Implementación
                    <Input value={it.impl} onChange={(e) => cambiar(it.key, 'impl', e.target.value)} inputMode="decimal" />
                  </label>
                  <label className="text-xs text-tenue">
                    Mensual
                    <Input value={it.mensual} onChange={(e) => cambiar(it.key, 'mensual', e.target.value)} inputMode="decimal" />
                  </label>
                  {etapas.length > 0 && (
                    <label className="col-span-3 text-xs text-tenue sm:col-span-1">
                      Etapa
                      <Select value={it.etapa} onChange={(e) => cambiar(it.key, 'etapa', e.target.value)}>
                        <option value="">—</option>
                        {etapas.map((_, n) => (
                          <option key={n} value={String(n + 1)}>
                            {n + 1}
                          </option>
                        ))}
                      </Select>
                    </label>
                  )}
                  <label className="col-span-3 flex cursor-pointer items-center gap-2 text-xs text-tenue sm:col-span-full">
                    <input
                      type="checkbox"
                      checked={it.opcional}
                      onChange={(e) => setItems((l) => l.map((x) => (x.key === it.key ? { ...x, opcional: e.target.checked } : x)))}
                      className="size-4 accent-(--color-acento)"
                    />
                    Opcional (se muestra con su precio, pero no suma al total)
                  </label>
                  <details className="col-span-full text-xs text-tenue">
                    <summary className="cursor-pointer py-1 font-semibold">Tarjeta en la propuesta</summary>
                    <div className="mt-1 flex flex-col gap-2">
                      <Input
                        value={it.resumen}
                        onChange={(e) => cambiar(it.key, 'resumen', e.target.value)}
                        placeholder="En una línea: qué es (ej.: Un asistente que atiende y vende a toda hora)"
                        aria-label="Resumen"
                      />
                      <Textarea
                        value={it.incluye}
                        onChange={(e) => cambiar(it.key, 'incluye', e.target.value)}
                        rows={3}
                        placeholder="Qué incluye (uno por línea)"
                        aria-label="Qué incluye"
                      />
                      <Input
                        value={it.entregable}
                        onChange={(e) => cambiar(it.key, 'entregable', e.target.value)}
                        placeholder="Entregable (ej.: asistente activo en el WhatsApp del local)"
                        aria-label="Entregable"
                      />
                    </div>
                  </details>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <div className="min-w-0 flex-1">
              <Select
                value=""
                onChange={(e) => {
                  agregarServicio(e.target.value)
                  e.target.value = ''
                }}
                aria-label="Agregar servicio del catálogo"
              >
                <option value="">+ Agregar servicio del catálogo…</option>
                {activos.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nombre}
                    {Number(s.precio_implementacion) || Number(s.precio_mensual)
                      ? ` (USD ${s.precio_implementacion} + ${s.precio_mensual}/mes)`
                      : ' (sin precio)'}
                  </option>
                ))}
              </Select>
            </div>
            <Button
              variant="secundario"
              onClick={() =>
                setItems((l) => [
                  ...l,
                  {
                    key: nuevaKey(),
                    servicio_id: null,
                    descripcion: '',
                    cantidad: '1',
                    impl: '',
                    mensual: '',
                    etapa: etapas.length ? String(etapas.length) : '',
                    opcional: false,
                    resumen: '',
                    incluye: '',
                    entregable: '',
                  },
                ])
              }
            >
              <Plus className="size-4" /> Ítem libre
            </Button>
          </div>
        </section>

        {/* Totales */}
        <section className="rounded-xl bg-elevada p-4">
          <div className="flex items-center justify-between gap-3">
            <span className="text-suave">Subtotal implementación</span>
            <span className="tabular font-semibold">{formatMonto(totales.subtotal, moneda)}</span>
          </div>
          <div className="mt-2 flex items-center justify-between gap-3">
            <label htmlFor="descuento" className="text-suave">
              Descuento sobre implementación (%)
            </label>
            <div className="w-24 shrink-0">
              <Input id="descuento" value={descuento} onChange={(e) => setDescuento(e.target.value)} inputMode="decimal" className="text-right" />
            </div>
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
            <label
              htmlFor="acordado"
              className="text-suave"
              title="Si se cerró a otro precio (por ejemplo, otra moneda o un descuento puntual): reemplaza al total de implementación en la propuesta, el pipeline y las finanzas."
            >
              Precio acordado (opcional)
            </label>
            <div className="flex shrink-0 gap-2">
              <div className="w-24">
                <Select value={monedaAcordado} onChange={(e) => setMonedaAcordado(e.target.value as Moneda)} aria-label="Moneda del precio acordado">
                  <option value="USD">USD</option>
                  <option value="ARS">ARS</option>
                </Select>
              </div>
              <div className="w-32">
                <Input
                  id="acordado"
                  value={acordado}
                  onChange={(e) => setAcordado(e.target.value)}
                  inputMode="decimal"
                  className="text-right"
                  placeholder="—"
                />
              </div>
            </div>
          </div>
          <div className="mt-3 flex items-end justify-between gap-3 border-t border-borde pt-3">
            <span className="font-semibold">Total implementación{totales.acordado != null ? ' (acordado)' : ''}</span>
            <span className="tabular font-display text-2xl font-bold">{formatMonto(totales.implementacion, totales.monedaImplementacion)}</span>
          </div>
          <div className="mt-1 flex items-end justify-between gap-3">
            <span className="font-semibold">Abono mensual</span>
            <span className="tabular font-display text-xl font-bold">{formatMonto(totales.mensual, moneda)}/mes</span>
          </div>
        </section>

        <Field label="Notas y condiciones" ayuda="Internas: no aparecen en la propuesta. Las condiciones para el cliente van en los textos de la propuesta.">
          <Textarea
            value={notas}
            onChange={(e) => setNotas(e.target.value)}
            rows={4}
            placeholder="50% de anticipo y 50% contra entrega. Plazo estimado: 4 semanas."
          />
        </Field>

        {link && (
          <div className="rounded-[10px] bg-ok-tenue px-3.5 py-3 text-sm text-ok">
            <p className="font-semibold">Link para el cliente (se abre sin iniciar sesión, con el video):</p>
            <a href={link} target="_blank" rel="noreferrer" className="mt-1 block break-all underline">
              {link}
            </a>
            <p className="mt-1 text-xs">Si no se abrió el menú para compartir, ya quedó copiado: pegalo en WhatsApp.</p>
          </div>
        )}
        {error && <ErrorBox mensaje={error} />}
      </form>
    </Modal>
  )
}
