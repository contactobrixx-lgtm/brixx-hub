// Oportunidades potenciales por región (primero Tucumán): Jarvis, con agentes, busca rubros o nichos donde conviene
// ofrecer un producto o servicio del catálogo de brixx, en qué zona, por qué, y escribe un mensaje para calentar a esos
// negocios. Cada oportunidad trae sus negocios REALES (Google Maps u OpenStreetMap) en una búsqueda del mapa
// (jarvis_busquedas), así se ven en el mapa de Jarvis. Dos pasos en dos llamadas (por el tope de tiempo):
//   1) investigar: el hub (catálogo, herramientas, clientes ganados y perdidos, rubros) + la web (mercado de la región)
//   2) elegir las oportunidades con esquema y buscar los negocios de cada una en el mapa
// Nunca le escribe a nadie: el mensaje lo manda el socio desde el mapa.
import { investigar, pensarJSON, type Contexto } from './comun.ts'
import { buscarLugares, resolverZona, ZONAS_CONOCIDAS } from '../asistente/lugares.ts'

export const REGION_POR_DEFECTO = 'Tucumán'

/** Crea la corrida y devuelve su id; el trabajo sigue en segundo plano */
export async function empezarOportunidades(
  ctx: Contexto,
  o: { region: string; enfoque: string | null },
  continuar: (id: string) => Promise<void>,
): Promise<{ id: string; trabajo: Promise<void> }> {
  const { data, error } = await ctx.db
    .from('oportunidades_analisis')
    .insert({ region: o.region, enfoque: o.enfoque, pedido_por: ctx.socio })
    .select('id')
    .single()
  if (error) throw new Error(error.message)
  const id = data.id as string

  const trabajo = (async () => {
    try {
      // Lo que ya se ofreció antes, para no repetir las mismas oportunidades
      const { data: previas } = await ctx.db.from('oportunidades').select('titulo, zona').order('created_at', { ascending: false }).limit(20)
      const investigacion = await investigar(ctx, {
        web: true,
        vueltas: 6,
        topeMs: 105_000,
        sistema: `Sos el analista de nuevos negocios de brixx. Tu trabajo: encontrar OPORTUNIDADES POTENCIALES en ${o.region} (si no dice el país, es en Argentina): \
rubros, industrias o nichos de negocios locales a los que brixx les puede vender un producto o servicio de su catálogo, y en qué zona \
de ${o.region} están concentrados.
Pasos:
1. Mirá el catálogo de servicios (catalogo_servicios), los productos que vendemos (sistemas_y_demos) y los clientes y prospectos \
(clientes_y_prospectos, tipo todos): qué rubros ya compraron, cuáles se perdieron y por qué, qué funcionó.
2. Investigá en la web el mercado de ${o.region}: rubros que crecen, zonas comerciales${/tucum/i.test(o.region) ? ' (Yerba Buena, Barrio Norte, centro, Tafí Viejo…)' : ` (barrios o localidades reales de ${o.region})`}, \
negocios que todavía atienden a mano por WhatsApp o teléfono, turnos, reservas, pedidos, catálogos, temporadas y fechas que vienen.
3. Pensá 6 a 8 candidatas: rubro concreto (que se pueda buscar en Google Maps, por ejemplo "consultorios odontológicos", no "salud"), \
la zona, el dolor típico de ese negocio, qué del catálogo le resuelve y por qué ahora.
No inventes números ni datos de mercado: si algo es una hipótesis, decilo. Entregá texto plano ordenado (hasta 70 líneas): primero lo \
que aprendiste del hub, después una sección por candidata.`,
        pedido: [
          `<region>${o.region}</region>`,
          o.enfoque ? `<enfoque_pedido_por_el_socio>${o.enfoque}</enfoque_pedido_por_el_socio>` : '',
          previas?.length ? `<ya_propuestas_antes>\n${previas.map((p) => `- ${p.titulo} (${p.zona})`).join('\n')}\n</ya_propuestas_antes>\nBuscá otras o mejoralas; no repitas igual.` : '',
        ]
          .filter(Boolean)
          .join('\n'),
      })
      await ctx.db.from('oportunidades_analisis').update({ investigacion }).eq('id', id)
      await continuar(id)
    } catch (e) {
      console.error(e)
      await ctx.db.from('oportunidades_analisis').update({ estado: 'error', error: e instanceof Error ? e.message : String(e) }).eq('id', id)
    }
  })()
  return { id, trabajo }
}

const T = { type: 'string' }
const obj = (properties: Record<string, unknown>) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false })

