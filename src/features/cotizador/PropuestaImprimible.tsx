import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import {
  BarChart3,
  Check,
  Clock,
  KeyRound,
  MessageCircle,
  PackageOpen,
  Play,
  Power,
  Sparkles,
  Smartphone,
  TrendingUp,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import { ESTADO_ETAPA_LABEL, type Cotizacion, type CotizacionItem, type EstadoEtapa } from '../../types/db'
import { LogoMark } from '../../components/layout/Logo'
import { formatFechaLarga } from '../../lib/format'
import { totalesCotizacion } from '../finanzas/calculos'
import type { VideoPropuesta } from './useCotizador'
import './propuesta.css'

type ConCliente = Cotizacion & {
  prospectos?: { nombre: string; empresa: string | null } | null
}

/** Cómo mostrar el video: en pantalla se reproduce; en el PDF queda la imagen con el link (se toca y abre). */
export function videoDe(url: string): {
  tipo: 'iframe' | 'video' | 'enlace'
  src: string
  link: string
  poster: string | null
} {
  const abs = new URL(url, window.location.origin)
  const yt = /youtu\.be\/([\w-]{6,})|youtube\.com\/(?:watch\?v=|shorts\/|embed\/)([\w-]{6,})/.exec(url)
  if (yt) {
    const id = yt[1] ?? yt[2]
    return {
      tipo: 'iframe',
      src: `https://www.youtube.com/embed/${id}`,
      link: abs.href,
      poster: `https://img.youtube.com/vi/${id}/hqdefault.jpg`,
    }
  }
  const propio = abs.origin === window.location.origin
  if (/\.mp4$/i.test(abs.pathname))
    return {
      tipo: 'video',
      src: abs.href,
      link: abs.href,
      poster: propio ? abs.pathname.replace(/\.mp4$/i, '.jpg') : null,
    }
  // Página del hub con un video (/material/x.html): se reproduce directo el x.mp4, así llena el recuadro (dentro de un
  // iframe la página se achicaba en el iPhone). El link del PDF sigue yendo a la página.
  if (propio && /\.html?$/i.test(abs.pathname))
    return {
      tipo: 'video',
      src: abs.pathname.replace(/\.html?$/i, '.mp4'),
      link: abs.href,
      poster: abs.pathname.replace(/\.html?$/i, '.jpg'),
    }
  return { tipo: 'enlace', src: abs.href, link: abs.href, poster: null }
}

const ICONOS: LucideIcon[] = [MessageCircle, PackageOpen, BarChart3, Smartphone, Clock]
const ICONOS_SEGURIDAD: LucideIcon[] = [KeyRound, Wallet, Power]

/** ¿La propuesta incluye un bot o asistente que va a manejar sus cuentas? (ahí va la hoja de seguridad) */
const conAsistente = (items: CotizacionItem[]) => items.some((it) => /\b(bot|asistente|chatbot|setter)\b|whatsapp|instagram/i.test(it.descripcion))

/**
 * La hoja de seguridad que va si la propuesta no trae la suya (se edita en "Textos de la propuesta"). Corta para leer de
 * un vistazo: los 3 primeros puntos son las garantías grandes; el resto, una línea cada uno en el checklist.
 */
export function seguridadPorDefecto(cliente: string) {
  // En palabras simples: el cliente no sabe qué es Meta, una API ni el Business Manager
  return {
    intro: `Tus cuentas de Instagram, Facebook y WhatsApp siguen siendo 100% de ${cliente}. El asistente solo lee y contesta mensajes, nada más.`,
    puntos: [
      { titulo: 'Nunca te pedimos contraseñas', detalle: 'Se conecta con un permiso que vos le das y le sacás cuando quieras.' },
      { titulo: 'No toca plata', detalle: 'No cobra, no cambia precios ni da descuentos.' },
      { titulo: 'Lo apagás cuando quieras', detalle: 'Con un botón, y no se pierde ninguna charla.' },
      { titulo: 'Si no sabe, le pasa a tu equipo', detalle: 'Un reclamo o un pedido especial lo atiende una persona.' },
      { titulo: 'Si falla, nada se pierde', detalle: 'Los mensajes te siguen llegando como hoy y te avisamos.' },
      { titulo: 'Tus datos, cuidados', detalle: 'Las charlas quedan guardadas en privado, solo para vos y brixx.' },
      { titulo: 'Solo contesta', detalle: 'Nunca manda mensajes masivos ni le escribe a quien no te escribió.' },
    ],
    recomendaciones: [
      'Activar la verificación en dos pasos (un código al celular para entrar) en Instagram, Facebook y WhatsApp.',
      'Que dos personas de tu equipo sean administradoras de las cuentas, para no quedarse nunca afuera.',
    ],
  }
}
const dos = (n: number) => String(n).padStart(2, '0')

/** "Bot de WhatsApp con IA — Califica consultas…" → "Bot de WhatsApp con IA" */
/**
 * Reemplazos de "Corregir con IA" sobre cualquier texto que se ve (también los rótulos fijos de la hoja, que no son campos).
 * Se aplican sobre el DOM ya dibujado: primero dentro de cada texto y, si la frase quedó partida en varios pedazos
 * (texto fijo + algo calculado), en el elemento que la contiene entera. Devuelve si cambió algo.
 */
function aplicarReemplazos(raiz: HTMLElement, reemplazos: { de: string; a: string }[]): boolean {
  // Sin distinguir mayúsculas: lo que Claude ve (innerText) viene en mayúscula donde el CSS la pone (etiquetas)
  const lista = reemplazos
    .filter((r) => r?.de?.trim() && r.de !== r.a)
    .map((r) => ({ re: new RegExp(r.de.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), a: r.a ?? '' }))
  if (!lista.length) return false
  const cambiar = (v: string) => lista.reduce((x, r) => x.replace(r.re, () => r.a), v)
  let cambio = false
  const textos: Text[] = []
  const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT)
  while (w.nextNode()) textos.push(w.currentNode as Text)
  for (const t of textos) {
    const v = cambiar(t.nodeValue ?? '')
    if (v !== t.nodeValue) {
      t.nodeValue = v
      cambio = true
    }
  }
  // Frases partidas en varios pedazos (texto fijo + algo calculado): en el elemento que las tiene enteras
  for (const el of raiz.querySelectorAll<HTMLElement>('*')) {
    if (el.children.length || el.childNodes.length < 2) continue
    const nodos = [...el.childNodes].filter((n): n is Text => n.nodeType === Node.TEXT_NODE)
    const v = cambiar(el.textContent ?? '')
    if (v === el.textContent || !nodos.length) continue
    nodos.forEach((n, i) => (n.nodeValue = i ? '' : v))
    cambio = true
  }
  return cambio
}

