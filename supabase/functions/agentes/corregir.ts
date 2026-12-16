// Correcciones puntuales de la propuesta (botón "Corregir con IA" de /cotizaciones/:id/imprimir): el socio está
// parado en una hoja y pide un cambio ("acortá el segundo punto", "en la etapa 2 sacá Meta Ads"). Claude recibe
// todos los textos de la propuesta como campos ("puntos.1.detalle = …"), sabe en qué hoja está el socio y devuelve
// solo los campos que cambian. Se aplican en código. También puede cambiar el precio de un servicio, pasarlo a otra etapa
// (o a una etapa nueva) y marcarlo opcional, si la propuesta está en borrador o enviada: las etapas que quedan vacías se
// sacan y se renumera; la carpeta del cliente ("Soluciones que le proponemos") sigue el mismo orden de etapas y el precio
// puesto, y el pipeline se actualiza solo (trigger). Sin límites: también suma servicios del catálogo, saca servicios,
// cambia el descuento, la hoja de seguridad, el teléfono, si va el video, y cualquier texto fijo de la hoja que no sea un
// campo (rótulos como "Mantenimiento mensual") con `reemplazos` (de → a), que PropuestaImprimible aplica al dibujar.
// Devuelve también lo de antes, para "Deshacer" (accion restaurar).
import { MODELO, nombreCliente, pensarJSON, type Contexto, type Fila } from './comun.ts'

/** Las hojas de la propuesta (data-hoja en PropuestaImprimible) y qué campos se ven en cada una */
export const HOJAS: Record<string, { titulo: string; campos: string }> = {
  portada: { titulo: 'Portada', campos: 'introduccion, subtitulo y etapas.N (las pastillas de las etapas)' },
  punto: { titulo: 'Dónde está el cliente hoy', campos: 'punto_texto, puntos.N y, si no hay video, plan_titulo y plan_texto' },
  servicios: { titulo: 'Qué incluye cada etapa', campos: 'items.<id>.resumen e items.<id>.incluye (la tarjeta de cada servicio)' },
  seguridad: { titulo: 'Seguridad', campos: 'seguridad.intro, seguridad.puntos.N y seguridad.recomendaciones (sin_seguridad la saca)' },
  redes: { titulo: 'Tus redes frente a tu rubro', campos: 'sin_redes la saca; los textos de la tabla, hallazgos e ideas se cambian con reemplazos' },
  inversion: { titulo: 'Resumen de la inversión', campos: 'pago, financiacion, mantenimiento, aviso.titulo y aviso.texto' },
  conclusion: { titulo: 'Conclusión', campos: 'comparacion.N (Antes / Después), etapas.N.titulo (cómo crece el plan), moneda_texto, validez y cierre' },
}

const ESQUEMA = {
  type: 'object',
  properties: {
    respuesta: { type: 'string' },
    cambios: {
      type: 'array',
      items: {
        type: 'object',
        properties: { campo: { type: 'string' }, valor: { type: 'string' } },
        required: ['campo', 'valor'],
        additionalProperties: false,
      },
    },
  },
  required: ['respuesta', 'cambios'],
  additionalProperties: false,
}

/** Los textos que se pueden corregir (lo mismo que guarda "Deshacer") */
export interface TextosPropuesta {
  introduccion: string | null
  etapas: Fila[]
  propuesta: Fila
  items: ItemTexto[]
  descuento_pct?: number
  /** Los ítems completos antes del cambio (para que "Deshacer" vuelva a poner los que se sacaron y saque los que se sumaron) */
  filas?: Fila[]
  /** Ítems que se sacan (ids) en esta corrección */
  quitar?: string[]
  /** La carpeta antes del cambio (solo si la corrección la tocó): soluciones y cuántas etapas llevan precio */
  carpeta?: { prospecto_id: string; soluciones: Fila[]; etapas_con_precio: number | null } | null
}

interface ItemTexto {
  id: string
  resumen: string | null
  incluye: string[]
  entregable: string | null
  servicio_id?: string | null
  descripcion?: string
  etapa?: number | null
  precio_implementacion?: number
  precio_mensual?: number
  opcional?: boolean
}

const MAX_ETAPAS = 8
const ESTRUCTURA = ['etapa', 'precio_implementacion', 'precio_mensual', 'opcional'] as const
const MAX_REEMPLAZOS = 30
const MAX_ITEMS = 20

/** Servicio del catálogo, para sumar uno a la propuesta */
export interface ServicioCatalogo {
  nombre: string
  descripcion: string | null
  impl: number
  mes: number
}

/** "USD 1.050", "1050", "1,5k" no: solo números con miles con punto o decimales con coma */
function numero(v: string): number | null {
  let x = v.replace(/[^\d.,]/g, '')
  if (!x) return v.trim() === '' || /a definir/i.test(v) ? 0 : null
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(x)) x = x.replace(/\./g, '')
  x = x.replace(',', '.')
  const n = Number(x)
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null
}

const LISTAS = ['mantenimiento', 'objetivos']
const ESCALARES = [
  'subtitulo',
  'punto_texto',
  'plan_titulo',
  'plan_texto',
  'pago',
  'financiacion',
  'moneda_texto',
  'validez',
  'cierre',
  'conclusion',
  'telefono',
]
const BANDERAS = ['sin_video', 'sin_seguridad', 'sin_redes']
const si = (v: string) => /^(s[ií]|true|1)/i.test(v.trim())
const PARES: Record<string, string[]> = { puntos: ['titulo', 'detalle'], comparacion: ['antes', 'despues'] }

