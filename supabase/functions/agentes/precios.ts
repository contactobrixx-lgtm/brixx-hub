// Costos de "Soluciones que le proponemos": un agente estima el precio de cada solución de la carpeta según el
// mercado (precios de agencias y freelancers de Argentina, con la web) y el tipo de intervención: herramientas que
// se entregan (pago único, sin abono) o una implementación que queda andando (implementación + abono mensual).
// El catálogo es la referencia; el resultado se guarda en `prospectos.sintesis.soluciones[].precio` y los socios lo
// pueden editar desde la carpeta (queda `manual` y el agente ya no lo toca).
import { investigar, MODELO, pensarJSON, type Contexto, type Fila } from './comun.ts'

export interface PrecioSolucion {
  implementacion: number
  mensual: number
  moneda: 'USD'
  /** Por qué ese precio (una oración) */
  razon: string
  /** Lo cargó un socio: el agente no lo vuelve a estimar */
  manual?: boolean
  fecha: string
}

type Solucion = { solucion: string; servicio_id?: string | null; servicio?: string; precio?: PrecioSolucion | null }

const ESQUEMA = {
  type: 'object',
  properties: {
    precios: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          indice: { type: 'integer' },
          implementacion: { type: 'number' },
          mensual: { type: 'number' },
          razon: { type: 'string' },
        },
        required: ['indice', 'implementacion', 'mensual', 'razon'],
        additionalProperties: false,
      },
    },
  },
  required: ['precios'],
  additionalProperties: false,
}

const sinEtapa = (t: string) => t.replace(/^\s*etapa\s*\d+\s*(\([^)]*\))?\s*[:.\-–—]\s*/i, '').trim()
const comparable = (t: string) =>
  sinEtapa(t)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
const redondear = (n: number) => (n > 0 ? Math.max(10, Math.round(n / 10) * 10) : 0)

const SISTEMA = `Sos el que pone precio a las soluciones que brixx le propone a un cliente. Por cada solución estimás el costo \
de implementación (pago único) y el abono mensual, en dólares (USD), para Argentina (cliente de Tucumán salvo que diga otra cosa).

Cómo:
- El precio del catálogo de brixx es la referencia. Movelo solo con un motivo: el tamaño del cliente y del trabajo, lo que pagan en \
el mercado por algo parecido (agencias y freelancers de Argentina) y cuánto valor le genera. No bajes de la mitad ni pases del doble \
del catálogo sin una razón fuerte; si la solución no tiene servicio de catálogo, compará con el más parecido.
- El tipo de intervención decide el abono: si se ENTREGAN herramientas (prompts, guías, estudios, capacitaciones, plantillas, \
configuraciones que después maneja el cliente), es un pago único: mensual 0. Si queda algo ANDANDO que mantenemos nosotros \
(webapp, catálogo online, bot, sistema, automatizaciones, campañas que gestionamos), lleva implementación + abono mensual.
- Publicidad paga (Meta Ads, Google Ads): el precio es nuestra gestión, sin el presupuesto de anuncios (eso lo paga el cliente aparte).
- Montos redondos (de a 10). Lo que ya tiene precio no se te pasa: solo estimás las soluciones de <a_estimar>.
- razon: una oración corta y concreta (qué se entrega y por qué ese monto), para que el socio la entienda.`