const nombreServicio = (it: CotizacionItem) => it.descripcion.split(' — ')[0]
/** Sin resumen cargado, la descripción del catálogo ("… — Califica consultas…") */
const resumenDe = (it: CotizacionItem) => it.resumen || it.descripcion.split(' — ').slice(1).join(' — ') || null

function Logo({ claro = false, className = '' }: { claro?: boolean; className?: string }) {
  return (
    <span className={`logo ${className}`}>
      <LogoMark sobreClaro={claro} /> brixx
    </span>
  )
}

/* Tilde de una etapa en implementación o terminada (las por empezar no llevan nada) */
function TildeEtapa({ estado }: { estado?: EstadoEtapa | null }) {
  if (!estado) return null
  return (
    <span className={`tilde-etapa ${estado}`}>
      <span className="circulo">
        <Check className="size-[2.6mm]" strokeWidth={3.5} />
      </span>
      {ESTADO_ETAPA_LABEL[estado]}
    </span>
  )
}

function Pie({ n }: { n: number }) {
  return (
    <div className="pie">
      <Logo claro className="text-[9pt] text-tinta" />
      <span>Propuesta · {n}</span>
    </div>
  )
}

/** Link de WhatsApp a un número (con o sin +, espacios o guiones); los de Argentina sin el 9 lo suman */
function linkWhatsapp(tel?: string | null): string | null {
  let d = (tel ?? '').replace(/\D/g, '')
  if (d.length < 8) return null
  if (d.startsWith('54') && !d.startsWith('549')) d = `549${d.slice(2)}`
  else if (!d.startsWith('54') && d.length === 10) d = `549${d}`
  return `https://wa.me/${d}`
}

/** El ícono de WhatsApp (dibujado acá: lucide no lo trae) */
function IconoWhatsapp({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className={className}>
      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.9 9.9 0 0 0 4.74 1.21h.01c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2Zm0 18.15h-.01a8.23 8.23 0 0 1-4.19-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 0 1-1.26-4.38c0-4.54 3.7-8.23 8.25-8.23a8.2 8.2 0 0 1 5.83 2.42 8.18 8.18 0 0 1 2.41 5.83c0 4.54-3.7 8.22-8.24 8.22Zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.13-.16.24-.64.8-.78.97-.15.16-.29.18-.54.06-.25-.12-1.05-.39-1.99-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.01-.38.11-.5.11-.11.25-.29.37-.43.13-.15.17-.25.25-.41.08-.17.04-.31-.02-.43-.06-.13-.56-1.34-.76-1.84-.2-.48-.41-.42-.56-.43h-.48a.92.92 0 0 0-.66.31c-.23.25-.87.85-.87 2.07 0 1.22.89 2.4 1.01 2.56.12.17 1.75 2.67 4.24 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.15-1.18-.06-.1-.22-.16-.47-.28Z" />
    </svg>
  )
}

/** Alto de la hoja y lugar que se deja libre abajo para el pie (mm) */
const HOJA_MM = 296
const PIE_MM = 22

/**
 * Una sección que va SIEMPRE en una sola hoja. El contenido se diseña compacto; si igual no entra (textos largos,
 * muchos servicios), se achica entero con `zoom` lo justo para que termine arriba del lugar del pie. Se mide sobre la
 * hoja real y se vuelve a medir al cargar las fuentes y si cambia el tamaño.
 */
function UnaHoja({
  hoja,
  cabecera,
  n,
  children,
  fondo,
}: {
  /** Qué hoja es (data-hoja: la usa "Corregir con IA" para saber dónde está parado el socio) */
  hoja: string
  cabecera: ReactNode
  n: number
  children: ReactNode
  /** Va pegado abajo, arriba del pie (el cierre) */ fondo?: ReactNode
}) {
  const hojaRef = useRef<HTMLElement>(null)
  const contenidoRef = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState(1)
  const ajustar = useCallback(() => {
    const hoja = hojaRef.current
    const el = contenidoRef.current
    if (!hoja || !el) return
    el.style.zoom = '1'
    const r = hoja.getBoundingClientRect()
    const c = el.getBoundingClientRect()
    if (!r.height || !c.height) return
    const disponible = r.top + ((HOJA_MM - PIE_MM) / HOJA_MM) * r.height - c.top
    const z = c.height > disponible + 1 ? Math.max(0.6, (disponible / c.height) * 0.98) : 1
    el.style.zoom = String(z)
    setZoom(z)
  }, [])
  useLayoutEffect(ajustar)
  useEffect(() => {
    void document.fonts?.ready.then(ajustar)
    const ro = new ResizeObserver(() => ajustar())
    if (hojaRef.current) ro.observe(hojaRef.current)
    return () => ro.disconnect()
  }, [ajustar])
  return (
    <section ref={hojaRef} data-hoja={hoja} className={`hoja ${fondo ? 'con-fondo flex flex-col' : ''}`}>
      {cabecera}
      <div ref={contenidoRef} className={fondo ? 'flex flex-1 flex-col' : ''} style={{ zoom }}>
        {children}
        {fondo && <div className="mt-auto pt-[5mm]">{fondo}</div>}
      </div>
      <Pie n={n} />
    </section>
  )
}