const texto = (v: unknown) => (typeof v === 'string' ? v : '')

/** Todos los campos como "campo = valor" (las listas, una línea por punto) */
function campos(t: TextosPropuesta): Map<string, string> {
  const m = new Map<string, string>()
  const p = t.propuesta
  m.set('introduccion', t.introduccion ?? '')
  for (const k of ESCALARES) m.set(k, texto(p[k]))
  for (const k of LISTAS) m.set(k, ((p[k] as string[] | undefined) ?? []).join('\n'))
  for (const [k, subs] of Object.entries(PARES)) {
    const xs = (p[k] as Fila[] | undefined) ?? []
    xs.forEach((x, i) => subs.forEach((s) => m.set(`${k}.${i}.${s}`, texto(x[s]))))
  }
  const aviso = (p.aviso as Fila | undefined) ?? {}
  m.set('aviso.titulo', texto(aviso.titulo))
  m.set('aviso.texto', texto(aviso.texto))
  for (const k of BANDERAS) m.set(k, p[k] === true ? 'sí' : 'no')
  const seg = (p.seguridad as Fila | undefined) ?? {}
  m.set('seguridad.intro', texto(seg.intro))
  ;((seg.puntos as Fila[] | undefined) ?? []).forEach((x, i) => ['titulo', 'detalle'].forEach((k) => m.set(`seguridad.puntos.${i}.${k}`, texto(x[k]))))
  m.set('seguridad.recomendaciones', ((seg.recomendaciones as string[] | undefined) ?? []).join('\n'))
  ;((p.reemplazos as Fila[] | undefined) ?? []).forEach((x, i) => ['de', 'a'].forEach((k) => m.set(`reemplazos.${i}.${k}`, texto(x[k]))))
  m.set('descuento_pct', String(t.descuento_pct ?? 0))
  t.etapas.forEach((e, i) => ['titulo', 'detalle', 'plazo'].forEach((s) => m.set(`etapas.${i}.${s}`, texto(e[s]))))
  for (const it of t.items) {
    m.set(`items.${it.id}.resumen`, it.resumen ?? '')
    m.set(`items.${it.id}.incluye`, it.incluye.join('\n'))
    m.set(`items.${it.id}.entregable`, it.entregable ?? '')
    m.set(`items.${it.id}.etapa`, it.etapa == null ? '' : String(it.etapa))
    m.set(`items.${it.id}.precio_implementacion`, String(it.precio_implementacion ?? 0))
    m.set(`items.${it.id}.precio_mensual`, String(it.precio_mensual ?? 0))
    m.set(`items.${it.id}.opcional`, it.opcional ? 'sí' : 'no')
  }
  return m
}

