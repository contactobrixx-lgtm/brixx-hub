// "Ver" y "Empezar" de cada solución de la carpeta (las que no llevan demo web).
//   · verFlujo: Claude arma el flujo de la solución paso a paso para ESE cliente (qué pasa, quién hace qué, qué recibe).
//   · empezar: Claude arma el checklist de implementación (qué pedirle, accesos, configuración, prueba, entrega) y,
//     si la carpeta no tiene una próxima acción pendiente, deja la primera tarea como próxima acción.
// Las dos quedan guardadas en soluciones_trabajo (una fila por cliente y solución); se rehacen solo si se pide.
import { MODELO_RAPIDO, nombreCliente, pensarJSON, type Contexto, type Fila } from './comun.ts'

const T = { type: 'string' }
const objeto = (properties: Record<string, unknown>) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false })
const lista = (items: unknown) => ({ type: 'array', items })
const QUIEN = { type: 'string', enum: ['cliente', 'brixx', 'sistema', 'equipo'] }

const ESQUEMA_FLUJO = objeto({
  resumen: T,
  pasos: lista(objeto({ titulo: T, detalle: T, quien: QUIEN })),
  resultado: T,
})

const ESQUEMA_CHECKLIST = objeto({
  tareas: lista(objeto({ tarea: T, detalle: T, quien: QUIEN, plazo: T })),
})

const BASE = `Sos el socio de implementación de brixx, una agencia de IA y soluciones digitales de dos socios en Tucumán, \
Argentina. Español rioplatense, con voseo, frases cortas y concretas, sin markdown ni emoji. Basate en la carpeta del cliente: \
su rubro, sus objetivos, su equipo y sus herramientas. No inventes precios.`

const SISTEMA_FLUJO = `${BASE}

Armá el FLUJO de la solución que te paso, para explicárselo al socio y al cliente: cómo funciona en el día a día una vez \
implementada.
- resumen: una oración con qué resuelve para este cliente.
- pasos: 4 a 7 pasos en orden, de punta a punta (desde lo que dispara el flujo hasta el resultado). Cada uno: título corto \
(verbo + qué), detalle de una o dos oraciones con datos de su negocio, y quien lo hace: "cliente" (su cliente final o el \
dueño), "equipo" (sus vendedores o empleados), "sistema" (lo automático) o "brixx" (lo que hacemos nosotros, por ejemplo \
publicar o revisar métricas).
- resultado: una oración con lo que gana el negocio (medible si se puede).`

const SISTEMA_CHECKLIST = `${BASE}

El cliente aceptó la propuesta: armá el CHECKLIST para empezar a implementar la solución que te paso.
- tareas: 5 a 9 tareas en el orden en que se hacen: qué pedirle al cliente (accesos, material, datos, listas de precios), \
qué configurar, qué probar y cómo se entrega y se capacita. Cada una: tarea (verbo + qué, corta), detalle (una oración: \
cómo o para qué), quien ("cliente" si la tiene que hacer o mandar él, "brixx" si la hacemos nosotros, "equipo" si es de su \
equipo, "sistema" si es automática) y plazo corto ("Día 1", "Semana 1", "Antes de lanzar").
- Primero lo que destraba todo lo demás (lo que hay que pedirle al cliente). Seguridad: nunca pedir contraseñas; pedir \
acceso como administrador o un permiso acotado.`

export interface PasoFlujo { titulo: string; detalle: string; quien: string }
export interface TareaChecklist { tarea: string; detalle: string; quien: string; plazo: string; hecho: boolean }

async function contexto(ctx: Contexto, prospectoId: string, solucion: string, servicio: string | null) {
  const { data: p } = await ctx.db.from('prospectos').select('*').eq('id', prospectoId).maybeSingle()
  if (!p) throw new Error('No encontré la carpeta del cliente.')
  const cliente = nombreCliente(p as Fila)
  const carpeta = await ctx.hub.clientes({ texto: cliente, tipo: 'todos' })
  const pedido = `<solucion>${solucion}${servicio ? ` (servicio: ${servicio})` : ''}</solucion>
<cliente>${cliente}${p.rubro ? ` · ${p.rubro}` : ''}${p.industria ? ` · ${p.industria}` : ''}</cliente>
<carpeta>\n${carpeta}\n</carpeta>`
  return { p: p as Fila, pedido }
}

async function guardar(ctx: Contexto, prospectoId: string, solucion: string, servicio: string | null, cambios: Fila) {
  const { data, error } = await ctx.db
    .from('soluciones_trabajo')
    .upsert({ prospecto_id: prospectoId, solucion, servicio, ...cambios }, { onConflict: 'prospecto_id,solucion' })
    .select('*')
    .single()
  if (error) throw new Error(error.message)
  return data
}

/** El flujo paso a paso de una solución (lo guardado, salvo que se pida rehacerlo) */
export async function verFlujo(ctx: Contexto, prospectoId: string, solucion: string, servicio: string | null, rehacer = false) {
  if (!rehacer) {
    const { data } = await ctx.db.from('soluciones_trabajo').select('*').eq('prospecto_id', prospectoId).eq('solucion', solucion).maybeSingle()
    if (data?.flujo) return data
  }
  const { pedido } = await contexto(ctx, prospectoId, solucion, servicio)
  const flujo = await pensarJSON<{ resumen: string; pasos: PasoFlujo[]; resultado: string }>(ctx, {
    modelo: MODELO_RAPIDO,
    sistema: SISTEMA_FLUJO,
    pedido,
    esquema: ESQUEMA_FLUJO,
    maxTokens: 2500,
    timeoutMs: 60_000,
  })
  return guardar(ctx, prospectoId, solucion, servicio, { flujo, creado_por: ctx.socio })
}

/** El checklist de implementación (lo guardado, salvo que se pida rehacerlo) y la próxima acción de la carpeta */
export async function empezarSolucion(ctx: Contexto, prospectoId: string, solucion: string, servicio: string | null, rehacer = false) {
  if (!rehacer) {
    const { data } = await ctx.db.from('soluciones_trabajo').select('*').eq('prospecto_id', prospectoId).eq('solucion', solucion).maybeSingle()
    if (Array.isArray(data?.checklist) && data.checklist.length) return data
  }
  const { p, pedido } = await contexto(ctx, prospectoId, solucion, servicio)
  const r = await pensarJSON<{ tareas: Omit<TareaChecklist, 'hecho'>[] }>(ctx, {
    modelo: MODELO_RAPIDO,
    sistema: SISTEMA_CHECKLIST,
    pedido,
    esquema: ESQUEMA_CHECKLIST,
    maxTokens: 2500,
    timeoutMs: 60_000,
  })
  const checklist: TareaChecklist[] = (r.tareas ?? []).slice(0, 12).map((t) => ({ ...t, hecho: false }))
  const fila = await guardar(ctx, prospectoId, solucion, servicio, { checklist, creado_por: ctx.socio })
  // Si la carpeta no tiene nada pendiente, la primera tarea pasa a ser su próxima acción (no pisa una pendiente)
  const pendiente = (p.proxima_accion as string | null)?.trim() && !p.proxima_accion_hecha
  if (!pendiente && checklist[0]) {
    const nombreServicio = servicio || solucion.split(/[,:.(]/)[0].trim()
    await ctx.db.from('prospectos').update({ proxima_accion: `${checklist[0].tarea} (${nombreServicio})`, fecha_proxima_accion: null }).eq('id', prospectoId)
  }
  return fila
}
