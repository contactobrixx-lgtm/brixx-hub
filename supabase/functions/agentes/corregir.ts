// Correcciones puntuales de la propuesta (botón "Corregir con IA" de /cotizaciones/:id/imprimir): el socio está
// parado en una hoja y pide un cambio ("acortá el segundo punto", "en la etapa 2 sacá Meta Ads"). Claude recibe
// todos los textos de la propuesta como campos ("puntos.1.detalle = …"), sabe en qué hoja está el socio y devuelve
// solo los campos que cambian. Se aplican en código: nunca toca precios, servicios ni etapas de los ítems.
// Devuelve también los textos de antes, para "Deshacer" (accion restaurar).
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
  items: { id: string; resumen: string | null; incluye: string[]; entregable: string | null }[]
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
  }
  return m
}

/** Aplica un cambio sobre una copia de los textos. false si el campo no existe. */
function aplicar(t: TextosPropuesta, campo: string, valor: string): boolean {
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
    // Se puede corregir uno existente o sumar uno al final (hasta 4 puntos o pares); las etapas no se suman acá
    if (i > xs.length || (i === xs.length && (k === 'etapas' || xs.length >= 4))) return false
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
    })),
  }
  return { c, items, textos }
}

/** Limpia y guarda los textos (la propuesta y la tarjeta de cada ítem). */
async function guardar(ctx: Contexto, id: string, t: TextosPropuesta, idsValidos: Set<string>) {
  const p = t.propuesta
  for (const k of Object.keys(PARES)) {
    if (Array.isArray(p[k])) p[k] = (p[k] as Fila[]).filter((x) => PARES[k].some((s) => texto(x[s]).trim()))
  }
  const aviso = p.aviso as Fila | undefined
  if (aviso && !texto(aviso.titulo).trim() && !texto(aviso.texto).trim()) delete p.aviso
  // Las etapas no se sacan ni se suman acá: los ítems apuntan a ellas por número
  const up = await ctx.db.from('cotizaciones').update({ introduccion: t.introduccion, etapas: t.etapas, propuesta: p }).eq('id', id)
  if (up.error) throw new Error(up.error.message)
  await Promise.all(
    t.items
      .filter((it) => idsValidos.has(it.id))
      .map(async (it) => {
        const { error } = await ctx.db
          .from('cotizacion_items')
          .update({ resumen: it.resumen, incluye: it.incluye, entregable: it.entregable })
          .eq('id', it.id)
          .eq('cotizacion_id', id)
        if (error) throw new Error(error.message)
      }),
  )
}

const SISTEMA = `Corregís los textos de una propuesta comercial de brixx que ya está armada. El socio la está mirando en pantalla, \
parado en una hoja, y te pide un cambio. Hacé SOLO lo que pide: no reescribas lo demás.

Te paso todos los textos como <campos> ("campo = valor"; en las listas, un punto por línea). Devolvé en "cambios" únicamente los \
campos que cambian, con su nombre exacto y el valor nuevo completo (en las listas, todos los puntos, uno por línea). Para sacar un \
punto o un par, dejá sus campos en "". Podés sumar un punto o un par al final (el índice siguiente) si hay menos de 4. \
Si el pedido no dice dónde, entendé que se refiere a la hoja donde está parado (<hoja>); si habla de otra hoja, cambiá esa.

Reglas:
- Mismo tono (cálido, concreto, voseo rioplatense) y largos parecidos: cada hoja tiene que seguir entrando en una sola hoja A4 \
(resumen ≤ 90 caracteres, incluye hasta 5 puntos de ≤ 50 caracteres cada uno: si ya tiene 5 y piden sumar otro, juntá o reemplazá uno y decilo, antes/después ≤ 55, cierre empieza con "Empecemos por la base" y sin precios).
- Nunca cambies precios, servicios, cantidades ni a qué etapa va cada servicio: eso se edita en el formulario de la propuesta. \
Si te lo piden, no cambies nada de eso y decilo en "respuesta". Tampoco inventes montos: solo los que ya están en los textos.
- Si cambiás el nombre de un servicio o de una etapa, cambialo en todos los textos donde aparece, para que no quede repetido ni contradictorio.
- "respuesta": 1 o 2 oraciones cortas con lo que cambiaste (o por qué no se puede), en voseo. Texto plano, sin asteriscos ni emojis.`