/** Aplica un cambio sobre una copia de los textos. false si el campo no existe. */
function aplicar(t: TextosPropuesta, campo: string, valor: string, estructura: boolean, catalogo: Map<string, ServicioCatalogo>): boolean {
  const v = valor.trim()
  const lineas = () =>
    v
      .split('\n')
      .map((x) => x.replace(/^[-•·]\s*/, '').trim())
      .filter(Boolean)
  const p = t.propuesta
  if (campo === 'introduccion') return ((t.introduccion = v || null), true)
  if (ESCALARES.includes(campo)) return ((p[campo] = v), true)
  if (LISTAS.includes(campo)) return ((p[campo] = lineas().slice(0, 5)), true)
  if (BANDERAS.includes(campo)) return ((p[campo] = si(v)), true)
  if (campo === 'descuento_pct') {
    const n = numero(v)
    if (!estructura || n == null || n > 100) return false
    return ((t.descuento_pct = n), true)
  }
  const partes = campo.split('.')
  // Hoja de seguridad (si está vacía, la hoja muestra el texto por defecto: se escribe entera)
  if (partes[0] === 'seguridad') {
    const seg: Fila = { ...((p.seguridad as Fila | undefined) ?? {}) }
    if (campo === 'seguridad.intro') seg.intro = v
    else if (campo === 'seguridad.recomendaciones') seg.recomendaciones = lineas().slice(0, 6)
    else if (partes.length === 4 && partes[1] === 'puntos' && ['titulo', 'detalle'].includes(partes[3])) {
      const xs = ((seg.puntos as Fila[] | undefined) ?? []).map((x) => ({ ...x }))
      const i = Number(partes[2])
      if (!Number.isInteger(i) || i < 0 || i > xs.length || i >= 10) return false
      if (i === xs.length) xs.push({ titulo: '', detalle: '' })
      xs[i][partes[3]] = v
      seg.puntos = xs
    } else return false
    p.seguridad = seg
    return true
  }
  // Cualquier texto fijo de la hoja: "de" → "a" (lo aplica la propuesta al dibujar)
  if (partes[0] === 'reemplazos' && partes.length === 3 && (partes[2] === 'de' || partes[2] === 'a')) {
    const xs = ((p.reemplazos as Fila[] | undefined) ?? []).map((x) => ({ ...x }))
    const i = Number(partes[1])
    if (!Number.isInteger(i) || i < 0 || i > xs.length || i >= MAX_REEMPLAZOS) return false
    if (i === xs.length) xs.push({ de: '', a: '' })
    xs[i][partes[2]] = valor.replace(/^\s+|\s+$/g, (m) => (partes[2] === 'a' ? m : ''))
    p.reemplazos = xs
    return true
  }
  // Sumar un servicio del catálogo: agregar.N.servicio_id (y su etapa, precios u opcional)
  if (partes[0] === 'agregar' && partes.length === 3) {
    if (!estructura) return false
    const id = `nuevo-${partes[1]}`
    let it = t.items.find((x) => x.id === id)
    if (!it) {
      if (partes[2] !== 'servicio_id' || t.items.length >= MAX_ITEMS) return false
      const sv = catalogo.get(v)
      if (!sv) return false
      it = {
        id,
        resumen: null,
        incluye: [],
        entregable: null,
        servicio_id: v,
        descripcion: sv.descripcion ? `${sv.nombre} — ${sv.descripcion}` : sv.nombre,
        etapa: null,
        precio_implementacion: sv.impl,
        precio_mensual: sv.mes,
        opcional: false,
      }
      t.items.push(it)
      return true
    }
    return aplicar(t, `items.${id}.${partes[2]}`, valor, estructura, catalogo)
  }
  if (partes[0] === 'aviso' && (partes[1] === 'titulo' || partes[1] === 'texto') && partes.length === 2) {
    p.aviso = { titulo: '', texto: '', ...((p.aviso as Fila | undefined) ?? {}), [partes[1]]: v }
    return true
  }
  if (partes.length === 3 && (PARES[partes[0]] || partes[0] === 'etapas')) {
    const [k, n, s] = partes
    const i = Number(n)
    const xs = k === 'etapas' ? t.etapas : ((p[k] as Fila[] | undefined) ?? [])
    const subs = k === 'etapas' ? ['titulo', 'detalle', 'plazo'] : PARES[k]
    if (!Number.isInteger(i) || i < 0 || !subs.includes(s)) return false
    // Se puede corregir uno existente o sumar uno al final (hasta 4 puntos o pares; etapas hasta 8, solo con estructura)
    const tope = k === 'etapas' ? (estructura ? MAX_ETAPAS : xs.length) : 4
    if (i > xs.length || (i === xs.length && xs.length >= tope)) return false
    if (i === xs.length) xs.push(Object.fromEntries(subs.map((x) => [x, ''])))
    xs[i] = { ...xs[i], [s]: v }
    if (k !== 'etapas') p[k] = xs
    return true
  }
  if (partes.length === 3 && partes[0] === 'items') {
    const it = t.items.find((x) => x.id === partes[1])
    if (!it) return false
    if (partes[2] === 'quitar') {
      if (!estructura || !si(v)) return false
      t.items = t.items.filter((x) => x !== it)
      if (!it.id.startsWith('nuevo-')) t.quitar = [...(t.quitar ?? []), it.id]
      return true
    }
    if (partes[2] === 'resumen') return ((it.resumen = v || null), true)
    if (partes[2] === 'entregable') return ((it.entregable = v || null), true)
    if (partes[2] === 'incluye') return ((it.incluye = lineas().slice(0, 5)), true)
    if (!estructura || !(ESTRUCTURA as readonly string[]).includes(partes[2])) return false
    if (partes[2] === 'opcional') return ((it.opcional = /^(s[ií]|true|1)/i.test(v)), true)
    if (partes[2] === 'etapa') {
      if (!v || /sin etapa|abono|null/i.test(v)) return ((it.etapa = null), true)
      const n = Number(v.replace(/[^\d]/g, ''))
      if (!Number.isInteger(n) || n < 1 || n > MAX_ETAPAS) return false
      return ((it.etapa = n), true)
    }
    const n = numero(v)
    if (n == null) return false
    if (partes[2] === 'precio_implementacion') it.precio_implementacion = n
    else it.precio_mensual = n
    return true
  }
  return false
}

async function leerTextos(ctx: Contexto, id: string) {
  const { data: c, error } = await ctx.db.from('cotizaciones').select('*, cotizacion_items(*), prospectos(*)').eq('id', id).maybeSingle()
  if (error) throw new Error(error.message)
  if (!c) throw new Error('No encontré esa propuesta.')
  const items = ((c.cotizacion_items ?? []) as Fila[]).sort((a, b) => Number(a.orden) - Number(b.orden))
  const textos: TextosPropuesta = {
    introduccion: (c.introduccion as string | null) ?? null,
    etapas: ((c.etapas as Fila[] | null) ?? []).map((e) => ({ ...e })),
    descuento_pct: Number(c.descuento_pct ?? 0),
    filas: items.map((it) => ({ ...it })),
    propuesta: structuredClone((c.propuesta as Fila | null) ?? {}),
    items: items.map((it) => ({
      id: String(it.id),
      resumen: (it.resumen as string | null) ?? null,
      incluye: ((it.incluye as string[] | null) ?? []).slice(),
      entregable: (it.entregable as string | null) ?? null,
      servicio_id: (it.servicio_id as string | null) ?? null,
      descripcion: String(it.descripcion ?? ''),
      etapa: it.etapa == null ? null : Number(it.etapa),
      precio_implementacion: Number(it.precio_implementacion ?? 0),
      precio_mensual: Number(it.precio_mensual ?? 0),
      opcional: it.opcional === true,
    })),
  }
  return { c, items, textos }
}

