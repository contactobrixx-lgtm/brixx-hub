// Síntesis por cliente (lo de arriba de la carpeta en la sección Clientes): Claude junta todo lo que
// se sabe de un cliente o prospecto (intervenciones, audios, reuniones grabadas, cotizaciones, notas)
// y lo baja a sus objetivos, las soluciones que le proponemos y qué hacer ahora.
// Se guarda en prospectos.sintesis. Mantener ESQUEMA_SINTESIS en sincronía con `Sintesis` en src/types/db.ts.
import Anthropic from 'npm:@anthropic-ai/sdk@1.8.0'
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { MODELO } from './analisis.ts'

const texto = { type: 'string' }
const textoONull = { anyOf: [{ type: 'string' }, { type: 'null' }] }
const lista = (items: unknown) => ({ type: 'array', items })
const objeto = (properties: Record<string, unknown>) => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
})

/** Tipo de cliente (0096), según de dónde sale su plata. Mantener en sincronía con TIPOS_CLIENTE en src/types/db.ts. */
/** Marca del texto de una intervención con las respuestas de un socio a "Falta saber" (= MARCA_RESPUESTAS del hub). */
export const MARCA_RESPUESTAS = '[Respuestas a Falta saber]'

export const TIPOS_CLIENTE = ['comercio', 'creador', 'infoproductor', 'profesional'] as const
export type TipoCliente = (typeof TIPOS_CLIENTE)[number]
export const tipoValido = (t: unknown): TipoCliente | null => ((TIPOS_CLIENTE as readonly string[]).includes(String(t)) ? (t as TipoCliente) : null)
export const REGLA_TIPOS = `Tipo de cliente, UNO solo, según de dónde sale su plata:
  - comercio: comercios y organizaciones: un negocio con marca propia, local o equipo (gastronomía, retail, e-commerce, \
inmobiliarias, clínicas, instituciones); vende productos o servicios a través del negocio.
  - creador: creadores de contenido: su marca es la audiencia y viven de canjes, publicidad y colaboraciones con marcas.
  - infoproductor: venden lo que saben empaquetado (cursos, ebooks, mentorías grupales, membresías) por Hotmart o Mercado Pago.
  - profesional: la marca es la persona y vende su tiempo (médicos, abogados, contadores, arquitectos, coaches y entrenadores \
uno a uno): turnos, consultas, honorarios.
  Casos dudosos: si la marca es el nombre de la persona, profesional; si hay equipo y marca propia (clínica, estudio con \
socios), comercio. Si ya vende su propio curso, ebook o membresía, infoproductor aunque tenga mucha audiencia. Coach o \
entrenador uno a uno, profesional; con un programa grabado, infoproductor.`

export const ESQUEMA_SINTESIS = objeto({
  descripcion: texto,
  tipo_cliente: texto,
  situacion: texto,
  objetivos: lista(texto),
  soluciones: lista(objeto({ solucion: texto, servicio_id: textoONull, servicio: texto })),
  hacer_ahora: lista(objeto({ accion: texto, fecha: textoONull })),
  falta_saber: lista(texto),
  etapas_con_precio: { type: 'integer' },
})