/** Estima el precio de las soluciones de la carpeta que no tienen (o de todas las no manuales, con `todas`). */
export async function estimarPrecios(ctx: Contexto, prospectoId: string, o: { todas?: boolean } = {}) {
  const [{ data: p, error }, { data: catalogo }] = await Promise.all([
    ctx.db.from('prospectos').select('id, nombre, empresa, rubro, industria, notas, sintesis').eq('id', prospectoId).maybeSingle(),
    ctx.db.from('servicios').select('id, nombre, descripcion, precio_implementacion, precio_mensual').eq('activo', true).order('orden'),
  ])
  if (error) throw new Error(error.message)
  if (!p) throw new Error('No encontré esa carpeta.')
  const sintesis = (p.sintesis ?? {}) as Fila
  const soluciones = ((sintesis.soluciones ?? []) as Solucion[]).filter((s) => s && typeof s.solucion === 'string')
  const aEstimar = soluciones.map((s, i) => ({ s, i })).filter(({ s }) => !s.precio?.manual && (o.todas || !s.precio))
  if (!aEstimar.length) {
    await marcarEstimando(ctx, prospectoId, false)
    return { estimadas: 0 }
  }

  const porId = new Map(((catalogo ?? []) as Fila[]).map((s) => [String(s.id), s]))
  const cliente = String(p.empresa || p.nombre || 'el cliente')
  const lista = aEstimar
    .map(({ s, i }) => {
      const cat = s.servicio_id ? porId.get(s.servicio_id) : undefined
      return `[${i}] ${sinEtapa(s.solucion)} · servicio: ${cat ? `${cat.nombre} (catálogo: USD ${cat.precio_implementacion} + ${cat.precio_mensual}/mes)` : `${s.servicio || 'sin servicio de catálogo'}`}`
    })
    .join('\n')
  const datos = `<cliente>${cliente} · rubro: ${p.rubro ?? '—'} · industria: ${p.industria ?? '—'}</cliente>
<situacion>${String(sintesis.situacion ?? '')}</situacion>
<a_estimar>
${lista}
</a_estimar>
<catalogo>
${((catalogo ?? []) as Fila[]).map((s) => `- ${s.nombre}: ${s.descripcion ?? ''} (USD ${s.precio_implementacion} + ${s.precio_mensual}/mes)`).join('\n')}
</catalogo>`

  // 1) Mercado: qué se paga en Argentina por cosas parecidas (si la web no responde, se sigue con el catálogo)
  let mercado = ''
  try {
    mercado = await investigar(ctx, {
      sistema:
        'Investigás precios de mercado en Argentina (agencias y freelancers, en dólares) para servicios digitales parecidos a los de la lista. ' +
        'Pocas búsquedas, las justas. Devolvé un resumen corto: por cada tipo de servicio, rango de precio de implementación y de abono, con la fuente.',
      pedido: datos,
      web: true,
      vueltas: 3,
      topeMs: 70_000,
    })
  } catch (e) {
    console.warn('estimarPrecios: sin investigación de mercado', e)
  }

  // 2) El precio de cada solución
  const r = await pensarJSON<{ precios: { indice: number; implementacion: number; mensual: number; razon: string }[] }>(ctx, {
    modelo: MODELO,
    esquema: ESQUEMA,
    sistema: SISTEMA,
    maxTokens: 3000,
    timeoutMs: 60_000,
    pedido: `${datos}${mercado ? `\n<mercado>\n${mercado.slice(0, 6000)}\n</mercado>` : ''}`,
  })

  const fecha = new Date().toISOString()
  const nuevos = new Map<string, PrecioSolucion>()
  for (const x of r.precios ?? []) {
    const sol = soluciones[x.indice]
    if (!sol || !aEstimar.some((a) => a.i === x.indice)) continue
    nuevos.set(comparable(sol.solucion), {
      implementacion: redondear(Number(x.implementacion) || 0),
      mensual: redondear(Number(x.mensual) || 0),
      moneda: 'USD',
      razon: String(x.razon ?? '').trim().slice(0, 300),
      fecha,
    })
  }

  // Se vuelve a leer la carpeta antes de guardar: si un socio la tocó mientras tanto, no se pisa lo suyo
  const { data: actual } = await ctx.db.from('prospectos').select('sintesis').eq('id', prospectoId).maybeSingle()
  const s2 = (actual?.sintesis ?? {}) as Fila
  let cambios = 0
  const soluciones2 = ((s2.soluciones ?? []) as Solucion[]).map((s) => {
    const n = nuevos.get(comparable(s.solucion ?? ''))
    if (!n || s.precio?.manual) return s
    cambios++
    return { ...s, precio: n }
  })
  const { precios_estimando: _, ...resto } = s2
  const up = await ctx.db.from('prospectos').update({ sintesis: { ...resto, soluciones: soluciones2 } }).eq('id', prospectoId)
  if (up.error) throw new Error(up.error.message)
  return { estimadas: cambios }
}

/** Marca la carpeta como "estimando" (para que el hub lo muestre y no lo pida dos veces) */
export async function marcarEstimando(ctx: Contexto, prospectoId: string, si: boolean) {
  const { data } = await ctx.db.from('prospectos').select('sintesis').eq('id', prospectoId).maybeSingle()
  if (!data?.sintesis) return false
  const s = data.sintesis as Fila
  if (si && typeof s.precios_estimando === 'string' && Date.now() - Date.parse(s.precios_estimando) < 4 * 60_000) return false
  const { precios_estimando: _, ...resto } = s
  await ctx.db.from('prospectos').update({ sintesis: si ? { ...resto, precios_estimando: new Date().toISOString() } : resto }).eq('id', prospectoId)
  return true
}