const PREFIJO_ETAPA = /^\s*etapa\s*\d+\s*(\([^)]*\))?\s*[:.\-–—]\s*/i
const nombreServicio = (d: string | undefined) => (d ?? '').split(' — ')[0].trim() || 'Nueva etapa'
const numeroEtapa = (sol: string) => Number(sol.match(/^\s*etapa\s*(\d+)/i)?.[1] ?? 0) || 99

/**
 * Después de mover servicios de etapa: crea las etapas que faltan (con el nombre del servicio), saca las que quedaron
 * vacías, renumera y ordena los ítems por etapa. Devuelve a qué etapa quedó cada servicio del catálogo.
 */
function acomodarEtapas(t: TextosPropuesta): Map<string, number> {
  for (const it of t.items) {
    while (it.etapa != null && it.etapa > t.etapas.length && t.etapas.length < MAX_ETAPAS) {
      t.etapas.push({ titulo: nombreServicio(it.descripcion), detalle: '', plazo: null })
    }
    if (it.etapa != null && it.etapa > t.etapas.length) it.etapa = t.etapas.length
  }
  const usadas = new Set(t.items.map((it) => it.etapa).filter((n): n is number => n != null))
  const nuevo = new Map<number, number>()
  const etapas: Fila[] = []
  t.etapas.forEach((e, i) => {
    if (!usadas.has(i + 1)) return
    etapas.push(e)
    nuevo.set(i + 1, etapas.length)
  })
  t.etapas = etapas
  for (const it of t.items) if (it.etapa != null) it.etapa = nuevo.get(it.etapa) ?? null
  // Orden: por etapa (los abonos sin etapa al final), respetando el orden que tenían dentro de cada una
  const pos = new Map(t.items.map((it, i) => [it.id, i]))
  t.items.sort((a, b) => (a.etapa ?? 99) - (b.etapa ?? 99) || pos.get(a.id)! - pos.get(b.id)!)
  const mapa = new Map<string, number>()
  for (const it of t.items) if (it.servicio_id && it.etapa != null) mapa.set(it.servicio_id, it.etapa)
  return mapa
}

/** Limpia y guarda los textos (la propuesta y la tarjeta de cada ítem) y, con `estructura`, etapa, precios y orden. */
async function guardar(ctx: Contexto, id: string, t: TextosPropuesta, idsValidos: Set<string>, estructura: boolean) {
  const p = t.propuesta
  for (const k of Object.keys(PARES)) {
    if (Array.isArray(p[k])) p[k] = (p[k] as Fila[]).filter((x) => PARES[k].some((s) => texto(x[s]).trim()))
  }
  const aviso = p.aviso as Fila | undefined
  if (aviso && !texto(aviso.titulo).trim() && !texto(aviso.texto).trim()) delete p.aviso
  if (Array.isArray(p.reemplazos)) {
    p.reemplazos = (p.reemplazos as Fila[]).filter((x) => texto(x.de).trim() && texto(x.de) !== texto(x.a))
    if (!(p.reemplazos as Fila[]).length) delete p.reemplazos
  }
  const cot: Fila = { introduccion: t.introduccion, etapas: t.etapas, propuesta: p }
  if (estructura && t.descuento_pct != null) cot.descuento_pct = t.descuento_pct
  const up = await ctx.db.from('cotizaciones').update(cot).eq('id', id)
  if (up.error) throw new Error(up.error.message)
  // Servicios que se sacan y que se suman
  if (estructura && t.quitar?.length) {
    const { error } = await ctx.db.from('cotizacion_items').delete().eq('cotizacion_id', id).in('id', t.quitar)
    if (error) throw new Error(error.message)
  }
  const orden = new Map(t.items.map((it, i) => [it.id, i]))
  const nuevos = estructura ? t.items.filter((it) => it.id.startsWith('nuevo-')) : []
  if (nuevos.length) {
    const { error } = await ctx.db.from('cotizacion_items').insert(
      nuevos.map((it) => ({
        cotizacion_id: id,
        servicio_id: it.servicio_id ?? null,
        descripcion: it.descripcion ?? '',
        cantidad: 1,
        precio_implementacion: it.precio_implementacion ?? 0,
        precio_mensual: it.precio_mensual ?? 0,
        orden: orden.get(it.id) ?? 0,
        etapa: it.etapa ?? null,
        opcional: it.opcional === true,
        resumen: it.resumen,
        incluye: it.incluye,
        entregable: it.entregable,
      })),
    )
    if (error) throw new Error(error.message)
  }
  await Promise.all(
    t.items
      .filter((it) => idsValidos.has(it.id))
      .map(async (it) => {
        const cambio: Fila = { resumen: it.resumen, incluye: it.incluye, entregable: it.entregable }
        if (estructura) {
          Object.assign(cambio, { etapa: it.etapa ?? null, opcional: it.opcional === true, orden: orden.get(it.id) ?? 0 })
          if (it.precio_implementacion != null) cambio.precio_implementacion = it.precio_implementacion
          if (it.precio_mensual != null) cambio.precio_mensual = it.precio_mensual
        }
        const { error } = await ctx.db.from('cotizacion_items').update(cambio).eq('id', it.id).eq('cotizacion_id', id)
        if (error) throw new Error(error.message)
      }),
  )
}

/**
 * La carpeta sigue a la propuesta: cada solución pasa a la etapa nueva de su servicio (las demás conservan su número),
 * toma el precio puesto (en USD, como costo editado por un socio) y "etapas con precio" llega hasta la última con precio.
 * Devuelve cómo estaba la carpeta, para "Deshacer", o null si no cambió nada.
 */