/** Corrige los textos de la propuesta según el pedido del socio. Devuelve qué cambió y los textos de antes. */
export async function corregirPropuesta(ctx: Contexto, id: string, hoja: string, pedido: string) {
  const { c, items, textos } = await leerTextos(ctx, id)
  const antes = structuredClone(textos)
  const lista = campos(textos)
  const info = HOJAS[hoja]
  const cliente = nombreCliente(c.prospectos as Fila | null)
  const moneda = String(c.moneda ?? 'USD')

  const r = await pensarJSON<{ respuesta: string; cambios: { campo: string; valor: string }[] }>(ctx, {
    modelo: MODELO,
    esquema: ESQUEMA,
    maxTokens: 4000,
    timeoutMs: 75_000,
    sistema: SISTEMA,
    pedido: `<cliente>${cliente}</cliente>
<hoja>${info ? `${info.titulo} (ahí se ven: ${info.campos})` : 'sin dato'}</hoja>
<servicios>
${items
  .map(
    (it) =>
      `- items.${it.id} = ${it.descripcion}${it.etapa ? ` · etapa ${it.etapa}` : ' · sin etapa (abono)'}${it.opcional ? ' · opcional' : ''} · ${moneda} ${Number(it.cantidad) * Number(it.precio_implementacion)}${Number(it.precio_mensual) ? ` + ${Number(it.cantidad) * Number(it.precio_mensual)}/mes` : ''}`,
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
  for (const x of r.cambios ?? []) {
    const campo = String(x.campo ?? '').trim()
    if (campo && aplicar(textos, campo, String(x.valor ?? ''))) aplicados.push(campo)
  }
  if (aplicados.length) await guardar(ctx, id, textos, new Set(items.map((it) => String(it.id))))
  return {
    respuesta: String(r.respuesta ?? '').trim() || (aplicados.length ? 'Listo.' : 'No cambié nada.'),
    cambios: aplicados,
    antes: aplicados.length ? antes : null,
  }
}

/** "Deshacer": vuelve a dejar los textos como estaban antes de una corrección. */
export async function restaurarTextos(ctx: Contexto, id: string, t: unknown) {
  const x = t as Partial<TextosPropuesta> | null
  if (!x || typeof x !== 'object' || typeof x.propuesta !== 'object' || !Array.isArray(x.etapas) || !Array.isArray(x.items)) {
    throw new Error('No hay nada para deshacer.')
  }
  const { items, textos: actuales } = await leerTextos(ctx, id)
  const textos: TextosPropuesta = {
    introduccion: typeof x.introduccion === 'string' ? x.introduccion : null,
    // El estado de cada etapa (en implementación o terminada) no es un texto: queda el de ahora
    etapas: (x.etapas as Fila[]).slice(0, 6).map((e, i) => ({
      titulo: texto(e.titulo),
      detalle: texto(e.detalle),
      plazo: texto(e.plazo) || null,
      ...(actuales.etapas[i]?.estado ? { estado: actuales.etapas[i].estado } : {}),
    })),
    propuesta: x.propuesta as Fila,
    items: (x.items as TextosPropuesta['items'])
      .filter((it) => it && typeof it.id === 'string')
      .map((it) => ({
        id: it.id,
        resumen: typeof it.resumen === 'string' ? it.resumen : null,
        incluye: Array.isArray(it.incluye) ? it.incluye.filter((s): s is string => typeof s === 'string').slice(0, 5) : [],
        entregable: typeof it.entregable === 'string' ? it.entregable : null,
      })),
  }
  await guardar(ctx, id, textos, new Set(items.map((it) => String(it.id))))
}