const SISTEMA = `Sos el socio comercial de brixx, una agencia de IA y soluciones digitales de dos socios en Argentina. \
Te paso todo lo que hay de un cliente o cliente potencial: sus datos, notas, cotizaciones y los análisis de sus intervenciones, \
audios y reuniones. Los socios tienen demasiada información suelta: tu trabajo es dejar la carpeta del cliente clara y accionable. \
Sé muy concreto, frases cortas, y no repitas la misma idea en dos campos.

Qué devolver (español rioplatense, con voseo, sin markdown):
- descripcion: en UNA oración corta (máx. ~120 caracteres), qué es la empresa: qué hace o vende, a quién y dónde \
("Distribuidora de accesorios para celulares en Tucumán, para técnicos, mayoristas y consumidor final"). Sin objetivos, \
problemas ni lo que le proponemos. Si <carpeta_actual> ya la tiene y sigue siendo cierta, dejala igual.
- tipo_cliente: "comercio", "creador", "infoproductor" o "profesional". ${REGLA_TIPOS}
- situacion: en UNA oración, en qué punto estamos con él (qué pasó último y qué está pendiente de quién).
- objetivos: de 1 a 4 objetivos del cliente (el resultado que busca para su negocio, no el servicio), cortos.
- soluciones: de 1 a 8 soluciones digitales que brixx le propone según esos objetivos, una por servicio. En "servicio" el servicio \
del catálogo que la resuelve y en servicio_id su "id" exacto (null si no está en el catálogo). SIEMPRE como un plan por etapas: \
cada solución empieza con "Etapa N: " y van en orden de etapa (dos servicios de la misma etapa llevan el mismo número; si es \
un solo servicio, "Etapa 1: "). Las etapas se ordenan por URGENCIA DEL CLIENTE (regla fija): la etapa 1 resuelve su dolor más urgente hoy, \
la 2 el que le sigue, y así; lo que no le urge (automatizar, sistemas, bots) va después, aunque sea lo más grande. Por \
ejemplo, en Nueve Accesorios lo urgente es (1) que no tienen exposición en redes → herramientas de contenido + perfil de \
Google Maps, y (2) que no tienen vidriera digital para mayoristas y minoristas y cotizar les lleva tiempo → catálogo \
digital con cotizador automático; recién después campañas, CRM, bot y sistema. La urgencia sale de lo que el cliente dice \
que le duele o le hace perder ventas hoy, no de lo que a nosotros nos conviene vender. \
Los servicios que se alimentan entre sí van en la misma etapa, el que recibe después del que alimenta (por ejemplo, el CRM de \
quienes cotizaron va en la etapa del catálogo o cotizador que genera esas cotizaciones, no en la siguiente); cada etapa \
tiene que funcionar sola y dejar armado lo que usa la próxima. Hosting, soporte y mantenimiento NO son una \
solución ni una etapa (es el abono de las webapps que quedan en línea): no los pongas en soluciones. Si \
<carpeta_actual> ya tiene las etapas, respetá su número y su orden: los socios las reordenan a mano. Si ya tiene una \
cotización aceptada, enfocate en lo que sigue (mantenimiento, ampliaciones). No inventes precios.
- etapas_con_precio: cuántas etapas, desde la 1, llevan precio en la propuesta (1 o 2). Las demás van "A definir": no se le \
muestran todos los precios de una vez para no abrumarlo; los de las siguientes etapas aparecen recién cuando las primeras \
se completan y quiere seguir. 1 si el cliente quiere ir de a poco, por etapas progresivas, o arrancar con algo chico \
(por ejemplo, Hernán); 2 si quiere avanzar más rápido o las dos primeras etapas van juntas. Si <carpeta_actual> ya lo \
dice, mantenelo salvo que lo nuevo lo cambie. Si hay una sola etapa, 1.
- hacer_ahora: de 1 a 4 TAREAS concretas para los socios (lo que tenemos que HACER nosotros: mandar, armar, llamar, \
revisar), la más urgente primero. Verbo al principio ("Mandarle…", "Armar…"). "fecha" AAAA-MM-DD si hay un plazo claro \
(resolvé "el viernes" respecto de hoy), si no null. Es un checklist: cada tarea, una sola cosa que se puede tildar.
- falta_saber: hasta 4 PREGUNTAS cortas que todavía no sabemos y destraban la venta o el proyecto (datos del cliente, \
decisiones suyas). Lista vacía si no falta nada.
- Las dos secciones NO se repiten: una pregunta va solo en falta_saber, nunca también como tarea. Si hay que llamarlo o \
escribirle para preguntar, la tarea dice "Llamarlo para resolver lo de Falta saber" (sin repetir las preguntas). Un tema \
que es a la vez duda y tarea va en un solo lugar: si depende de lo que decida el cliente, en falta_saber; si depende de nosotros, en hacer_ahora.
- En <carpeta_actual>, las tareas marcadas [hecha] ya se hicieron: no las vuelvas a poner. Las que siguen pendientes \
mantenelas con el MISMO texto (los socios les tildan y les anotan cosas), salvo que lo nuevo las cambie o resuelva; \
las [agregada por un socio] mantenelas siempre igual mientras estén pendientes. Lo que diga una [nota: …] es información de los socios.

Cómo fusionar (la carpeta se rearma con cada intervención nueva; lo nuevo se SUMA, no tapa lo anterior):
- <carpeta_actual> es lo que ya sabíamos del cliente. Mantené de ahí y de las intervenciones viejas todo lo que siga vigente \
(objetivos, soluciones, dudas), aunque la intervención nueva no lo mencione.
- La información nueva completa, precisa o reemplaza: si algo se contradice, gana lo más reciente.
- Sacá solo lo que ya no aplica: lo que se resolvió, se hizo, se descartó o se contestó (por ejemplo, una pregunta de \
falta_saber que la intervención nueva responde).
- Juntá lo repetido en un solo ítem, con lo mejor de cada versión.
- Cada solución, corta: no repitas lo que ya se entiende por otra frase de la misma solución ni lo que es una tarea de hacer_ahora \
(por ejemplo, con "nombre provisorio" no hace falta agregar "en paralelo, 3 nombres alternativos").
- "Respuestas del socio a Falta saber" son datos ciertos que cargó un socio: sacá de falta_saber cada pregunta respondida (aunque la respuesta sea provisoria, como "por ahora usamos X": \
nunca la repitas con el mismo texto; si de verdad queda algo por saber, preguntá solo eso con otras palabras), \
si una es una "Corrección", reemplaza a la respuesta anterior a esa pregunta (vale la corrección); usá las respuestas para actualizar situación, objetivos, soluciones, etapas y tareas, y sumá a falta_saber una pregunta \
nueva solo si una respuesta abre una duda real (por ejemplo, "vendemos en todo el norte" → "¿Quién instala fuera de Tucumán?").

Reglas: basate solo en el material. Si hay muy poca información, decilo en situacion y poné en hacer_ahora cómo conseguirla.`