async function seguirEnLaCarpeta(
  ctx: Contexto,
  prospectoId: string | null,
  mapa: Map<string, number>,
  precios: ItemTexto[],
  moneda: string,
): Promise<TextosPropuesta['carpeta']> {
  if (!prospectoId) return null
  const { data } = await ctx.db.from('prospectos').select('sintesis').eq('id', prospectoId).maybeSingle()
  const sintesis = (data?.sintesis as Fila | null) ?? null
  const soluciones = (sintesis?.soluciones as Fila[] | undefined) ?? []
  if (!sintesis || !soluciones.length) return null
  const antes = { prospecto_id: prospectoId, soluciones: structuredClone(soluciones), etapas_con_precio: (sintesis.etapas_con_precio as number | null) ?? null }
  const hoy = new Date().toISOString()
  let cambio = false
  const nuevas = soluciones.map((s) => {
    const sid = s.servicio_id as string | null
    let x = s
    const n = sid ? mapa.get(sid) : undefined
    const sol = String(s.solucion ?? '')
    if (n != null && numeroEtapa(sol) !== n) {
      x = { ...x, solucion: `Etapa ${n}: ${sol.replace(PREFIJO_ETAPA, '')}` }
      cambio = true
    }
    const it = sid && moneda === 'USD' ? precios.find((p) => p.servicio_id === sid && !p.opcional) : undefined
    if (it && ((it.precio_implementacion ?? 0) > 0 || (it.precio_mensual ?? 0) > 0)) {
      const previo = s.precio as Fila | null | undefined
      if (Number(previo?.implementacion) !== it.precio_implementacion || Number(previo?.mensual) !== it.precio_mensual) {
        x = {
          ...x,
          precio: {
            implementacion: it.precio_implementacion,
            mensual: it.precio_mensual,
            moneda: 'USD',
            razon: 'Puesto desde la propuesta.',
            manual: true,
            fecha: hoy,
          },
        }
        cambio = true
      }
    }
    return x
  })
  const pos = new Map(nuevas.map((s, i) => [s, i]))
  nuevas.sort((a, b) => numeroEtapa(String(a.solucion ?? '')) - numeroEtapa(String(b.solucion ?? '')) || pos.get(a)! - pos.get(b)!)
  // Si ya hay precio en la etapa 2, la carpeta pasa a mostrar precio en las 2 primeras
  const conPrecio = precios.some((p) => p.etapa === 2 && !p.opcional && ((p.precio_implementacion ?? 0) > 0 || (p.precio_mensual ?? 0) > 0))
    ? 2
    : antes.etapas_con_precio
  if (conPrecio !== antes.etapas_con_precio) cambio = true
  if (!cambio) return null
  const { error } = await ctx.db
    .from('prospectos')
    .update({ sintesis: { ...sintesis, soluciones: nuevas, ...(conPrecio ? { etapas_con_precio: conPrecio } : {}) } })
    .eq('id', prospectoId)
  if (error) throw new Error(error.message)
  return antes
}

