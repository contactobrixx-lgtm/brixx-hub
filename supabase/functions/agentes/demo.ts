// Demo armada por Claude desde una solución de la carpeta del cliente ("Armar demo").
// Claude escribe solo el CONTENIDO (idioma, marca, colores, portada, mapa, reservas, catálogo, pasos y
// preguntas) con un esquema fijo; el hub lo dibuja con su diseño en /d/<token> (DemoArmada.tsx).
// Así sale en ~1 minuto y siempre prolija. Al terminar crea la ficha en Demos web ("en desarrollo").
// Mantener ESQUEMA_DEMO en sincronía con `ContenidoDemo` en src/types/db.ts.
import { nombreCliente, pensarJSON, type Contexto, type Fila } from './comun.ts'

const T = { type: 'string' }
const N = { type: 'number' }
const lista = (items: unknown) => ({ type: 'array', items })
const objeto = (properties: Record<string, unknown>) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false })
const oNulo = (x: unknown) => ({ anyOf: [x, { type: 'null' }] })

/** Las etiquetas de la interfaz, en el idioma de la demo */
const TEXTOS = [
  'reservar', 'ver_mapa', 'elegir_dia', 'cuanto_tiempo', 'a_que_hora', 'ocupado', 'personas', 'extras', 'continuar',
  'atras', 'metodo_pago', 'pagar', 'procesando', 'confirmado', 'que_sigue', 'nueva_reserva', 'total', 'aviso_demo',
  'como_llegar', 'abrir_maps', 'ahora', 'proximo', 'pronto', 'hora', 'horas', 'hasta', 'tu_reserva', 'por_persona',
  'consultar', 'tarjeta', 'numero_tarjeta', 'vencimiento', 'telefono',
] as const

export const ESQUEMA_DEMO = objeto({
  idioma: T,
  titulo: T,
  marca: objeto({ nombre: T, eslogan: T }),
  paleta: objeto({ primario: T, acento: T, fondo: T, texto: T }),
  estilo: { type: 'string', enum: ['montana', 'mar', 'ciudad', 'calido', 'natural', 'minimal'] },
  hero: objeto({ titulo: T, subtitulo: T, pastillas: lista(T), boton_principal: T, boton_secundario: T }),
  textos: objeto(Object.fromEntries(TEXTOS.map((k) => [k, T]))),
  mapa: oNulo(
    objeto({
      titulo: T,
      texto: T,
      lugares: lista(
        objeto({ nombre: T, detalle: T, lat: N, lng: N, estado: { type: 'string', enum: ['ahora', 'proximo', 'pronto'] }, fechas: T, como_llegar: T }),
      ),
    }),
  ),
  reservas: oNulo(
    objeto({
      titulo: T,
      texto: T,
      duraciones: lista({ type: 'integer' }),
      desde: { type: 'integer' },
      hasta: { type: 'integer' },
      preparacion: oNulo(objeto({ etiqueta: T, explicacion: T })),
      precio: N,
      moneda: T,
      precio_por: { type: 'string', enum: ['grupo', 'persona'] },
      capacidad: { type: 'integer' },
      extras: lista(objeto({ nombre: T, detalle: T, precio: N, por_persona: { type: 'boolean' } })),
      metodos_pago: lista(T),
      despues: lista(T),
      mensaje_whatsapp: T,
    }),
  ),
  catalogo: oNulo(objeto({ titulo: T, texto: T, moneda: T, categorias: lista(objeto({ nombre: T, items: lista(objeto({ nombre: T, descripcion: T, precio: oNulo(N) })) })) })),
  pasos: objeto({ titulo: T, items: lista(objeto({ titulo: T, texto: T })) }),
  preguntas: objeto({ titulo: T, items: lista(objeto({ pregunta: T, respuesta: T })) }),
  contacto: objeto({ titulo: T, texto: T, boton: T }),
})