type SintesisGuardada = {
  descripcion?: string
  situacion?: string
  objetivos?: string[]
  soluciones?: { solucion: string; servicio?: string }[]
  hacer_ahora?: Tarea[]
  falta_saber?: string[]
  etapas_con_precio?: number
}

/** Una tarea de "Hacé ahora" (checklist): `hecho`, `nota` y `propia` los ponen los socios desde la carpeta */
type Tarea = { accion: string; fecha?: string | null; hecho?: boolean; nota?: string; propia?: boolean }

/** La carpeta ya armada, en texto, para que lo nuevo se fusione con lo que ya sabíamos. */
export function sintesisComoTexto(s: unknown): string {
  const x = (s ?? null) as SintesisGuardada | null
  if (!x || typeof x !== 'object') return ''
  return [
    x.descripcion ? `Qué es la empresa: ${x.descripcion}` : '',
    x.situacion ? `Situación: ${x.situacion}` : '',
    x.objetivos?.length ? `Objetivos: ${x.objetivos.join('; ')}` : '',
    x.soluciones?.length ? `Soluciones propuestas: ${x.soluciones.map((y) => `${y.solucion}${y.servicio ? ` (${y.servicio})` : ''}`).join('; ')}` : '',
    x.hacer_ahora?.length
      ? `Hacé ahora: ${x.hacer_ahora
          .map(
            (y) =>
              y.accion +
              (y.fecha ? ` (${y.fecha})` : '') +
              (y.hecho ? ' [hecha]' : '') +
              (y.propia ? ' [agregada por un socio]' : '') +
              (y.nota?.trim() ? ` [nota: ${y.nota.trim()}]` : ''),
          )
          .join('; ')}`
      : '',
    x.falta_saber?.length ? `Faltaba saber: ${x.falta_saber.join('; ')}` : '',
    x.etapas_con_precio ? `Etapas con precio en la propuesta: ${x.etapas_con_precio}` : '',
  ]
    .filter(Boolean)
    .join('\n')
}

export interface ResultadoSintesis {
  sintesis: unknown
  modelo: string
}

const fechaAR = (iso: string) => new Date(iso).toLocaleDateString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' })
const hoyAR = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Argentina/Buenos_Aires' })