const SISTEMA = `Corregís una propuesta comercial de brixx que ya está armada. El socio la está mirando en pantalla, \
parado en una hoja, y te pide un cambio. Hacé SOLO lo que pide: no reescribas lo demás.

Te paso todos los textos como <campos> ("campo = valor"; en las listas, un punto por línea). Devolvé en "cambios" únicamente los \
campos que cambian, con su nombre exacto y el valor nuevo completo (en las listas, todos los puntos, uno por línea). Para sacar un \
punto o un par, dejá sus campos en "". Podés sumar un punto o un par al final (el índice siguiente) si hay menos de 4. \
Si el pedido no dice dónde, entendé que se refiere a la hoja donde está parado (<hoja>); si habla de otra hoja, cambiá esa.

Precios, etapas y servicios:
- items.<id>.etapa = número de etapa (1, 2, 3…) o "" para un abono sin etapa. Para pasar un servicio a otra etapa, cambiá solo \
ese número. Para que un servicio sea una etapa aparte, dale un número nuevo y escribí etapas.N.titulo (y detalle) de esa etapa \
(N empieza en 0: la etapa 3 es etapas.2). Para correr las demás, cambiales el número a todas las que corresponda: las etapas que \
quedan sin servicios se sacan solas y se renumera. Revisá que etapas.N.titulo y detalle sigan describiendo lo que tiene cada \
etapa después del cambio (si una etapa tenía "Catálogo + Meta Ads" y el catálogo se fue, el título pasa a "Meta Ads").
- items.<id>.precio_implementacion y items.<id>.precio_mensual = el número, sin símbolo (0 = "A definir"). Cuando piden \
"los precios del hub", usá los de <servicios> ("hub": el costo de la carpeta o, si no tiene, el del catálogo). No inventes \
montos: solo los que dice el socio o los del hub.
- items.<id>.opcional = "sí" o "no".
- Los montos que ve el cliente se CALCULAN de los ítems (<totales>): "Inversión hoy" = la suma de las implementaciones y "+ X / mes de mantenimiento" = la suma de precio_mensual de todos los ítems no opcionales (servicios y abonos). Si piden cambiar uno de esos montos ("USD 100 / mes" por "USD 50 / mes"), no lo busques en los textos: cambiá los precio_mensual (o precio_implementacion) de los ítems para que la suma dé lo pedido. El abono de hosting, soporte y mejoras ya es el mantenimiento de las webapps (catálogo, tienda, landing, sistema): una webapp no lleva además su propio abono, así que primero sacale el mensual a la webapp (0) antes que tocar el hosting.
- Sacar un servicio: items.<id>.quitar = "sí". Sumar un servicio del <catalogo>: agregar.0.servicio_id = <id del catálogo> \
(y, si hace falta, agregar.0.etapa, agregar.0.precio_implementacion, agregar.0.precio_mensual, agregar.0.opcional; sin precio \
toma el del hub) y, para el segundo, agregar.1.… Si lo que piden no está en el catálogo, usá el servicio más parecido y \
cambiale el nombre con un reemplazo. Escribí también su tarjeta con agregar.N.resumen y agregar.N.incluye.
- descuento_pct = el porcentaje de descuento sobre la implementación (0 = sin descuento).

Sin límites: NUNCA contestes que algo no se puede cambiar. Todo lo que se ve en la propuesta se puede cambiar:
- Si es un campo de <campos>, cambiá el campo.
- Si es un texto fijo de la hoja que no está en <campos> (rótulos, títulos, etiquetas, frases armadas solas como \
"Mantenimiento mensual · por cada webapp en línea", "Qué incluye cada etapa", "Inversión hoy", "Por cada webapp en línea, desde \
que funciona"), usá un reemplazo: reemplazos.N.de = el texto EXACTO como aparece en <visibles> (copialo tal cual, con \
mayúsculas y signos; si está en mayúsculas por diseño, copialo como en <visibles>) y reemplazos.N.a = el texto nuevo ("" lo \
borra). Usá el índice siguiente a los que ya hay. Para que un cambio se vea en toda la propuesta, el "de" tiene que ser \
lo más corto posible sin dejar de ser único (por ejemplo " · por cada webapp en línea" → "").
- sin_video = "sí" saca el video; sin_seguridad = "sí" saca la hoja de seguridad; sin_redes = "sí" saca la hoja de redes y competencia; telefono = el WhatsApp del cierre.
- La hoja de seguridad va en palabras simples para alguien que no sabe de tecnología: nada de Meta, API, Business Manager, \
tokens ni servidores; hablá de sus cuentas, de un permiso que él da y saca cuando quiere, y de lo que gana. \
La hoja de seguridad: seguridad.intro, seguridad.puntos.N.titulo/detalle y seguridad.recomendaciones. Si esos campos \
están vacíos, la hoja muestra un texto por defecto (está en <visibles>): para cambiar una parte, escribí la hoja entera \
(intro, todos los puntos y recomendaciones) con el cambio.

Reglas de los textos:
- Mismo tono (cálido, concreto, voseo rioplatense) y largos parecidos: cada hoja tiene que seguir entrando en una sola hoja A4 \
(resumen ≤ 90 caracteres, incluye hasta 5 puntos de ≤ 50 caracteres cada uno: si ya tiene 5 y piden sumar otro, juntá o reemplazá uno y decilo, antes/después ≤ 55, cierre empieza con "Empecemos por la base" y sin precios).
- Si cambiás el nombre de un servicio o de una etapa, cambialo en todos los textos donde aparece, para que no quede repetido ni contradictorio. \
Si los textos nombran montos o números de etapa que cambiaron, actualizalos.
- "respuesta": 1 o 2 oraciones cortas con lo que cambiaste, en voseo. Texto plano, sin asteriscos ni emojis.`

/** Lo que el hub dice que cuesta cada servicio: el costo de la carpeta o, si no tiene, el del catálogo (en la moneda de la propuesta) */
async function preciosDelHub(ctx: Contexto, c: Fila, items: Fila[]) {
  const ids = [...new Set(items.map((it) => it.servicio_id).filter(Boolean))] as string[]
  const moneda = String(c.moneda ?? 'USD')
  const [serv, aj] = await Promise.all([
    ids.length ? ctx.db.from('servicios').select('id, precio_implementacion, precio_mensual').in('id', ids) : Promise.resolve({ data: [] as Fila[] }),
    moneda === 'USD' ? Promise.resolve({ data: null }) : ctx.db.from('ajustes').select('tipo_cambio_usd').maybeSingle(),
  ])
  const tc = moneda === 'USD' ? 1 : Number((aj.data as Fila | null)?.tipo_cambio_usd ?? 0)
  const soluciones = (((c.prospectos as Fila | null)?.sintesis as Fila | null)?.soluciones as Fila[] | undefined) ?? []
  const precios = new Map<string, string>()
  if (!tc) return precios
  for (const id of ids) {
    const carpeta = soluciones.find((s) => s.servicio_id === id && s.precio)?.precio as Fila | undefined
    const cat = ((serv.data ?? []) as Fila[]).find((s) => s.id === id)
    const base = carpeta ?? (cat ? { implementacion: cat.precio_implementacion, mensual: cat.precio_mensual } : null)
    if (!base) continue
    const impl = Math.round(Number(base.implementacion ?? 0) * tc)
    const mes = Math.round(Number(base.mensual ?? 0) * tc)
    precios.set(id, `${impl}${mes ? ` + ${mes}/mes` : ''} (${carpeta ? 'costo de la carpeta' : 'catálogo'})`)
  }
  return precios
}