const SISTEMA = `Sos el diseñador de demos de brixx, una agencia de IA y soluciones digitales. Armás el CONTENIDO de una demo web \
para mostrarle a un cliente cómo se vería la solución que le proponemos, como si ya estuviera funcionando. El hub la dibuja con \
un diseño fijo y prolijo: vos solo completás los datos del esquema. La va a ver el cliente (el dueño del negocio) y la tiene que \
sentir SUYA: su marca, su rubro, sus lugares, sus clientes.

Reglas:
- idioma: el de los clientes finales del negocio (código de 2 letras: "es", "it", "en", "pt", "de"…). Si el negocio está en \
Argentina, español rioplatense con voseo; si está en Italia, italiano; si no está claro, el del cliente. TODOS los textos, \
incluidas las etiquetas de "textos", van en ese idioma.
- titulo: el nombre corto de la demo para el hub, en español (por ejemplo "Sauna Valli · Mapa y reservas por hora").
- marca: el nombre del negocio si lo hay; si no, uno corto y creíble con el apellido o el lugar. eslogan breve.
- paleta: 4 colores hex (#rrggbb) que le queden al rubro y al lugar. "fondo" claro, "texto" oscuro con buen contraste, \
"primario" para títulos y fondos fuertes, "acento" para los botones (contraste con texto blanco).
- estilo: el fondo dibujado de la portada (montana, mar, ciudad, calido, natural, minimal).
- hero: título que venda el resultado (no la tecnología), subtítulo de 1 o 2 oraciones, 3 pastillas cortas con emoji.
- Módulos: completá SOLO los que muestran la solución; el resto en null.
  · mapa: si el negocio tiene uno o varios lugares (o se mueve). 2 a 4 lugares con lat/lng reales y precisos de lugares que \
existan, estado ahora/proximo/pronto, fechas o horario y cómo llegar.
  · reservas: si se toman turnos u horas. desde/hasta = primera hora de inicio y hora de cierre (0-24). duraciones en horas \
(por ejemplo [1, 2, 3]). preparacion: si antes del primer turno hace falta algo (calentar, limpiar), con su etiqueta corta; si \
no, null. precio realista para el lugar, moneda (EUR, USD, ARS…), capacidad, 2 o 3 extras, métodos de pago que use o le \
convengan, "despues": 3 cosas que pasan después de pagar (confirmación, recordatorio, acceso) y el WhatsApp de confirmación.
  · catalogo: si vende productos o servicios con precio (carta, menú, tratamientos). 2 a 4 categorías con 3 a 5 ítems, moneda (ARS, EUR, USD…).
- pasos: 3 o 4 pasos de cómo funciona para su cliente final. preguntas: 3 o 4 preguntas frecuentes reales del rubro.
- contacto: invitación a escribir, con el texto del botón.
- textos.aviso_demo: "Demo preparada por brixx · datos de ejemplo · sin pagos reales" en el idioma de la demo.
- Basate en la carpeta del cliente. Lo que no se sepa (precios, lugares exactos, horarios), inventalo creíble: es una demo y \
el aviso lo aclara. Nunca pongas datos de contacto reales del cliente.`

interface Salida {
  titulo: string
  marca: { nombre: string }
  hero: { subtitulo: string }
  [k: string]: unknown
}

/** Arma la demo de la fila `id` (ya creada en estado "armando") y su ficha. */
export async function armarDemo(ctx: Contexto, id: string): Promise<void> {
  const { data: d } = await ctx.db.from('demos_armadas').select('*, prospectos(*)').eq('id', id).maybeSingle()
  if (!d) return
  const fallar = (e: unknown) =>
    ctx.db.from('demos_armadas').update({ estado: 'error', error: e instanceof Error ? e.message : String(e) }).eq('id', id)
  try {
    const p = d.prospectos as Fila
    const cliente = nombreCliente(p)
    const [carpeta, grabaciones] = await Promise.all([
      ctx.hub.clientes({ texto: cliente, tipo: 'todos' }),
      ctx.hub.buscarGrabaciones({ cliente, limite: 5 }),
    ])
    const r = await pensarJSON<Salida>(ctx, {
      esquema: ESQUEMA_DEMO,
      timeoutMs: 130_000,
      maxTokens: 9000,
      sistema: SISTEMA,
      pedido: `<solucion_a_mostrar>${d.solucion}${d.servicio ? ` (servicio: ${d.servicio})` : ''}</solucion_a_mostrar>
<cliente>${cliente}${p.rubro ? ` · ${p.rubro}` : ''}${p.industria ? ` · ${p.industria}` : ''}</cliente>
<carpeta>\n${carpeta}\n</carpeta>
<intervenciones_y_reuniones>\n${grabaciones}\n</intervenciones_y_reuniones>`,
    })
    const titulo = String(r.titulo || `${cliente} · demo`).slice(0, 120)
    const { data: ficha } = await ctx.db
      .from('fichas')
      .insert({
        seccion: 'demo',
        nombre: titulo,
        cliente: (p.empresa as string) || (p.nombre as string),
        categoria: 'Demo armada',
        descripcion: `${r.hero?.subtitulo ?? ''} Armada con Claude desde la solución: ${d.solucion}. Datos de ejemplo.`.trim().slice(0, 500),
        url: `/d/${d.token_publico}`,
        modo_apertura: 'iframe',
        estado: 'en_desarrollo',
        etiquetas: ['demo', 'claude'],
      })
      .select('id')
      .maybeSingle()
    const up = await ctx.db
      .from('demos_armadas')
      .update({ estado: 'lista', contenido: r, titulo, ficha_id: ficha?.id ?? null, error: null })
      .eq('id', id)
    if (up.error) throw new Error(up.error.message)
  } catch (e) {
    console.error('armarDemo', e)
    await fallar(e)
  }
}
