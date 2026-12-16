// Descripción de la empresa (0090) para las carpetas que todavía no la tienen: una oración por cliente con lo que
// ya hay en la carpeta (nombre, rubro, industria, web, Instagram, notas y la síntesis). Haiku, todas en un pedido.
// La llama el hub al abrir /clientes si alguna carpeta no tiene descripción; las nuevas salen de la síntesis.
import { MODELO_RAPIDO, nombreCliente, pensarJSON, type Contexto, type Fila } from './comun.ts'
import { sintesisComoTexto } from '../grabaciones/sintesis.ts'

const ESQUEMA = {
  type: 'object',
  properties: {
    clientes: {
      type: 'array',
      items: {
        type: 'object',
        properties: { id: { type: 'string' }, descripcion: { type: 'string' } },
        required: ['id', 'descripcion'],
        additionalProperties: false,
      },
    },
  },
  required: ['clientes'],
  additionalProperties: false,
}

const SISTEMA = `Para cada cliente, escribí en UNA oración corta (máx. ~120 caracteres, español rioplatense) qué es la empresa: \
qué hace o vende, a quién y dónde ("Hamburguesería de smash burgers en Yerba Buena, con delivery y take away"). Sin objetivos, \
problemas ni lo que le proponemos. Usá solo lo que dice su carpeta; si no alcanza, lo más general que sea cierto ("Cafetería en \
Tucumán"). Devolvé el mismo id.`

/** Escribe la descripción de hasta 25 carpetas sin descripción. Devuelve cuántas completó. */
export async function describirClientes(ctx: Contexto): Promise<number> {
  const { data } = await ctx.db
    .from('prospectos')
    .select('id, nombre, empresa, rubro, industria, web, instagram, notas, sintesis')
    .or('descripcion.is.null,descripcion.eq.')
    .neq('etapa', 'perdido')
    .order('updated_at', { ascending: false })
    .limit(25)
  const lista = (data ?? []) as Fila[]
  if (!lista.length) return 0
  const pedido = lista
    .map(
      (p) =>
        `<cliente id="${p.id}">\nNombre: ${nombreCliente(p)}\nRubro: ${p.rubro ?? ''} · ${p.industria ?? ''}\nWeb: ${p.web ?? ''} · Instagram: ${p.instagram ?? ''}\n` +
        `Notas: ${String(p.notas ?? '').slice(0, 600)}\n${sintesisComoTexto(p.sintesis).slice(0, 900)}\n</cliente>`,
    )
    .join('\n')
  const r = await pensarJSON<{ clientes: { id: string; descripcion: string }[] }>(ctx, {
    modelo: MODELO_RAPIDO,
    sistema: SISTEMA,
    pedido,
    esquema: ESQUEMA,
    maxTokens: 3000,
  })
  const ids = new Set(lista.map((p) => p.id as string))
  let n = 0
  for (const c of r.clientes ?? []) {
    const d = String(c.descripcion ?? '')
      .trim()
      .slice(0, 240)
    if (!ids.has(c.id) || !d) continue
    // Solo si sigue vacía (un socio pudo escribirla mientras tanto)
    const { data: ok } = await ctx.db.from('prospectos').update({ descripcion: d }).eq('id', c.id).or('descripcion.is.null,descripcion.eq.').select('id')
    if (ok?.length) n++
  }
  return n
}