/** El catálogo, para sumar servicios (precios del hub en la moneda de la propuesta) */
async function leerCatalogo(ctx: Contexto, c: Fila): Promise<Map<string, ServicioCatalogo>> {
  const moneda = String(c.moneda ?? 'USD')
  const [{ data }, aj] = await Promise.all([
    ctx.db.from('servicios').select('id, nombre, descripcion, precio_implementacion, precio_mensual, activo').order('nombre'),
    moneda === 'USD' ? Promise.resolve({ data: null }) : ctx.db.from('ajustes').select('tipo_cambio_usd').maybeSingle(),
  ])
  const tc = moneda === 'USD' ? 1 : Number((aj.data as Fila | null)?.tipo_cambio_usd ?? 0) || 1
  const soluciones = (((c.prospectos as Fila | null)?.sintesis as Fila | null)?.soluciones as Fila[] | undefined) ?? []
  const m = new Map<string, ServicioCatalogo>()
  for (const s of (data ?? []) as Fila[]) {
    if (s.activo === false) continue
    const carpeta = soluciones.find((x) => x.servicio_id === s.id && x.precio)?.precio as Fila | undefined
    m.set(String(s.id), {
      nombre: String(s.nombre),
      descripcion: (s.descripcion as string | null) ?? null,
      impl: Math.round(Number(carpeta?.implementacion ?? s.precio_implementacion ?? 0) * tc),
      mes: Math.round(Number(carpeta?.mensual ?? s.precio_mensual ?? 0) * tc),
    })
  }
  return m
}

/** Corrige la propuesta según el pedido del socio. Devuelve qué cambió y cómo estaba antes. */
export async function corregirPropuesta(ctx: Contexto, id: string, hoja: string, pedido: string, visibles = '') {
  const { c, items, textos } = await leerTextos(ctx, id)
  const antes = structuredClone(textos)
  const lista = campos(textos)
  const info = HOJAS[hoja]
  const cliente = nombreCliente(c.prospectos as Fila | null)
  const moneda = String(c.moneda ?? 'USD')
  // Sin límites: precios, etapas y servicios se pueden cambiar en cualquier estado (en una aceptada cambia lo que se cobra)
  const estructura = true
  const [hub, catalogo] = await Promise.all([preciosDelHub(ctx, c, items), leerCatalogo(ctx, c)])

  const r = await pensarJSON<{ respuesta: string; cambios: { campo: string; valor: string }[] }>(ctx, {
    modelo: MODELO,
    esquema: ESQUEMA,
    maxTokens: 5000,
    timeoutMs: 75_000,
    sistema: SISTEMA,
    pedido: `<cliente>${cliente}</cliente>
<hoja>${info ? `${info.titulo} (ahí se ven: ${info.campos})` : 'sin dato'}</hoja>
<estado>${c.estado}${c.estado === 'aceptada' ? ' (ya aceptada: si cambiás precios cambia lo que se le cobra; decilo en la respuesta)' : ''}${c.precio_acordado != null ? ' · tiene precio acordado, que reemplaza al total de implementación' : ''}</estado>
<totales>${(() => {
      const vigentes = items.filter((it) => !it.opcional)
      const impl = vigentes.reduce((t, it) => t + Number(it.cantidad) * Number(it.precio_implementacion), 0)
      const mes = vigentes.reduce((t, it) => t + Number(it.cantidad) * Number(it.precio_mensual), 0)
      return `Inversión hoy: ${moneda} ${impl} · mantenimiento: ${moneda} ${mes} / mes (suma de precio_mensual de los ítems no opcionales)`
    })()}</totales>
<servicios>
${items
  .map(
    (it) =>
      `- items.${it.id} = ${it.descripcion}${it.etapa ? ` · etapa ${it.etapa}` : ' · sin etapa (abono)'}${it.opcional ? ' · opcional' : ''} · ${moneda} ${Number(it.cantidad) * Number(it.precio_implementacion)}${Number(it.precio_mensual) ? ` + ${Number(it.cantidad) * Number(it.precio_mensual)}/mes` : ''}${it.servicio_id && hub.get(String(it.servicio_id)) ? ` · hub: ${moneda} ${hub.get(String(it.servicio_id))}` : ''}`,
  )
  .join('\n')}
</servicios>
<catalogo>
${[...catalogo].map(([sid, x]) => `- ${sid} = ${x.nombre} · ${moneda} ${x.impl}${x.mes ? ` + ${x.mes}/mes` : ''}`).join('\n')}
</catalogo>
<visibles>
${visibles.slice(0, 8000) || '(sin dato)'}
</visibles>
<campos>
${[...lista]
  .map(
    ([k, v]) =>
      `${k} = ${
        v.includes('\n')
          ? `\n${v
              .split('\n')
              .map((x) => `  - ${x}`)
              .join('\n')}`
          : v
      }`,
  )
  .join('\n')}
</campos>
<pedido>${pedido}</pedido>`,
  })

  const aplicados: string[] = []
  // Primero las etapas nuevas (etapas.N), así un servicio puede pasar a una etapa que se crea en el mismo cambio
  const cambios = [...(r.cambios ?? [])].sort((a, b) => Number(!String(a.campo).startsWith('etapas.')) - Number(!String(b.campo).startsWith('etapas.')))
  for (const x of cambios) {
    const campo = String(x.campo ?? '').trim()
    if (campo && aplicar(textos, campo, String(x.valor ?? ''), estructura, catalogo)) aplicados.push(campo)
  }
  const tocoEstructura = aplicados.some(
    (k) => /^items\.[^.]+\.(etapa|precio_implementacion|precio_mensual|opcional|quitar)$/.test(k) || /^(etapas\.\d+\.|agregar\.|descuento_pct)/.test(k),
  )
  let carpeta: TextosPropuesta['carpeta'] = null
  if (aplicados.length) {
    const mapa = tocoEstructura ? acomodarEtapas(textos) : new Map<string, number>()
    await guardar(ctx, id, textos, new Set(items.map((it) => String(it.id))), tocoEstructura)
    if (tocoEstructura) {
      const cambiados = textos.items.filter((it) => {
        const a = antes.items.find((x) => x.id === it.id)
        return a && (a.precio_implementacion !== it.precio_implementacion || a.precio_mensual !== it.precio_mensual)
      })
      carpeta = await seguirEnLaCarpeta(ctx, (c.prospecto_id as string | null) ?? null, mapa, cambiados, moneda).catch(() => null)
    }
  }
  return {
    respuesta: String(r.respuesta ?? '').trim() || (aplicados.length ? 'Listo.' : 'No cambié nada.'),
    cambios: aplicados,
    antes: aplicados.length ? { ...antes, carpeta, quitar: undefined } : null,
  }
}