/** Junta todo lo del cliente en un texto para Claude (exportada para tests). */
export async function armarMaterial(db: SupabaseClient, prospectoId: string): Promise<{ material: string; hay: boolean }> {
  const { data: p, error } = await db.from('prospectos').select('*').eq('id', prospectoId).maybeSingle()
  if (error) throw new Error(error.message)
  if (!p) throw new Error('No existe el cliente.')

  const [{ data: reuniones }, { data: cotizaciones }, { data: servicios }] = await Promise.all([
    db.from('reuniones').select('id, titulo, inicio, notas').eq('prospecto_id', prospectoId).order('inicio'),
    db
      .from('cotizaciones')
      .select(
        'numero, titulo, estado, fecha, descuento_pct, precio_acordado, moneda_acordado, moneda, cotizacion_items(descripcion, cantidad, precio_implementacion, precio_mensual, opcional)',
      )
      .eq('prospecto_id', prospectoId)
      .order('fecha'),
    db.from('servicios').select('id, nombre, descripcion, precio_implementacion, precio_mensual').eq('activo', true).order('orden'),
  ])
  const idsReuniones = (reuniones ?? []).map((r) => r.id as string)
  let q = db.from('grabaciones').select('titulo, origen, created_at, analisis, estado, texto_original').eq('estado', 'lista')
  q = idsReuniones.length ? q.or(`prospecto_id.eq.${prospectoId},reunion_id.in.(${idsReuniones.join(',')})`) : q.eq('prospecto_id', prospectoId)
  const { data: grabaciones } = await q.order('created_at')

  type A = {
    tipo?: string
    en_una_linea?: string
    dolores?: string[]
    cuellos_de_botella?: string[]
    soluciones?: { solucion: string; servicio: string }[]
    falta_saber?: string[]
    lo_que_quiere?: string
    resumen?: string
    puntos_clave?: { titulo: string; detalle: string; tipo: string }[]
    decisiones?: string[]
    proximos_pasos?: { accion: string; fecha: string | null }[]
    preguntas_pendientes?: string[]
  }
  const bloquesGrab = (grabaciones ?? [])
    .filter((g) => g.analisis)
    .slice(-12) // las más recientes alcanzan
    .map((g) => {
      const a = g.analisis as A
      const tipo = g.origen === 'audio' ? 'Audio' : g.origen === 'texto' ? 'Texto (chat o notas)' : 'Reunión grabada'
      return [
        `### ${tipo} del ${fechaAR(g.created_at as string)}: "${g.titulo}"`,
        a.en_una_linea ? `Quiere: ${a.en_una_linea}` : '',
        a.dolores?.length ? `Dolores: ${a.dolores.join('; ')}` : '',
        a.cuellos_de_botella?.length ? `Cuellos de botella: ${a.cuellos_de_botella.join('; ')}` : '',
        a.soluciones?.length ? `Soluciones pensadas: ${a.soluciones.map((x) => `${x.solucion} (${x.servicio})`).join('; ')}` : '',
        a.falta_saber?.length ? `Faltaba saber: ${a.falta_saber.join('; ')}` : '',
        a.lo_que_quiere ? `Quería: ${a.lo_que_quiere}` : '',
        a.resumen ? `Resumen: ${a.resumen}` : '',
        a.puntos_clave?.length ? `Puntos: ${a.puntos_clave.map((x) => `[${x.tipo}] ${x.titulo}: ${x.detalle}`).join(' | ')}` : '',
        a.decisiones?.length ? `Decisiones: ${a.decisiones.join('; ')}` : '',
        a.proximos_pasos?.length ? `Pasos: ${a.proximos_pasos.map((x) => x.accion + (x.fecha ? ` (${x.fecha})` : '')).join('; ')}` : '',
        a.preguntas_pendientes?.length ? `Preguntas: ${a.preguntas_pendientes.join('; ')}` : '',
        // Las respuestas de un socio a "Falta saber" van textuales: son datos ciertos y sacan esas preguntas
        String(g.texto_original ?? '').startsWith(MARCA_RESPUESTAS)
          ? `Respuestas del socio a Falta saber (datos ciertos):\n${String(g.texto_original).slice(MARCA_RESPUESTAS.length).trim().slice(0, 4000)}`
          : '',
      ]
        .filter(Boolean)
        .join('\n')
    })

  type Item = { descripcion: string; cantidad: number; precio_implementacion: number; precio_mensual: number; opcional?: boolean }
  const bloquesCot = (cotizaciones ?? []).map((c) => {
    const items = ((c.cotizacion_items ?? []) as Item[]).filter((i) => !i.opcional) // los opcionales no suman
    const impl = items.reduce((t, i) => t + Number(i.precio_implementacion) * Number(i.cantidad), 0) * (1 - Number(c.descuento_pct ?? 0) / 100)
    const mes = items.reduce((t, i) => t + Number(i.precio_mensual) * Number(i.cantidad), 0)
    const acordado = c.precio_acordado != null ? ` (precio acordado: ${c.moneda_acordado ?? c.moneda} ${Math.round(Number(c.precio_acordado))})` : ''
    return `- #${c.numero} "${c.titulo}" (${c.estado}, ${c.fecha}): ${items.map((i) => i.descripcion).join('; ')} — implementación ${c.moneda} ${Math.round(impl)}${acordado}, abono ${c.moneda} ${Math.round(mes)}/mes`
  })

  const material = `<hoy>${hoyAR()}</hoy>

<cliente>
Nombre: ${p.empresa ? `${p.empresa} (contacto: ${p.nombre})` : p.nombre}
Rubro: ${p.rubro ?? 'sin dato'} · Industria: ${p.industria ?? 'sin dato'}
Tipo de cliente: ${p.tipo_cliente ? `${p.tipo_cliente}${p.tipo_cliente_manual ? ' (lo eligió un socio: respetalo)' : ''}` : 'sin dato'}
Etapa en el pipeline: ${p.etapa}
Instagram: ${p.instagram ?? 'sin dato'} · Web: ${p.web ?? 'sin dato'}
Próxima acción cargada: ${p.proxima_accion ? `${p.proxima_accion}${p.fecha_proxima_accion ? ` (${p.fecha_proxima_accion})` : ''}` : 'ninguna'}
Notas: ${p.notas ?? 'sin notas'}
</cliente>

<carpeta_actual${p.sintesis_at ? ` armada="${fechaAR(p.sintesis_at as string)}"` : ''}>
${sintesisComoTexto(p.sintesis) || '(todavía no hay carpeta armada)'}
</carpeta_actual>

<reuniones_agendadas>
${(reuniones ?? []).map((r) => `- ${fechaAR(r.inicio as string)}: ${r.titulo}${r.notas ? ` — ${r.notas}` : ''}`).join('\n') || '(ninguna)'}
</reuniones_agendadas>

<cotizaciones>
${bloquesCot.join('\n') || '(ninguna)'}
</cotizaciones>

<audios_y_reuniones_analizados>
${bloquesGrab.join('\n\n') || '(ninguno)'}
</audios_y_reuniones_analizados>

<catalogo_de_servicios>
${(servicios ?? []).map((s) => `- id: ${s.id} | ${s.nombre}${s.descripcion ? ` — ${s.descripcion}` : ''} | USD ${Number(s.precio_implementacion)} + USD ${Number(s.precio_mensual)}/mes`).join('\n') || '(vacío)'}
</catalogo_de_servicios>`

  return { material, hay: bloquesGrab.length > 0 || bloquesCot.length > 0 || Boolean(p.notas) }
}