/**
 * Propuesta comercial en hojas A4 (el diseño de la propuesta de Nova): portada, el video de cómo funcionaría,
 * dónde está el cliente hoy, qué incluye cada servicio y el resumen de la inversión con las etapas y condiciones.
 * Lo que no esté cargado se omite.
 */
export function PropuestaImprimible({
  c,
  videoHub,
}: {
  c: ConCliente
  /** El video guardado del hub (si no hay video_url) */ videoHub?: VideoPropuesta | null
}) {
  // En pantallas angostas (celular) las hojas A4 se achican para entrar enteras; al imprimir van a tamaño real
  const [escala, setEscala] = useState(1)
  useEffect(() => {
    // El ancho de la pantalla (no innerWidth: en el celular crece si algo se sale de la pantalla)
    const medir = () => setEscala(Math.min(1, (Math.min(document.documentElement.clientWidth, window.screen.width) - 16) / 794)) // 210 mm ≈ 794 px
    medir()
    window.addEventListener('resize', medir)
    return () => window.removeEventListener('resize', medir)
  }, [])
  const p = c.propuesta ?? {}
  const etapas = c.etapas ?? []
  const cliente = c.prospectos?.empresa || c.prospectos?.nombre || 'tu negocio'
  const video = c.video_url
    ? videoDe(c.video_url)
    : videoHub
      ? {
          tipo: 'video' as const,
          src: `${videoHub.src}#t=0.1`,
          link: videoHub.link ?? window.location.href,
          poster: null,
        }
      : null
  const t = totalesCotizacion(c)
  const items = [...c.cotizacion_items].sort((a, b) => (a.etapa ?? 99) - (b.etapa ?? 99) || Number(!!a.opcional) - Number(!!b.opcional) || a.orden - b.orden)
  const plataEn = (n: number, moneda: string) => (n ? `${moneda} ${Math.round(n).toLocaleString('es-AR')}` : 'A definir')
  const plata = (n: number) => plataEn(n, c.moneda)
  // Implementación: la de lista o, si se cerró distinto, el precio acordado (puede ir en otra moneda)
  const implementacion = plataEn(t.implementacion, t.monedaImplementacion)
  const factorAcordado = t.acordado != null && t.subtotal > 0 ? t.acordado / t.subtotal : null
  const deItem = (it: CotizacionItem) => Number(it.cantidad) * Number(it.precio_implementacion)
  const mensualDe = (it: CotizacionItem) => Number(it.cantidad) * Number(it.precio_mensual)
  // Ítem que es solo mantenimiento (sin implementación): se muestra como abono, no como "A definir"
  const soloMensual = (it: CotizacionItem) => !deItem(it) && mensualDe(it) > 0
  const pago = p.pago || (etapas.length > 1 ? '50% al aprobar cada etapa y 50% a la entrega.' : '50% al aprobar y 50% a la entrega.')
  const financiacion =
    p.financiacion ||
    (etapas.length > 1
      ? 'No hace falta invertir todo junto: cada etapa se aprueba y se paga por separado, recién cuando la anterior está andando. Si lo necesitan, lo financiamos en cuotas: consultanos.'
      : 'No hace falta pagar todo de entrada. Si lo necesitan, lo financiamos en cuotas: consultanos.')
  const seguridad = p.sin_seguridad ? null : p.seguridad?.puntos?.length ? p.seguridad : conAsistente(c.cotizacion_items) ? seguridadPorDefecto(cliente) : null
  // Hoja de redes y competencia: con al menos un referente leído
  const redes = !p.sin_redes && p.redes?.cuentas?.some((x) => !x.es_cliente) ? p.redes : null
  const conPuntos = !!(p.punto_texto || p.puntos?.length || p.objetivos?.length)
  // Abonos (hosting, soporte y mejoras: solo mensual, sin implementación): no son una etapa; van en el mantenimiento mensual
  const esAbono = (it: CotizacionItem) => soloMensual(it)
  const servicios = items.filter((it) => !esAbono(it))
  const abonos = items.filter(esAbono)
  // Lo que incluye el mantenimiento, sin repetir el precio (que va una sola vez arriba): se sacan las líneas con montos
  const incluyeMantenimiento = (p.mantenimiento ?? [])
    .map((m) => m.replace(/^\s*[—–-]\s*/, '').trim())
    .filter((m) => m && !/(USD|US\$|U\$S|ARS|\$\s?\d|\d\s?\/\s?mes|por mes)/i.test(m))
    .map((m) => m.replace(/:\s*$/, ''))
    .slice(0, 4)
  // Conclusión: "Antes" y "Después". Los pares que escribe Claude; si no hay, los dolores de hoy y los objetivos.
  const comparacion = p.comparacion?.length
    ? { antes: p.comparacion.map((x) => x.antes), despues: p.comparacion.map((x) => x.despues) }
    : { antes: (p.puntos ?? []).map((x) => x.titulo).slice(0, 4), despues: (p.objetivos ?? []).slice(0, 4) }
  // Qué cubre el número de inversión: las etapas que ya tienen precio. Si alguna está "a definir", no entra:
  // el número es la "Inversión hoy" (de las etapas con precio), no la total.
  const inversion = (() => {
    const numeros = etapas.map((_, k) => k + 1)
    if (!numeros.length) return { completa: true, cubre: 'Todos los servicios', aDefinir: '' }
    const conPrecio = numeros.filter((e) => servicios.some((it) => it.etapa === e && !it.opcional && deItem(it) > 0))
    const sinPrecio = numeros.filter((e) => !conPrecio.includes(e))
    const lista = (xs: number[]) => (xs.length === 1 ? `Etapa ${xs[0]}` : `Etapas ${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`)
    if (!sinPrecio.length) return { completa: true, cubre: numeros.length === 1 ? 'Etapa 1' : `Las ${numeros.length} etapas`, aDefinir: '' }
    return { completa: false, cubre: conPrecio.length ? lista(conPrecio) : 'A definir', aDefinir: lista(sinPrecio) }
  })()
  let hoja = 1

  // Los textos cambiados con "Corregir con IA" que no son campos (rótulos fijos): en cada dibujo, y que las hojas se vuelvan a medir
  const raiz = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (raiz.current && aplicarReemplazos(raiz.current, p.reemplazos ?? [])) window.dispatchEvent(new Event('resize'))
  })

  return (
    <div ref={raiz} className="propuesta" style={{ '--escala': escala } as React.CSSProperties}>
      {/* Hoja A4 sin márgenes también en los navegadores que no respetan @page con nombre (Safari del iPhone) */}
      <style>{'@page { size: A4; margin: 0; }'}</style>
      {/* 1 · Portada */}
      <section data-hoja="portada" className="hoja portada flex flex-col">
        <div className="flex items-center justify-between">
          <Logo className="text-[17pt]" />
          <span className="text-[8.5pt] text-tinta-gris">Propuesta comercial · {formatFechaLarga(c.fecha)}</span>
        </div>
        <div className="mt-auto">
          <h1>
            Propuesta para {cliente}
            <br />
            <span>{p.subtitulo || 'en soluciones digitales.'}</span>
          </h1>
          {c.introduccion && <p className="mt-6 max-w-[140mm] text-[11pt] leading-relaxed text-linea">{c.introduccion}</p>}
          <div className="mt-6 flex flex-wrap gap-2.5">
            {etapas.length
              ? etapas.map((e, n) => (
                  <span key={n} className="pastilla">
                    {e.titulo}
                    <TildeEtapa estado={e.estado} />
                  </span>
                ))
              : [...new Set(items.filter((i) => !i.opcional).map(nombreServicio))].map((x) => (
                  <span key={x} className="pastilla">
                    {x}
                  </span>
                ))}
          </div>
        </div>
        <div className="mt-auto flex items-end justify-between border-t border-tinta-suave/40 pt-6">
          <div>
            <div className="text-[8.5pt] text-tinta-gris">Preparada para</div>
            <div className="mt-1 text-[11pt] font-semibold">{c.prospectos?.empresa ? `${c.prospectos.empresa} · ${c.prospectos.nombre}` : cliente}</div>
          </div>
          <div className="text-right">
            <div className="text-[8.5pt] text-tinta-gris">Preparada por</div>
            <Logo className="mt-1 text-[12pt]" />
            {p.telefono && <div className="mt-1 text-[8.5pt] text-tinta-gris">{p.telefono}</div>}
          </div>
        </div>
      </section>

      {/* 2 · Punto de partida: dónde está el cliente hoy y, si hay, el video de cómo funcionaría (en lugar del bloque del plan) */}
      {(conPuntos || video) && (
        <UnaHoja
          hoja="punto"
          n={++hoja}
          cabecera={
            <>
              <div className="ojo">Punto de partida</div>
              <h2 className="titulo">
                Dónde está {cliente} <span>hoy.</span>
              </h2>
            </>
          }
        >
          {p.punto_texto && <p className="bajada">{p.punto_texto}</p>}
          {!!p.puntos?.length && (
            <div className="mt-6 grid grid-cols-2 gap-3.5">
              {p.puntos.map((x, k) => {
                const Icono = ICONOS[k % ICONOS.length]
                return (
                  <div key={k} className="tarjeta">
                    <span className="grid size-[8mm] place-items-center rounded-[2.2mm] bg-campo-fondo text-acento">
                      <Icono className="size-[4mm]" />
                    </span>
                    <div className="mt-3 font-semibold">{x.titulo}</div>
                    <p className="mt-1 text-[8.5pt] text-tinta-suave">{x.detalle}</p>
                  </div>
                )
              })}
            </div>
          )}
          {video ? (
            <div className="mt-6">
              <div className="ojo">Cómo funcionaría</div>
              {/* En pantalla se reproduce acá */}
              <div className="no-print mt-3 overflow-hidden rounded-[4.5mm] bg-noche">
                {video.tipo === 'video' ? (
                  <video src={video.src} poster={video.poster ?? undefined} controls playsInline preload="metadata" className="aspect-video w-full" />
                ) : video.tipo === 'iframe' ? (
                  <iframe src={video.src} title="Video de la propuesta" allow="fullscreen; autoplay" className="aspect-video w-full border-0" />
                ) : (
                  <a
                    href={video.link}
                    target="_blank"
                    rel="noreferrer"
                    className="flex aspect-video items-center justify-center gap-2 text-lg font-semibold text-papel"
                  >
                    <Play className="size-6" /> Ver el video
                  </a>
                )}
              </div>
              {/* En el PDF, la imagen con el link */}
              <a
                href={video.link}
                target="_blank"
                rel="noreferrer"
                className="mt-3 hidden overflow-hidden rounded-[4.5mm] border border-linea bg-papel no-underline print:block"
              >
                <div className="relative aspect-video bg-noche">
                  {video.poster && <img src={video.poster} alt="" className="absolute inset-0 size-full object-cover" />}
                  <span className="absolute inset-0 grid place-items-center">
                    <span className="grid size-[22mm] place-items-center rounded-full bg-papel text-tinta shadow-lg">
                      <Play className="ml-1 size-[10mm] fill-current" />
                    </span>
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4 px-5 py-3.5 text-tinta">
                  <b>Tocá para ver el video</b>
                  <span className="truncate text-[8pt] text-tinta-suave">{video.link.replace(/^https?:\/\//, '')}</span>
                </div>
              </a>
            </div>
          ) : (
            (p.plan_titulo || p.plan_texto) && (
              <div className="oscura mt-6">
                <div className="ojo text-tinta-gris">Un plan por etapas</div>
                {p.plan_titulo && <div className="mt-2 text-[11pt] font-semibold">{p.plan_titulo}</div>}
                {p.plan_texto && <p className="apagado mt-1.5 text-[8.5pt]">{p.plan_texto}</p>}
              </div>
            )
          )}
        </UnaHoja>
      )}

      {/* Redes y competencia: un adelanto del análisis (datos reales de Instagram), antes de las etapas */}
      {redes && (
        <UnaHoja
          hoja="redes"
          n={++hoja}
          cabecera={
            <>
              <div className="ojo">Redes y competencia</div>
              <h2 className="titulo">
                Tus redes hoy <span>frente a tu rubro.</span>
              </h2>
              <p className="bajada">
                Un adelanto del análisis que hicimos para {cliente}: datos reales de Instagram al {formatFechaLarga(redes.fecha.slice(0, 10))}.
              </p>
            </>
          }
        >
          <div className="tarjeta resumen mt-[6mm] overflow-hidden p-0">
            <table>
              <thead>
                <tr className="text-[7pt] font-bold tracking-[0.12em] text-tinta-suave uppercase">
                  <td>Cuenta</td>
                  <td className="text-right">Seguidores</td>
                  <td className="text-right">Por semana</td>
                  <td className="text-right">Interacción</td>
                  <td className="text-right">Mejor formato</td>
                </tr>
              </thead>
              <tbody>
                {redes.cuentas.map((x) => (
                  <tr key={x.usuario} className={`border-t border-linea ${x.es_cliente ? 'bg-campo-fondo font-semibold' : ''}`}>
                    <td>
                      @{x.usuario}
                      {x.es_cliente && <span className="ml-2 rounded-full bg-acento px-2 py-0.5 text-[6.5pt] font-bold text-papel uppercase">Vos</span>}
                    </td>
                    {x.error ? (
                      <td colSpan={4} className="text-right text-[8pt] font-normal text-tinta-suave">
                        Cuenta personal: Instagram no deja leer sus números. Pasarla a cuenta de empresa es el primer paso.
                      </td>
                    ) : (
                      <>
                        <td className="text-right whitespace-nowrap">{x.seguidores != null ? x.seguidores.toLocaleString('es-AR') : '—'}</td>
                        <td className="text-right whitespace-nowrap">
                          {x.por_semana != null ? x.por_semana.toLocaleString('es-AR', { maximumFractionDigits: 1 }) : '—'}
                        </td>
                        <td className="text-right whitespace-nowrap">
                          {x.interaccion_pct != null ? `${x.interaccion_pct.toLocaleString('es-AR', { maximumFractionDigits: 1 })} %` : '—'}
                        </td>
                        <td className="text-right whitespace-nowrap">{x.formato ?? '—'}</td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {!!redes.hallazgos.length && (
            <>
              <div className="ojo mt-[7mm]">Lo que hacen ellos y {cliente} todavía no</div>
              <div className="mt-[3mm] grid grid-cols-3 gap-[4mm]">
                {redes.hallazgos.map((h, k) => (
                  <div key={k} className="tarjeta">
                    <span className="grid size-[8mm] place-items-center rounded-[2.2mm] bg-acento text-papel">
                      <TrendingUp className="size-[4mm]" />
                    </span>
                    <div className="mt-3 text-[9.5pt] leading-snug font-semibold">{h.oportunidad}</div>
                    <p className="mt-1.5 text-[7.5pt] text-tinta-suave">
                      <b>Ellos:</b> {h.ellos}
                    </p>
                    <p className="mt-0.5 text-[7.5pt] text-tinta-suave">
                      <b>Hoy:</b> {h.cliente}
                    </p>
                  </div>
                ))}
              </div>
            </>
          )}

          {!!redes.ideas.length && (
            <div className="oscura mt-[5mm]">
              <div className="flex items-center gap-2">
                <Sparkles className="size-[4mm] text-acento" />
                <div className="ojo text-tinta-gris">Un adelanto: publicaciones listas para hacer</div>
              </div>
              <div className="mt-[3mm] grid grid-cols-3 gap-[4mm]">
                {redes.ideas.map((x, k) => (
                  <div key={k}>
                    <span className="rounded-full border border-acento px-2 py-0.5 text-[6.5pt] font-bold tracking-[0.1em] text-acento uppercase">
                      {x.formato}
                    </span>
                    <div className="mt-2 text-[9pt] leading-snug font-semibold">{x.titulo}</div>
                    <p className="apagado mt-1 text-[7.5pt] italic">“{x.gancho}”</p>
                  </div>
                ))}
              </div>
              <p className="apagado mt-[4mm] text-[7.5pt]">
                El resto de las publicaciones, el calendario y la estrategia completa van en la etapa de contenido.
              </p>
            </div>
          )}
        </UnaHoja>
      )}

      {/* 4 · Qué incluye cada etapa: una sola hoja, una tarjeta por servicio, de a 2 por fila (los abonos, como el hosting, van en el mantenimiento) */}
      <UnaHoja
        hoja="servicios"
        n={++hoja}
        cabecera={
          <>
            <div className="ojo">Servicios</div>
            <h2 className="titulo">
              Qué incluye <span>{etapas.length ? 'cada etapa.' : 'cada servicio.'}</span>
            </h2>
          </>
        }
      >
        <div className="mt-[6mm] flex flex-col gap-[3.5mm]">
          <div className="grid grid-cols-2 gap-[3.5mm]">
            {servicios.map((it, k) => (
              <div key={it.id} className={`tarjeta flex flex-col py-[4mm] ${it.opcional ? 'opcional-tarjeta' : ''}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="ojo">
                      {it.opcional ? 'Opcional' : dos(k + 1)}
                      {it.etapa && <span className="ml-1.5 font-semibold tracking-normal text-tinta-suave normal-case">· Etapa {it.etapa}</span>}
                      {it.etapa && etapas[it.etapa - 1]?.estado && (
                        <span className="ml-1.5">
                          <TildeEtapa estado={etapas[it.etapa - 1].estado} />
                        </span>
                      )}
                    </div>
                    <h3 className="mt-1 text-[12pt] leading-tight font-bold">{nombreServicio(it)}</h3>
                  </div>
                  <div className="precio">
                    <div className="ojo">Inversión</div>
                    <div className="font-display text-[11.5pt] font-bold whitespace-nowrap">{plata(deItem(it))}</div>
                    {Number(it.precio_mensual) > 0 && <div className="text-[7pt] whitespace-nowrap text-tinta-suave">+ {plata(mensualDe(it))}/mes</div>}
                  </div>
                </div>
                {resumenDe(it) && <p className="mt-2 text-[8.5pt] text-tinta-suave">{resumenDe(it)}</p>}
                {!!it.incluye?.length && (
                  <div className="mt-2.5 flex flex-col gap-1.5 text-[8.5pt]">
                    {it.incluye.slice(0, 5).map((x) => (
                      <div key={x} className="check">
                        {x}
                      </div>
                    ))}
                  </div>
                )}
                {it.opcional && <p className="aviso mt-2.5 text-[8pt]">Opcional: no está incluido en el total.</p>}
              </div>
            ))}
          </div>
          <div className="oscura flex items-center justify-between py-[4.5mm]">
            <div>
              <div className="ojo text-tinta-gris">{inversion.completa ? 'Inversión total' : 'Inversión hoy'}</div>
              <div className="mt-1 text-[10pt] font-semibold">
                {inversion.cubre}
                {items.some((i) => i.opcional) ? ' · sin el opcional' : ''}
              </div>
              {inversion.aDefinir && <div className="apagado mt-0.5 text-[8pt]">{inversion.aDefinir}: a definir</div>}
            </div>
            <div className="text-right">
              {t.acordado != null && <div className="apagado mb-1 text-[8pt] line-through">{plata(t.lista)}</div>}
              <div className="font-display text-[19pt] leading-none font-bold">{implementacion}</div>
              {t.mensual > 0 && <div className="apagado mt-1 text-[8pt]">+ {plata(t.mensual)} / mes de mantenimiento</div>}
            </div>
          </div>
        </div>
      </UnaHoja>

      {/* Seguridad: si la propuesta incluye un bot o asistente. Se lee de un vistazo: la promesa, 3 garantías grandes,
          el resto en un checklist de una línea y lo que le pedimos al cliente al pie */}
      {seguridad && (
        <UnaHoja
          hoja="seguridad"
          n={++hoja}
          cabecera={
            <>
              <div className="ojo">Seguridad</div>
              <h2 className="titulo">
                Tus cuentas, <span>siempre tuyas.</span>
              </h2>
              {seguridad.intro && <p className="bajada">{seguridad.intro}</p>}
            </>
          }
        >
          <div className="mt-[7mm] grid grid-cols-3 gap-[4mm]">
            {(seguridad.puntos ?? []).slice(0, 3).map((x, k) => {
              const Icono = ICONOS_SEGURIDAD[k % ICONOS_SEGURIDAD.length]
              return (
                <div key={k} className="tarjeta py-[6mm]">
                  <span className="grid size-[11mm] place-items-center rounded-[3mm] bg-acento text-papel">
                    <Icono className="size-[5.5mm]" />
                  </span>
                  <div className="mt-[4mm] font-display text-[13pt] leading-tight font-bold">{x.titulo}</div>
                  <p className="mt-1.5 text-[8.5pt] text-tinta-suave">{x.detalle}</p>
                </div>
              )
            })}
          </div>
          {(seguridad.puntos ?? []).length > 3 && (
            <div className="tarjeta mt-[4mm] grid grid-cols-2 gap-x-[6mm] gap-y-[3mm]">
              {(seguridad.puntos ?? []).slice(3).map((x) => (
                <div key={x.titulo} className="check text-[8.5pt]">
                  <span>
                    <b>{x.titulo}.</b> <span className="text-tinta-suave">{x.detalle}</span>
                  </span>
                </div>
              ))}
            </div>
          )}
          {!!seguridad.recomendaciones?.length && (
            <div className="oscura mt-[4mm] flex items-center gap-[6mm] py-[4mm]">
              <div className="ojo shrink-0 text-tinta-gris">Lo único que te pedimos</div>
              <div className="flex flex-1 flex-wrap gap-x-[6mm] gap-y-1.5 text-[8.5pt]">
                {seguridad.recomendaciones.map((r) => (
                  <div key={r} className="check">
                    {r}
                  </div>
                ))}
              </div>
            </div>
          )}
        </UnaHoja>
      )}

      {/* 5 · Resumen de la inversión, forma de pago y mantenimiento: una sola hoja */}
      <UnaHoja
        hoja="inversion"
        n={++hoja}
        cabecera={
          <>
            <div className="ojo">Inversión</div>
            <h2 className="titulo">
              Resumen <span>de la propuesta.</span>
            </h2>
          </>
        }
      >
        <div className="mt-[6mm] flex flex-col gap-[4mm]">
          <div className="tarjeta resumen overflow-hidden p-0">
            <table>
              <tbody>
                {/* Implementación: los ítems que son solo mantenimiento van en su fila de abajo */}
                {items
                  .filter((it) => !soloMensual(it))
                  .map((it, k) => (
                    <tr key={it.id} className={`${k ? 'border-t border-linea' : ''} ${it.opcional ? 'text-tinta-suave' : ''}`}>
                      <td>
                        <span className="mr-3 text-[7.5pt] font-bold text-acento">{it.opcional ? 'OP' : dos(k + 1)}</span>
                        {nombreServicio(it)}
                        {it.etapa && <span className="ml-2 text-[7.5pt] text-tinta-suave">· Etapa {it.etapa}</span>}
                        {it.etapa && etapas[it.etapa - 1]?.estado && (
                          <span className="ml-2">
                            <TildeEtapa estado={etapas[it.etapa - 1].estado} />
                          </span>
                        )}
                        {it.opcional && <span className="ml-2 text-[7pt] font-semibold text-aviso-papel-texto">Opcional, no suma</span>}
                      </td>
                      <td className="text-right font-semibold whitespace-nowrap">{plata(deItem(it))}</td>
                    </tr>
                  ))}
                {t.descuento > 0 && (
                  <tr className="border-t border-linea text-tinta-suave">
                    <td>Descuento ({Number(c.descuento_pct)}%)</td>
                    <td className="text-right whitespace-nowrap">− {plata(t.descuento)}</td>
                  </tr>
                )}
                {t.acordado != null && (
                  <tr className="border-t border-linea text-tinta-suave">
                    <td>Precio de lista</td>
                    <td className="text-right whitespace-nowrap line-through">{plata(t.lista)}</td>
                  </tr>
                )}
                <tr className="bg-noche text-papel">
                  <td className="font-semibold">
                    Implementación · {t.acordado != null ? 'precio acordado' : etapas.length ? inversion.cubre.toLowerCase() : 'pago único'}
                  </td>
                  <td className="text-right font-display text-[13pt] font-bold whitespace-nowrap">{implementacion}</td>
                </tr>
                <tr className="border-t border-linea">
                  <td className="font-semibold">Mantenimiento mensual{abonos.length ? ' · por cada webapp en línea' : ''}</td>
                  <td className="text-right font-display text-[11pt] font-bold whitespace-nowrap">
                    {t.mensual > 0 ? `${plata(t.mensual)} / mes` : 'A definir'}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Forma de pago: que se note que no hay que pagar todo junto */}
          <div className="pago py-[4.5mm]">
            <div className="ojo">Forma de pago · Financiación</div>
            <div className="mt-1.5 font-display text-[14pt] leading-tight font-bold">{pago}</div>
            <p className="mt-1.5 text-[8.5pt] text-tinta-suave">{financiacion}</p>
            {etapas.length > 1 && (
              <div
                className="mt-3 grid gap-2"
                style={{
                  gridTemplateColumns: `repeat(${Math.min(etapas.length, 4)}, minmax(0, 1fr))`,
                }}
              >
                {etapas.map((e, n) => {
                  const total = items.filter((i) => i.etapa === n + 1 && !i.opcional).reduce((a, i) => a + deItem(i), 0)
                  return (
                    <div key={n} className="rounded-[2.5mm] bg-papel px-3 py-2">
                      <div className="flex flex-wrap items-center gap-1 text-[6.5pt] font-bold tracking-[0.15em] text-tinta-suave uppercase">
                        <span className="whitespace-nowrap">Etapa {n + 1}</span>
                        <TildeEtapa estado={e.estado} />
                      </div>
                      <div className="mt-0.5 text-[8pt] leading-snug font-semibold">{e.titulo}</div>
                      <div className="mt-0.5 text-[7.5pt] text-tinta-suave">
                        {total > 0
                          ? `2 pagos de ${factorAcordado != null ? plataEn((total * factorAcordado) / 2, t.monedaImplementacion) : plata(total / 2)}`
                          : 'A definir'}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          <div className={`grid gap-[4mm] ${p.aviso ? 'grid-cols-2' : 'grid-cols-1'}`}>
            <div className="oscura py-[4.5mm]">
              <div className="ojo text-tinta-gris">Mantenimiento mensual</div>
              <div className="mt-1.5 font-display text-[16pt] font-bold">
                {t.mensual > 0 ? plata(t.mensual) : 'A definir'} <span className="apagado text-[8.5pt] font-normal">/ mes</span>
              </div>
              {/* El precio va una sola vez (arriba); abajo, solo lo que incluye */}
              {!!(abonos.length || incluyeMantenimiento.length) && (
                <div className="mt-2 flex flex-col gap-0.5 text-[8pt]">
                  {abonos.map((it) => (
                    <div key={it.id} className="font-semibold">
                      {nombreServicio(it)}
                      {Number(it.cantidad) > 1 ? ` × ${Number(it.cantidad)}` : ''}
                    </div>
                  ))}
                  {incluyeMantenimiento.map((m) => (
                    <div key={m} className="text-[7.5pt]">
                      — {m}
                    </div>
                  ))}
                </div>
              )}
              <p className="apagado mt-2 text-[7.5pt]">
                {abonos.length ? 'Por cada webapp en línea, desde que funciona. ' : 'Desde que cada etapa funciona. '}
                Sin permanencia mínima.
              </p>
            </div>
            {p.aviso && (
              <div className="aviso">
                <div className="ojo text-aviso-papel-texto">Para tener en cuenta</div>
                <div className="mt-1.5 text-[9pt] font-semibold text-tinta">{p.aviso.titulo}</div>
                <p className="mt-1 text-[7.5pt]">{p.aviso.texto}</p>
              </div>
            )}
          </div>
        </div>
      </UnaHoja>

      {/* 6 · Conclusión: una sola hoja. Qué logra, las etapas solo por nombre (ya se explican antes), condiciones y el cierre */}
      <UnaHoja
        hoja="conclusion"
        n={++hoja}
        cabecera={
          <>
            <div className="ojo">Cierre de la propuesta</div>
            <h2 className="titulo">
              Conclusión <span>de la propuesta.</span>
            </h2>
          </>
        }
        fondo={
          <div className="cierre">
            <div className="ojo text-tinta-gris">¿Arrancamos?</div>
            <div className="mt-2 font-display text-[20pt] leading-tight font-bold">Empecemos por la base.</div>
            <div className="mt-5 flex items-end justify-between gap-6 border-t border-tinta-suave/40 pt-4">
              {linkWhatsapp(p.telefono) ? (
                <a
                  href={linkWhatsapp(p.telefono)!}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-2.5 text-[10pt] font-semibold text-papel no-underline"
                >
                  <span className="grid size-[8mm] flex-none place-items-center whatsapp-icono text-papel">
                    <IconoWhatsapp className="size-[4.6mm]" />
                  </span>
                  Escribinos y coordinamos el arranque.
                </a>
              ) : (
                <div className="apagado text-[9pt]">Respondé este mensaje y coordinamos el arranque.</div>
              )}
              <div className="text-right">
                <Logo className="text-[16pt]" />
                <div className="apagado mt-1 text-[6.5pt] tracking-[0.2em] uppercase">Soluciones digitales</div>
              </div>
            </div>
          </div>
        }
      >
        {/* Antes y después, lado a lado: el resumen de la propuesta en un vistazo (reemplaza al párrafo y a la lista de objetivos) */}
        {(comparacion.antes.length > 0 || comparacion.despues.length > 0) && (
          <div className="mt-[6mm] grid grid-cols-2 gap-[4mm]">
            <div className="tarjeta">
              <div className="ojo text-tinta-suave">Antes</div>
              <div className="mt-1 font-display text-[13pt] leading-tight font-bold">{cliente} hoy</div>
              <ul className="mt-3 flex flex-col gap-2 text-[9pt] text-tinta-suave">
                {comparacion.antes.map((x) => (
                  <li key={x} className="antes">
                    {x}
                  </li>
                ))}
              </ul>
            </div>
            <div className="oscura">
              <div className="ojo">Después</div>
              <div className="mt-1 font-display text-[13pt] leading-tight font-bold">Con el plan andando</div>
              <ul className="mt-3 flex flex-col gap-2 text-[9pt]">
                {comparacion.despues.map((x) => (
                  <li key={x} className="check">
                    {x}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
        {etapas.length > 0 && (
          <div className="mt-[6mm]">
            <div className="ojo">Cómo crece el plan</div>
            {/* Solo el nombre de cada etapa: el detalle ya está en "Qué incluye cada etapa" */}
            <ol className="mt-2.5 flex flex-col gap-1.5">
              {etapas.map((e, n) => {
                // Resaltada: la primera que no está terminada ("Arrancamos acá" si todavía no empezó ninguna)
                const actual =
                  n ===
                  Math.max(
                    0,
                    etapas.findIndex((x) => x.estado !== 'terminada'),
                  )
                const ningunaEmpezo = etapas.every((x) => !x.estado)
                return (
                  <li
                    key={n}
                    className={`flex items-center gap-3 rounded-[3mm] border px-4 py-2.5 ${actual ? 'border-acento border-2' : 'border-linea bg-papel'}`}
                  >
                    <span className="text-[7pt] font-bold tracking-[0.15em] text-acento uppercase whitespace-nowrap">Etapa {n + 1}</span>
                    <span className="text-[10pt] font-semibold">{e.titulo}</span>
                    <span className="ml-auto">
                      {e.estado ? (
                        <TildeEtapa estado={e.estado} />
                      ) : (
                        actual && ningunaEmpezo && <span className="text-[7.5pt] font-semibold text-acento">Arrancamos acá</span>
                      )}
                    </span>
                  </li>
                )
              })}
            </ol>
          </div>
        )}
        <div className="mt-[6mm] grid grid-cols-2 gap-3">
          {[
            [
              'Moneda',
              p.moneda_texto || (c.moneda === 'USD' ? 'Valores en USD, se pueden abonar en pesos al cambio del día de pago.' : 'Valores en pesos argentinos.'),
            ],
            ['Validez', p.validez ?? (c.valida_hasta ? `Válida hasta el ${formatFechaLarga(c.valida_hasta)}.` : undefined)],
          ]
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <div key={k} className="tarjeta py-[3.5mm]">
                <div className="ojo text-tinta-suave">{k}</div>
                <p className="mt-1 text-[8.5pt]">{v}</p>
              </div>
            ))}
        </div>
      </UnaHoja>
    </div>
  )
}