const ESQUEMA = obj({
  resumen: { ...T, description: 'Dos o tres oraciones para decir en voz alta: qué encontraste y por dónde conviene empezar.' },
  oportunidades: {
    type: 'array',
    description: 'Entre 4 y 6, de la más prometedora a la menos.',
    items: obj({
      titulo: { ...T, description: 'Corto y claro, por ejemplo "Turnos por WhatsApp para odontólogos de Yerba Buena".' },
      rubro: { ...T, description: 'Lo que se busca en Google Maps, en plural y concreto: "consultorios odontológicos", "hamburgueserías", "inmobiliarias".' },
      palabras: { type: 'array', items: T, description: 'Para OpenStreetMap: 1 a 3 palabras en minúscula, sin tildes (dentista, odontolog, inmobiliaria).' },
      nicho: { ...T, description: 'El segmento puntual dentro del rubro (vacío si no hace falta).' },
      zona: { ...T, description: `Zona de la región donde buscarlos (un barrio o localidad real que se encuentre en el mapa). Si es en Tucumán, una de: ${ZONAS_CONOCIDAS.join(', ')}.` },
      servicio_id: { ...T, description: 'Id del servicio del catálogo que les ofrecemos (de la lista <catalogo>), o vacío si es una idea fuera del catálogo.' },
      servicio: { ...T, description: 'Qué les ofrecemos, en pocas palabras.' },
      por_que: { ...T, description: 'Por qué es una buena oportunidad ahora (2 o 3 oraciones, con lo que se sabe del mercado y de nuestros clientes).' },
      dolor: { ...T, description: 'El dolor o cuello de botella típico de ese negocio, en una oración.' },
      propuesta: { ...T, description: 'Cómo se lo presentamos: el gancho y qué les mostramos (una demo, un caso parecido), en 1 o 2 oraciones.' },
      mensaje: {
        ...T,
        description:
          'Primer mensaje de WhatsApp o Instagram para CALENTAR (no vender todavía): saludo, {negocio} donde va el nombre del negocio, una observación concreta de su rubro, un beneficio y una pregunta corta para que respondan. Español rioplatense con voseo, cálido y breve (≤ 450 caracteres), sin emojis exagerados, firmado "— brixx". No prometas precios.',
      },
      puntaje: { type: 'integer', description: 'Potencial de 1 a 5 (5 = muy prometedora).' },
    }),
  },
})

interface Resultado {
  resumen: string
  oportunidades: {
    titulo: string
    rubro: string
    palabras: string[]
    nicho: string
    zona: string
    servicio_id: string
    servicio: string
    por_que: string
    dolor: string
    propuesta: string
    mensaje: string
    puntaje: number
  }[]
}

/** Paso 2: elige las oportunidades y busca sus negocios en el mapa */
export async function armarOportunidades(ctx: Contexto, id: string): Promise<void> {
  try {
    const { data: a } = await ctx.db.from('oportunidades_analisis').select('region, enfoque, investigacion').eq('id', id).maybeSingle()
    if (!a?.investigacion) throw new Error('Falta la investigación del primer paso.')
    const { data: servicios } = await ctx.db.from('servicios').select('id, nombre, descripcion, precio_implementacion, precio_mensual').eq('activo', true).order('orden')
    const r = await pensarJSON<Resultado>(ctx, {
      sistema: `Sos el analista de nuevos negocios de brixx. Con la investigación, elegí las mejores oportunidades potenciales de ${a.region}: \
rubros concretos (que se encuentren en Google Maps), en una zona, con algo del catálogo que les resuelva un dolor real. Priorizá las que \
se parecen a lo que ya vendimos bien y las que se pueden mostrar con una demo. El mensaje es para calentar: genera conversación, no vende.`,
      pedido: `<region>${a.region}</region>
${a.enfoque ? `<enfoque_pedido_por_el_socio>${a.enfoque}</enfoque_pedido_por_el_socio>\n` : ''}<catalogo>
${(servicios ?? []).map((s) => `- id ${s.id}: ${s.nombre} (USD ${s.precio_implementacion} + ${s.precio_mensual}/mes)${s.descripcion ? ` — ${String(s.descripcion).slice(0, 160)}` : ''}`).join('\n') || '(vacío)'}
</catalogo>
<investigacion>
${a.investigacion}
</investigacion>`,
      esquema: ESQUEMA,
      maxTokens: 8000,
      timeoutMs: 100_000,
    })
    await ctx.db.from('oportunidades_analisis').update({ estado: 'buscando', resumen: r.resumen }).eq('id', id)

    const validos = new Set((servicios ?? []).map((s) => s.id as string))
    const lista = r.oportunidades.slice(0, 6)
    // Los negocios de cada una, en paralelo (Google: 2 páginas = hasta 40 por oportunidad)
    const filas = await Promise.all(
      lista.map(async (op, orden) => {
        let busqueda_id: string | null = null
        const zona = await resolverZona(op.zona || String(a.region), String(a.region))
        if (zona) {
          const { lugares } = await buscarLugares(op.rubro, zona, op.palabras ?? [], 2)
          const { data: b } = await ctx.db
            .from('jarvis_busquedas')
            .insert({ usuario: ctx.socio ?? 'Jarvis', rubro: op.rubro.slice(0, 120), zona: zona.nombre, centro: { lat: zona.lat, lng: zona.lng, bbox: zona.bbox }, lugares })
            .select('id')
            .single()
          busqueda_id = (b?.id as string | undefined) ?? null
        }
        return {
          analisis_id: id,
          orden,
          titulo: op.titulo.slice(0, 200),
          rubro: op.rubro.slice(0, 120),
          nicho: op.nicho || null,
          zona: zona?.nombre ?? op.zona,
          servicio_id: validos.has(op.servicio_id) ? op.servicio_id : null,
          servicio: op.servicio || null,
          por_que: op.por_que || null,
          dolor: op.dolor || null,
          propuesta: op.propuesta || null,
          mensaje: op.mensaje || null,
          puntaje: Math.min(5, Math.max(1, Math.round(Number(op.puntaje) || 3))),
          busqueda_id,
        }
      }),
    )
    const { error } = await ctx.db.from('oportunidades').insert(filas)
    if (error) throw new Error(error.message)
    await ctx.db.from('oportunidades_analisis').update({ estado: 'lista', error: null }).eq('id', id)
  } catch (e) {
    console.error(e)
    await ctx.db.from('oportunidades_analisis').update({ estado: 'error', error: e instanceof Error ? e.message : String(e) }).eq('id', id)
  }
}