/** "Deshacer": vuelve a dejar la propuesta (y la carpeta, si la corrección la tocó) como estaba antes de una corrección. */
export async function restaurarTextos(ctx: Contexto, id: string, t: unknown) {
  const x = t as Partial<TextosPropuesta> | null
  if (!x || typeof x !== 'object' || typeof x.propuesta !== 'object' || !Array.isArray(x.etapas) || !Array.isArray(x.items)) {
    throw new Error('No hay nada para deshacer.')
  }
  const { c, items: actualesItems, textos: actuales } = await leerTextos(ctx, id)
  const estructura = (x.items as ItemTexto[]).some((it) => it && 'etapa' in it)
  // Los servicios que se sumaron se sacan y los que se sacaron vuelven (con sus mismos datos)
  let items = actualesItems
  if (estructura && Array.isArray(x.filas)) {
    const antesIds = new Set(x.filas.map((f) => String(f.id)))
    const sobran = actualesItems.filter((it) => !antesIds.has(String(it.id))).map((it) => String(it.id))
    if (sobran.length) {
      const { error } = await ctx.db.from('cotizacion_items').delete().eq('cotizacion_id', id).in('id', sobran)
      if (error) throw new Error(error.message)
    }
    const hay = new Set(actualesItems.map((it) => String(it.id)))
    const vuelven = x.filas.filter((f) => !hay.has(String(f.id))).map((f) => ({ ...f, cotizacion_id: id }))
    if (vuelven.length) {
      const { error } = await ctx.db.from('cotizacion_items').insert(vuelven)
      if (error) throw new Error(error.message)
    }
    items = x.filas
  }
  const textos: TextosPropuesta = {
    introduccion: typeof x.introduccion === 'string' ? x.introduccion : null,
    // El estado de cada etapa (en implementación o terminada) no es un texto: queda el de ahora
    etapas: (x.etapas as Fila[]).slice(0, MAX_ETAPAS).map((e, i) => ({
      titulo: texto(e.titulo),
      detalle: texto(e.detalle),
      plazo: texto(e.plazo) || null,
      ...(actuales.etapas[i]?.estado ? { estado: actuales.etapas[i].estado } : {}),
    })),
    propuesta: x.propuesta as Fila,
    descuento_pct: typeof x.descuento_pct === 'number' && x.descuento_pct >= 0 && x.descuento_pct <= 100 ? x.descuento_pct : undefined,
    items: (x.items as ItemTexto[])
      .filter((it) => it && typeof it.id === 'string')
      .map((it) => ({
        id: it.id,
        resumen: typeof it.resumen === 'string' ? it.resumen : null,
        incluye: Array.isArray(it.incluye) ? it.incluye.filter((s): s is string => typeof s === 'string').slice(0, 5) : [],
        entregable: typeof it.entregable === 'string' ? it.entregable : null,
        etapa: typeof it.etapa === 'number' && it.etapa >= 1 && it.etapa <= MAX_ETAPAS ? it.etapa : null,
        opcional: it.opcional === true,
        precio_implementacion: typeof it.precio_implementacion === 'number' && it.precio_implementacion >= 0 ? it.precio_implementacion : undefined,
        precio_mensual: typeof it.precio_mensual === 'number' && it.precio_mensual >= 0 ? it.precio_mensual : undefined,
      })),
  }
  await guardar(ctx, id, textos, new Set(items.map((it) => String(it.id))), estructura)
  const carpeta = x.carpeta
  if (carpeta && carpeta.prospecto_id === c.prospecto_id && Array.isArray(carpeta.soluciones)) {
    const { data } = await ctx.db.from('prospectos').select('sintesis').eq('id', carpeta.prospecto_id).maybeSingle()
    const sintesis = (data?.sintesis as Fila | null) ?? null
    if (sintesis) {
      const nueva: Fila = { ...sintesis, soluciones: carpeta.soluciones }
      if (carpeta.etapas_con_precio == null) delete nueva.etapas_con_precio
      else nueva.etapas_con_precio = carpeta.etapas_con_precio
      const { error } = await ctx.db.from('prospectos').update({ sintesis: nueva }).eq('id', carpeta.prospecto_id)
      if (error) throw new Error(error.message)
    }
  }
}