export async function sintetizar(db: SupabaseClient, prospectoId: string): Promise<ResultadoSintesis> {
  const { material } = await armarMaterial(db, prospectoId)
  const client = new Anthropic() // lee ANTHROPIC_API_KEY
  const response = await client.beta.messages.create({
    model: MODELO,
    max_tokens: 8000,
    // Si el modelo rechaza el pedido, la API lo reintenta sola con un modelo de respaldo.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'medium', format: { type: 'json_schema', schema: ESQUEMA_SINTESIS } },
    system: SISTEMA,
    messages: [{ role: 'user', content: material }],
  })
  if (response.stop_reason === 'refusal') throw new Error('Claude no pudo armar el resumen de este cliente (rechazo de seguridad).')
  if (response.stop_reason === 'max_tokens') throw new Error('El resumen del cliente quedó incompleto.')
  const bloque = response.content.find((b) => b.type === 'text')
  if (!bloque || bloque.type !== 'text') throw new Error('Claude no devolvió texto.')
  return { sintesis: JSON.parse(bloque.text), modelo: response.model }
}

const comparable = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

/**
 * El checklist de "Hacé ahora" sobrevive al rearmar la carpeta: a cada tarea nueva que es la misma que una anterior
 * le pasa su tilde y su nota; las que agregó un socio y siguen pendientes se mantienen aunque Claude no las repita.
 */
