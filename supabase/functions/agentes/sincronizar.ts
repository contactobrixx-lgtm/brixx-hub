// "Soluciones que le proponemos" → propuestas abiertas. Cuando un socio mueve una solución de etapa en la carpeta
// (por ejemplo, el catálogo a la etapa 1, junto a las herramientas), las propuestas en borrador o enviadas del cliente
// se acomodan solas: cada servicio pasa a la etapa que tiene en la carpeta, las etapas se rearman con los mismos
// números y orden, y los precios siguen la regla de "precios por etapas, de a poco" (las etapas que pasan a no llevar
// precio quedan "A definir"; las que pasan a llevarlo toman el costo de la carpeta o el del catálogo). Los textos se
// reescriben después, en segundo plano, con la carpeta (textos.ts). Las aceptadas o rechazadas no se tocan.
import { type Contexto, type Fila } from './comun.ts'
import { planDeLaCarpeta } from './propuesta.ts'
import { armarTextosPropuesta } from './textos.ts'

const comparable = (t: string) =>
  t
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]/g, '')

export interface Sincronizada {
  id: string
  numero: number
  /** El video que usa la propuesta: hecho a mano (link propio) o del hub (el elegido o el último guardado del cliente) */
  video: 'a_mano' | 'hub'
}

export async function sincronizarPropuestas(ctx: Contexto, prospectoId: string): Promise<{ cambiadas: Sincronizada[]; textos: Promise<void> }> {
  const [{ data: p }, { data: catalogo }, { data: cots }] = await Promise.all([
    ctx.db.from('prospectos').select('id, sintesis').eq('id', prospectoId).maybeSingle(),
    ctx.db.from('servicios').select('id, nombre, demo, precio_implementacion, precio_mensual'),
    ctx.db
      .from('cotizaciones')
      .select('id, numero, estado, moneda, precio_acordado, etapas, video_url, video_id, cotizacion_items(*)')
      .eq('prospecto_id', prospectoId)
      .in('estado', ['borrador', 'enviada']),
  ])
  if (!p || !cots?.length) return { cambiadas: [], textos: Promise.resolve() }
  const sintesis = (p.sintesis ?? null) as Fila | null
  const plan = planDeLaCarpeta(sintesis, (catalogo ?? []) as Fila[])
  if (!plan.length) return { cambiadas: [], textos: Promise.resolve() }
  const conPrecio = sintesis?.etapas_con_precio === 1 ? 1 : 2
  const servicio = new Map(((catalogo ?? []) as Fila[]).map((s) => [String(s.id), s]))
  const etapaDe = new Map(plan.map((x) => [x.servicio_id, x.etapa]))
  const nombreDe = (id: string) => String(servicio.get(id)?.nombre ?? '')
  const esHosting = (id: string | null) => !!id && comparable(nombreDe(id)).startsWith('hosting')

  const cambiadas: Sincronizada[] = []
  for (const c of cots as Fila[]) {
    const items = ((c.cotizacion_items ?? []) as Fila[]).sort((a, b) => Number(a.orden) - Number(b.orden))
    const mover = items.filter((it) => it.servicio_id && etapaDe.has(String(it.servicio_id)) && Number(it.etapa) !== etapaDe.get(String(it.servicio_id)))
    if (!mover.length) continue

    const conHosting = items.some((it) => esHosting(it.servicio_id as string | null) && Number(it.precio_mensual) > 0)
    const preciosLibres = c.moneda === 'USD' && c.precio_acordado == null
    const nuevos = items.map((it) => {
      const id = it.servicio_id ? String(it.servicio_id) : null
      if (!id || !etapaDe.has(id)) return { it, etapa: it.etapa as number | null, impl: Number(it.precio_implementacion), mes: Number(it.precio_mensual) }
      const etapa = etapaDe.get(id)!
      let impl = Number(it.precio_implementacion)
      let mes = Number(it.precio_mensual)
      if (preciosLibres && !it.opcional && Number(it.etapa) !== etapa) {
        if (etapa > conPrecio) {
          impl = 0
          mes = 0
        } else if (!impl && !mes) {
          const s = servicio.get(id)
          const precio = plan.find((x) => x.servicio_id === id)?.precio
          impl = Number(precio?.implementacion ?? s?.precio_implementacion) || 0
          mes = conHosting && s?.demo ? 0 : Number(precio?.mensual ?? s?.precio_mensual) || 0
        }
      }
      return { it, etapa, impl, mes }
    })

    // Las etapas con los números de la carpeta: título = sus servicios, detalle = lo que dice la carpeta; el estado
    // (en implementación o terminada) sigue a la etapa donde estaba su primer servicio
    const anteriores = ((c.etapas as Fila[] | null) ?? []) as Fila[]
    const numeros = [...new Set(nuevos.map((x) => x.etapa).filter((n): n is number => !!n))].sort((a, b) => a - b)
    const etapas = numeros.map((n) => {
      const deEsta = nuevos.filter((x) => x.etapa === n && x.it.servicio_id)
      const ids = deEsta.map((x) => String(x.it.servicio_id))
      const previa = anteriores[Number(deEsta[0]?.it.etapa ?? 0) - 1] ?? anteriores[n - 1] ?? {}
      const mismaEtapa = deEsta.every((x) => Number(x.it.etapa) === Number(deEsta[0].it.etapa))
      return {
        titulo: ids.map(nombreDe).join(' + ') || (previa.titulo as string) || `Etapa ${n}`,
        detalle:
          plan
            .filter((x) => ids.includes(x.servicio_id))
            .map((x) => x.para_que)
            .join(' ') ||
          (previa.detalle as string) ||
          '',
        plazo: mismaEtapa ? ((previa.plazo as string | null) ?? null) : null,
        ...(mismaEtapa && previa.estado ? { estado: previa.estado } : {}),
      }
    })
    const ordenados = [...nuevos].sort((a, b) => (a.etapa ?? 99) - (b.etapa ?? 99) || Number(a.it.orden) - Number(b.it.orden))
    await Promise.all(
      ordenados.map((x, orden) =>
        ctx.db
          .from('cotizacion_items')
          .update({ etapa: x.etapa, orden, precio_implementacion: x.impl, precio_mensual: x.mes })
          .eq('id', x.it.id)
          .then(({ error }) => {
            if (error) throw new Error(error.message)
          }),
      ),
    )
    const up = await ctx.db.from('cotizaciones').update({ etapas }).eq('id', c.id)
    if (up.error) throw new Error(up.error.message)
    cambiadas.push({ id: String(c.id), numero: Number(c.numero), video: c.video_url ? 'a_mano' : 'hub' })
  }
  // Los textos (introducción, tarjetas, conclusión) se reescriben con la carpeta, una propuesta después de la otra
  const textos = (async () => {
    for (const c of cambiadas) await armarTextosPropuesta(ctx, c.id).catch((e) => console.error('Textos al sincronizar:', e))
  })()
  return { cambiadas, textos }
}
