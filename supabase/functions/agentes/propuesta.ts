// Agente "propuesta": con todo lo que se sabe del cliente (carpeta, intervenciones, reuniones) elige
// servicios del catálogo, arma la cotización en BORRADOR (precios del catálogo, como siempre) y redacta
// el mensaje para mandársela. Lo dispara un socio con un botón: no manda nada al cliente.
import { conInforme, empezarInforme, marcarCorrida, nombreCliente, pensarJSON, type Contexto, type Fila } from './comun.ts'

const ESQUEMA = {
  type: 'object',
  properties: {
    titulo: { type: 'string' },
    resumen: { type: 'string' },
    por_que: { type: 'string' },
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: { servicio_id: { type: 'string' }, cantidad: { type: 'integer' }, para_que: { type: 'string' } },
        required: ['servicio_id', 'cantidad', 'para_que'],
        additionalProperties: false,
      },
    },
    descuento_pct: { type: 'number' },
    notas: { type: 'string' },
    mensaje: { type: 'string' },
  },
  required: ['titulo', 'resumen', 'por_que', 'items', 'descuento_pct', 'notas', 'mensaje'],
  additionalProperties: false,
}

interface Salida {
  titulo: string
  resumen: string
  por_que: string
  items: { servicio_id: string; cantidad: number; para_que: string }[]
  descuento_pct: number
  notas: string
  mensaje: string
}

const comparable = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')

/**
 * El plan de la carpeta: las soluciones con "Etapa N:" y un servicio del catálogo, en el orden de sus etapas
 * (renumeradas 1, 2, 3… sin huecos). Vacío si la carpeta no tiene un plan por etapas.
 */
type Precio = { implementacion: number; mensual: number }
export function planDeLaCarpeta(sintesis: Fila | null, catalogo: Fila[]): { servicio_id: string; etapa: number; para_que: string; precio: Precio | null }[] {
  const ids = new Set(catalogo.map((s) => String(s.id)))
  const filas = ((sintesis?.soluciones ?? []) as { solucion: string; servicio_id?: string | null; precio?: Precio | null }[])
    .map((s) => ({ m: /^\s*etapa\s+(\d+)\s*[:.\-–—]\s*(.*)$/is.exec(s.solucion ?? ''), id: s.servicio_id ?? '', precio: s.precio ?? null }))
    .filter((x) => x.m && ids.has(x.id))
  const numeros = [...new Set(filas.map((x) => Number(x.m![1])))].sort((a, b) => a - b)
  const vistos = new Set<string>()
  return filas
    .sort((a, b) => Number(a.m![1]) - Number(b.m![1]))
    .filter((x) => (vistos.has(x.id) ? false : (vistos.add(x.id), true)))
    .map((x) => ({ servicio_id: x.id, etapa: numeros.indexOf(Number(x.m![1])) + 1, para_que: x.m![2].trim(), precio: x.precio }))
}

const usd = (n: number) => `US$ ${Math.round(n).toLocaleString('es-AR')}`