export function conservarChecklist(anterior: unknown, nueva: { hacer_ahora?: Tarea[] }) {
  const previas = (((anterior ?? {}) as SintesisGuardada).hacer_ahora ?? []).filter((t) => t && typeof t.accion === 'string')
  const porTexto = new Map(previas.map((t) => [comparable(t.accion), t]))
  const tareas: Tarea[] = (nueva.hacer_ahora ?? []).map((t) => {
    const p = porTexto.get(comparable(t.accion))
    return p ? { ...t, hecho: Boolean(p.hecho), nota: p.nota ?? '', propia: Boolean(p.propia) } : { ...t, hecho: false, nota: '' }
  })
  const estan = new Set(tareas.map((t) => comparable(t.accion)))
  for (const p of previas) if (p.propia && !p.hecho && !estan.has(comparable(p.accion))) tareas.push({ ...p })
  nueva.hacer_ahora = tareas
  return nueva
}

/**
 * El costo de cada solución sobrevive al rearmar la carpeta: pasa a la solución con el mismo texto (sin "Etapa N:")
 * o, si no, a la única con el mismo servicio del catálogo. Las que quedan sin costo las estima el hub al abrir la carpeta.
 */
export function conservarPrecios(anterior: unknown, nueva: { soluciones?: { solucion: string; servicio_id?: string | null; precio?: unknown }[] }) {
  type S = { solucion: string; servicio_id?: string | null; precio?: unknown }
  const previas = (((anterior ?? {}) as { soluciones?: S[] }).soluciones ?? []).filter((s) => s && s.precio && typeof s.solucion === 'string')
  if (!previas.length) return nueva
  const sinEtapa = (t: string) => comparable(t.replace(/^\s*etapa\s*\d+\s*(\([^)]*\))?\s*[:.\-–—]\s*/i, ''))
  const porTexto = new Map(previas.map((s) => [sinEtapa(s.solucion), s.precio]))
  const porServicio = new Map<string, unknown>()
  for (const s of previas)
    if (s.servicio_id) porServicio.set(s.servicio_id, previas.filter((x) => x.servicio_id === s.servicio_id).length === 1 ? s.precio : undefined)
  nueva.soluciones = (nueva.soluciones ?? []).map((s) => {
    const precio = porTexto.get(sinEtapa(s.solucion)) ?? (s.servicio_id ? porServicio.get(s.servicio_id) : undefined)
    return precio ? { ...s, precio } : s
  })
  return nueva
}

/** Arma la síntesis y la guarda en el prospecto. */
export async function sintetizarYGuardar(db: SupabaseClient, prospectoId: string) {
  const { data: previa } = await db.from('prospectos').select('sintesis, descripcion, tipo_cliente_manual').eq('id', prospectoId).maybeSingle()
  const { sintesis } = await sintetizar(db, prospectoId)
  conservarChecklist(previa?.sintesis, sintesis as { hacer_ahora?: Tarea[] })
  conservarPrecios(previa?.sintesis, sintesis as { soluciones?: { solucion: string; servicio_id?: string | null }[] })
  // Etapas con precio en la propuesta: 1 o 2 (las demás, "A definir")
  const x = sintesis as { etapas_con_precio?: number }
  x.etapas_con_precio = Number(x.etapas_con_precio) === 1 ? 1 : 2
  // La descripción de la empresa: la de la síntesis pasa a la carpeta si está vacía o si nadie la cambió a mano
  const nueva = String((sintesis as { descripcion?: string }).descripcion ?? '')
    .trim()
    .slice(0, 240)
  const actual = String(previa?.descripcion ?? '').trim()
  const anteriorAuto = String((previa?.sintesis as { descripcion?: string } | null)?.descripcion ?? '').trim()
  const descripcion = nueva && (!actual || actual === anteriorAuto) ? { descripcion: nueva } : {}
  // El tipo de cliente (0096): solo si ningún socio lo eligió a mano
  const tipo = tipoValido((sintesis as { tipo_cliente?: string }).tipo_cliente)
  const tipoCliente = tipo && !previa?.tipo_cliente_manual ? { tipo_cliente: tipo } : {}
  const { error } = await db
    .from('prospectos')
    .update({ sintesis, sintesis_at: new Date().toISOString(), ...descripcion, ...tipoCliente })
    .eq('id', prospectoId)
  if (error) throw new Error(`No se pudo guardar el resumen: ${error.message}`)
  return sintesis
}
