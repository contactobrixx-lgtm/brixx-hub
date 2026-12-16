// Correcciones puntuales de la propuesta (botón "Corregir con IA" de /cotizaciones/:id/imprimir): el socio está
// parado en una hoja y pide un cambio ("acortá el segundo punto", "en la etapa 2 sacá Meta Ads"). Claude recibe
// todos los textos de la propuesta como campos ("puntos.1.detalle = …"), sabe en qué hoja está el socio y devuelve
// solo los campos que cambian. Se aplican en código. También puede cambiar el precio de un servicio, pasarlo a otra etapa
// (o a una etapa nueva) y marcarlo opcional, si la propuesta está en borrador o enviada: las etapas que quedan vacías se
// sacan y se renumera; la carpeta del cliente ("Soluciones que le proponemos") sigue el mismo orden de etapas y el precio
// puesto, y el pipeline se actualiza solo (trigger). No suma ni saca servicios ni toca el descuento.
// Devuelve también lo de antes, para "Deshacer" (accion restaurar).
import { MODELO, nombreCliente, pensarJSON, type Contexto, type Fila } from './comun.ts'

/** Las hojas de la propuesta (data-hoja en PropuestaImprimible) y qué campos se ven en cada una */
export const HOJAS: Record<string, { titulo: string; campos: string }> = {
  portada: { titulo: 'Portada', campos: 'introduccion, subtitulo y etapas.N (las pastillas de las etapas)' },
  punto: { titulo: 'Dónde está el cliente hoy', campos: 'punto_texto, puntos.N y, si no hay video, plan_titulo y plan_texto' },
  servicios: { titulo: 'Qué incluye cada etapa', campos: 'items.<id>.resumen e items.<id>.incluye (la tarjeta de cada servicio)' },
  seguridad: { titulo: 'Seguridad', campos: 'esa hoja se edita en el formulario ("Hoja de seguridad")' },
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
const ESCALARES = ['subtitulo', 'punto_texto', 'plan_titulo', 'plan_texto', 'pago', 'financiacion', 'moneda_texto', 'validez', 'cierre']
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
function aplicar(t: TextosPropuesta, campo: string, valor: string, estructura: boolean): boolean {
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
  const partes = campo.split('.')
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
  const up = await ctx.db.from('cotizaciones').update({ introduccion: t.introduccion, etapas: t.etapas, propuesta: p }).eq('id', id)
  if (up.error) throw new Error(up.error.message)
  await Promise.all(
    t.items
      .filter((it) => idsValidos.has(it.id))
      .map(async (it, orden) => {
        const cambio: Fila = { resumen: it.resumen, incluye: it.incluye, entregable: it.entregable }
        if (estructura) {
          Object.assign(cambio, { etapa: it.etapa ?? null, opcional: it.opcional === true, orden })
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

Precios y etapas (solo si <estructura> dice "se puede"):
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
- No se suman ni se sacan servicios ni se toca el descuento: eso va en el formulario. Si <estructura> dice que no se puede, \
no cambies nada de esto y decilo en "respuesta".

Reglas de los textos:
- Mismo tono (cálido, concreto, voseo rioplatense) y largos parecidos: cada hoja tiene que seguir entrando en una sola hoja A4 \
(resumen ≤ 90 caracteres, incluye hasta 5 puntos de ≤ 50 caracteres cada uno: si ya tiene 5 y piden sumar otro, juntá o reemplazá uno y decilo, antes/después ≤ 55, cierre empieza con "Empecemos por la base" y sin precios).
- Si cambiás el nombre de un servicio o de una etapa, cambialo en todos los textos donde aparece, para que no quede repetido ni contradictorio. \
Si los textos nombran montos o números de etapa que cambiaron, actualizalos.
- "respuesta": 1 o 2 oraciones cortas con lo que cambiaste (o por qué no se puede), en voseo. Texto plano, sin asteriscos ni emojis.`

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

/** Corrige la propuesta según el pedido del socio. Devuelve qué cambió y cómo estaba antes. */
export async function corregirPropuesta(ctx: Contexto, id: string, hoja: string, pedido: string) {
  const { c, items, textos } = await leerTextos(ctx, id)
  const antes = structuredClone(textos)
  const lista = campos(textos)
  const info = HOJAS[hoja]
  const cliente = nombreCliente(c.prospectos as Fila | null)
  const moneda = String(c.moneda ?? 'USD')
  const estructura = c.estado === 'borrador' || c.estado === 'enviada'
  const hub = await preciosDelHub(ctx, c, items)

  const r = await pensarJSON<{ respuesta: string; cambios: { campo: string; valor: string }[] }>(ctx, {
    modelo: MODELO,
    esquema: ESQUEMA,
    maxTokens: 5000,
    timeoutMs: 75_000,
    sistema: SISTEMA,
    pedido: `<cliente>${cliente}</cliente>
<hoja>${info ? `${info.titulo} (ahí se ven: ${info.campos})` : 'sin dato'}</hoja>
<estructura>${estructura ? 'se puede cambiar precios, etapas y opcionales' : `no se puede: la propuesta está ${c.estado}`}${c.precio_acordado != null ? ' (ojo: tiene precio acordado, que reemplaza al total de implementación)' : ''}</estructura>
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
    if (campo && aplicar(textos, campo, String(x.valor ?? ''), estructura)) aplicados.push(campo)
  }
  const tocoEstructura = aplicados.some((k) => /^items\.[^.]+\.(etapa|precio_implementacion|precio_mensual|opcional)$/.test(k) || /^etapas\.\d+\./.test(k))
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
    antes: aplicados.length ? { ...antes, carpeta } : null,
  }
}

/** "Deshacer": vuelve a dejar la propuesta (y la carpeta, si la corrección la tocó) como estaba antes de una corrección. */
export async function restaurarTextos(ctx: Contexto, id: string, t: unknown) {
  const x = t as Partial<TextosPropuesta> | null
  if (!x || typeof x !== 'object' || typeof x.propuesta !== 'object' || !Array.isArray(x.etapas) || !Array.isArray(x.items)) {
    throw new Error('No hay nada para deshacer.')
  }
  const { c, items, textos: actuales } = await leerTextos(ctx, id)
  const estructura = (x.items as ItemTexto[]).some((it) => it && 'etapa' in it) && (c.estado === 'borrador' || c.estado === 'enviada')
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