/** Arma la propuesta de un cliente (y, si viene, a partir de una intervención puntual). */
export async function armarPropuesta(
  ctx: Contexto,
  prospectoId: string,
  grabacionId: string | null,
  /** Pide los textos de la propuesta (formato Alcione) para la cotización recién creada */
  textos?: (cotizacionId: string) => Promise<void>,
): Promise<{ id: string; trabajo: Promise<void> }> {
  const p = (await ctx.hub.prospectos()).find((x) => x.id === prospectoId)
  if (!p) throw new Error('No encontré ese cliente.')
  const cliente = nombreCliente(p)
  const id = await empezarInforme(ctx, 'propuesta', null, { titulo: `Propuesta para ${cliente}`, prospecto_id: prospectoId })
  if (!id) throw new Error('No se pudo crear el informe.')

  const trabajo = conInforme(ctx, id, async () => {
    const [{ data: catalogo }, { data: conSintesis }, carpeta, grabaciones, intervencion] = await Promise.all([
      ctx.db.from('servicios').select('id, nombre, descripcion, precio_implementacion, precio_mensual, demo').eq('activo', true).order('orden'),
      ctx.db.from('prospectos').select('sintesis').eq('id', prospectoId).maybeSingle(),
      ctx.hub.clientes({ texto: cliente, tipo: 'todos' }),
      ctx.hub.buscarGrabaciones({ cliente, limite: 6 }),
      grabacionId ? ctx.hub.leerGrabacion(grabacionId, false) : Promise.resolve(''),
    ])
    if (!catalogo?.length) throw new Error('El catálogo de servicios está vacío: cargá servicios en Propuestas.')
    // Si la carpeta tiene el plan por etapas ("Soluciones que le proponemos"), la propuesta lo sigue tal cual
    const plan = planDeLaCarpeta((conSintesis?.sintesis ?? null) as Fila | null, catalogo as Fila[])
    // Solo las primeras etapas llevan precio (1 o 2, según la carpeta); las demás van "A definir" (0) para no abrumar al
    // cliente: los precios de las siguientes aparecen cuando las primeras se completan y quiere seguir
    const conPrecio = Number((conSintesis?.sintesis as Fila | null)?.etapas_con_precio) === 1 ? 1 : 2
    const nombreDe = (id: string) => String((catalogo as Fila[]).find((x) => x.id === id)?.nombre ?? '')

    const r = await pensarJSON<Salida>(ctx, {
      esquema: ESQUEMA,
      timeoutMs: 100_000,
      sistema: `Sos el agente que arma propuestas comerciales de brixx. Con lo que se sabe del cliente, elegí del catálogo SOLO los servicios \
que resuelven sus dolores concretos (normalmente 1 a 3; no infles la propuesta). Usá el servicio_id exacto del catálogo.
- titulo: nombre corto de la propuesta (ej. "Bot de WhatsApp y tienda online").
- items: cada servicio con cantidad y para_que (una oración: qué problema del cliente resuelve). Si te paso <plan_de_la_carpeta>, \
los servicios ya están elegidos: devolvé exactamente esos, en ese orden.
- Precios: solo las primeras etapas del plan llevan precio (te lo marco en <plan_de_la_carpeta>); las demás van "A definir" \
para no abrumar al cliente. En el mensaje y el resumen hablá del precio de esas etapas, no de un total de todo el plan.
- Hosting, soporte y mejoras no es una etapa ni un servicio para elegir: lo sumamos solos como abono por cada webapp en línea.
- por_que: 2 a 4 oraciones con la lógica de la propuesta, para los socios.
- descuento_pct: 0 salvo que haya un motivo claro en lo que se sabe (por ejemplo, lo pidió o se acordó); máximo 15.
- notas: condiciones para la cotización (forma de pago sugerida: 50% de anticipo y 50% contra entrega, plazos estimados).
- mensaje: el WhatsApp para mandarle la propuesta: cálido, concreto, con lo que va a lograr (no la lista de precios), voseo, firmado "brixx".
- resumen: 1 o 2 oraciones para decir en voz alta (qué se le propone y por cuánto).`,
      pedido: `<cliente>${cliente}</cliente>
<carpeta>\n${carpeta}\n</carpeta>
<intervenciones_y_reuniones>\n${grabaciones}\n</intervenciones_y_reuniones>
${plan.length ? `<plan_de_la_carpeta>\n${plan.map((x) => `Etapa ${x.etapa} · servicio_id ${x.servicio_id} · ${nombreDe(x.servicio_id)}${x.etapa > conPrecio ? ' (precio: A definir)' : x.precio ? ` (costo para este cliente: US$ ${x.precio.implementacion} + ${x.precio.mensual}/mes)` : ''}: ${x.para_que}`).join('\n')}\n</plan_de_la_carpeta>\n` : ''}${intervencion ? `<intervencion_elegida>\n${intervencion}\n</intervencion_elegida>\n` : ''}<catalogo>
${catalogo.map((s) => `- servicio_id ${s.id} · ${s.nombre}: ${s.descripcion ?? ''} (implementación US$ ${s.precio_implementacion}, abono US$ ${s.precio_mensual}/mes)`).join('\n')}
</catalogo>`,
    })

    // Ítems con el costo que tiene la solución en la carpeta (estimado por el hub o puesto por un socio) o, si no tiene, el del catálogo
    const porId = new Map(catalogo.map((s) => [s.id as string, s]))
    const elegidos = plan.length
      ? plan.map((x) => ({ servicio_id: x.servicio_id, cantidad: 1, para_que: r.items.find((i) => i.servicio_id === x.servicio_id)?.para_que || x.para_que }))
      : r.items.filter((i) => porId.has(i.servicio_id) && !comparable(String(porId.get(i.servicio_id)?.nombre)).startsWith('hosting'))
    if (!elegidos.length) throw new Error('No eligió servicios del catálogo.')
    const etapaDe = new Map(plan.map((x) => [x.servicio_id, x.etapa]))
    const precioDe = new Map(plan.filter((x) => x.precio).map((x) => [x.servicio_id, x.precio as Precio]))
    const aDefinir = (id: string) => (etapaDe.get(id) ?? 0) > conPrecio
    const items: Fila[] = elegidos.map((i, orden) => {
      const s = porId.get(i.servicio_id) as Fila
      return {
        servicio_id: s.id,
        descripcion: s.descripcion ? `${s.nombre} — ${s.descripcion}` : String(s.nombre),
        cantidad: Math.max(1, Math.round(i.cantidad || 1)),
        precio_implementacion: aDefinir(i.servicio_id) ? 0 : Number(precioDe.get(String(s.id))?.implementacion ?? s.precio_implementacion) || 0,
        precio_mensual: aDefinir(i.servicio_id) ? 0 : Number(precioDe.get(String(s.id))?.mensual ?? s.precio_mensual) || 0,
        orden,
        etapa: etapaDe.get(i.servicio_id) ?? null,
      }
    })
    // Hosting, soporte y mejoras: si se entrega alguna webapp, va como abono sin etapa (uno por cada webapp en línea)
    const hosting = (catalogo as Fila[]).find((s) => comparable(String(s.nombre)).startsWith('hosting') && Number(s.precio_mensual) > 0)
    if (hosting && elegidos.some((i) => (porId.get(i.servicio_id) as Fila)?.demo)) {
      // El hosting ya es el mantenimiento de cada webapp: la webapp no lleva además su propio abono (no se cobra dos veces)
      for (const it of items) if ((porId.get(String(it.servicio_id)) as Fila)?.demo) it.precio_mensual = 0
      items.push({
        servicio_id: hosting.id,
        descripcion: hosting.descripcion ? `${hosting.nombre} — ${hosting.descripcion}` : String(hosting.nombre),
        cantidad: 1,
        precio_implementacion: 0,
        precio_mensual: Number(hosting.precio_mensual) || 0,
        orden: items.length,
        etapa: null,
      })
    }
    // Las etapas del plan (los textos las terminan de escribir Claude con la carpeta)
    const etapas = [...new Set(plan.map((x) => x.etapa))].map((n) => ({
      titulo: plan
        .filter((x) => x.etapa === n)
        .map((x) => nombreDe(x.servicio_id))
        .join(' + '),
      detalle: '',
      plazo: '',
    }))
    const descuento = Math.min(15, Math.max(0, Number(r.descuento_pct) || 0))
    const hoy = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Argentina/Buenos_Aires' })
    const vence = new Date(Date.now() + 15 * 864e5).toLocaleDateString('sv-SE', { timeZone: 'America/Argentina/Buenos_Aires' })
    const { data: cot, error } = await ctx.db
      .from('cotizaciones')
      .insert({
        prospecto_id: prospectoId,
        titulo: r.titulo,
        estado: 'borrador',
        fecha: hoy,
        valida_hasta: vence,
        moneda: 'USD',
        descuento_pct: descuento,
        notas: r.notas,
        etapas,
      })
      .select('id, numero')
      .single()
    if (error) throw new Error(error.message)
    const ins = await ctx.db.from('cotizacion_items').insert(items.map((x) => ({ ...x, cotizacion_id: cot.id })))
    if (ins.error) {
      await ctx.db.from('cotizaciones').delete().eq('id', cot.id)
      throw new Error(ins.error.message)
    }

    await textos?.(cot.id).catch((e) => console.error('Textos de la propuesta:', e))

    const impl = items.reduce((t, x) => t + Number(x.precio_implementacion) * Number(x.cantidad), 0) * (1 - descuento / 100)
    const mes = items.reduce((t, x) => t + Number(x.precio_mensual) * Number(x.cantidad), 0)
    const numero = `COT-${String(cot.numero).padStart(4, '0')}`
    await marcarCorrida(ctx, 'propuesta', `${numero} para ${cliente}.`)
    return {
      titulo: `Propuesta para ${cliente}: ${r.titulo} (${numero})`,
      resumen: r.resumen,
      contenido: [
        'QUÉ LE PROPONEMOS',
        ...elegidos.map((i) => `- ${String(porId.get(i.servicio_id)?.nombre)}: ${i.para_que}`),
        '',
        `TOTAL: ${usd(impl)} de implementación${descuento ? ` (con ${descuento}% de descuento)` : ''}${mes ? ` + ${usd(mes)} por mes` : ''}`,
        '',
        'POR QUÉ',
        r.por_que,
        '',
        `La propuesta ${numero} quedó en borrador en Propuestas (los textos se terminan de escribir en un minuto): revisala y mandala.`,
      ].join('\n'),
      prospecto_id: prospectoId,
      datos: {
        cotizacion_id: cot.id,
        numero,
        mensajes: [{ prospecto_id: prospectoId, cliente, contacto: p.nombre, telefono: p.telefono ?? null, tipo: 'propuesta', texto: r.mensaje }],
      },
    }
  })
  return { id, trabajo }
}
