// Descripción de la empresa (0090) y tipo de cliente (0096) para las carpetas que todavía no los tienen: con lo que
// ya hay en la carpeta (nombre, rubro, industria, web, Instagram, notas y la síntesis). Haiku, todas en un pedido.
// La llama el hub al abrir /clientes si a alguna carpeta le falta algo; las nuevas salen de la síntesis. El tipo
// elegido a mano por un socio (tipo_cliente_manual) no se toca.
import { MODELO_RAPIDO, nombreCliente, pensarJSON, type Contexto, type Fila } from './comun.ts'
import { REGLA_TIPOS, sintesisComoTexto, tipoValido } from '../grabaciones/sintesis.ts'

const ESQUEMA = {
  type: 'object',
  properties: {
    clientes: {
      type: 'array',
      items: {
        type: 'object',
        properties: { id: { type: 'string' }, descripcion: { type: 'string' }, tipo_cliente: { type: 'string' } },
        required: ['id', 'descripcion', 'tipo_cliente'],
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
Tucumán"). Si la carpeta ya trae una descripción, devolvela igual.
Además, tipo_cliente: "comercio", "creador", "infoproductor" o "profesional". ${REGLA_TIPOS}
Devolvé el mismo id.`

/** Escribe la descripción y el tipo de hasta 25 carpetas a las que les falta alguno. Devuelve cuántas completó. */
export async function describirClientes(ctx: Contexto): Promise<number> {
  const { data } = await ctx.db
    .from('prospectos')
    .select('id, nombre, empresa, rubro, industria, web, instagram, notas, sintesis, descripcion, tipo_cliente, tipo_cliente_manual')
    .or('descripcion.is.null,descripcion.eq.,and(tipo_cliente.is.null,tipo_cliente_manual.eq.false)')
    .neq('etapa', 'perdido')
    .order('updated_at', { ascending: false })
    .limit(25)
  const lista = (data ?? []) as Fila[]
  if (!lista.length) return 0
  const pedido = lista
    .map(
      (p) =>
        `<cliente id="${p.id}">\nNombre: ${nombreCliente(p)}\nRubro: ${p.rubro ?? ''} · ${p.industria ?? ''}\nWeb: ${p.web ?? ''} · Instagram: ${p.instagram ?? ''}\n` +
        (p.descripcion ? `Descripción: ${p.descripcion}\n` : '') +
        `Notas: ${String(p.notas ?? '').slice(0, 600)}\n${sintesisComoTexto(p.sintesis).slice(0, 900)}\n</cliente>`,
    )
    .join('\n')
  const r = await pensarJSON<{ clientes: { id: string; descripcion: string; tipo_cliente: string }[] }>(ctx, {
    modelo: MODELO_RAPIDO,
    sistema: SISTEMA,
    pedido,
    esquema: ESQUEMA,
    maxTokens: 3000,
  })
  const porId = new Map(lista.map((p) => [p.id as string, p]))
  let n = 0
  for (const c of r.clientes ?? []) {
    const p = porId.get(c.id)
    if (!p) continue
    const d = String(c.descripcion ?? '')
      .trim()
      .slice(0, 240)
    const tipo = tipoValido(c.tipo_cliente)
    let hizo = false
    // Solo si sigue vacía (un socio pudo escribirla mientras tanto)
    if (d && !String(p.descripcion ?? '').trim()) {
      const { data: ok } = await ctx.db.from('prospectos').update({ descripcion: d }).eq('id', c.id).or('descripcion.is.null,descripcion.eq.').select('id')
      hizo ||= !!ok?.length
    }
    // El tipo, solo si sigue sin tipo y nadie lo eligió a mano
    if (tipo && !p.tipo_cliente && !p.tipo_cliente_manual) {
      const { data: ok } = await ctx.db
        .from('prospectos')
        .update({ tipo_cliente: tipo })
        .eq('id', c.id)
        .is('tipo_cliente', null)
        .eq('tipo_cliente_manual', false)
        .select('id')
      hizo ||= !!ok?.length
    }
    if (hizo) n++
  }
  return n
}
