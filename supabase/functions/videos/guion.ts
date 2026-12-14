// Guion del video explicativo: Claude lo arma a partir de lo que sabemos del cliente (su carpeta y la
// intervención o reunión de la que sale el video). Mantener ESQUEMA_GUION en sincronía con `GuionVideo`
// en src/types/db.ts y con el dibujo de cada tipo de escena en src/features/videos/lienzo.ts.
import Anthropic from 'npm:@anthropic-ai/sdk@1.8.0'
import { MODELO } from '../grabaciones/analisis.ts'
import { EJEMPLO_INTERNO, EJEMPLOS_GUION } from './ejemplos.ts'

const texto = { type: 'string' }
// Sin uniones con null: con muchas, Anthropic rechaza el esquema ("compiled grammar is too large").
// Lo que no aplica va como "" (o el tablero con nombre vacío) y `normalizar()` lo pasa a null. Los estados de turnos, casos
// y mensajes van como texto con la lista en la descripción (menos enums = gramática más chica) y se validan después.
const textoONull = { type: 'string', description: 'Vacío ("") si no aplica.' }
const lista = (items: unknown) => ({ type: 'array', items })
const uno = (opciones: readonly string[]) => ({ type: 'string', description: `Uno de: ${opciones.join(', ')}.` })
const DE_MENSAJE = ['cliente', 'bot', 'persona', 'aviso'] as const
const ESTADOS_CASO = ['listo', 'pendiente', 'urgente'] as const
const objeto = (properties: Record<string, unknown>) => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
})

export const TIPOS_ESCENA = ['apertura', 'chat', 'agenda', 'migracion', 'dashboard', 'flujo', 'panel', 'pasos', 'beneficios', 'cierre'] as const
const ESTADOS_TURNO = ['confirmado', 'pendiente', 'libre', 'reprogramado', 'bloqueado'] as const

export const ESQUEMA_GUION = objeto({
  titulo: texto,
  cliente: texto,
  etiqueta: texto,
  escenas: lista(
    objeto({
      tipo: { type: 'string', enum: [...TIPOS_ESCENA] },
      narracion: texto,
      titulo: textoONull,
      subtitulo: textoONull,
      seccion: textoONull,
      contacto: textoONull,
      vista: { type: 'string', enum: ['cliente_final', 'equipo'] },
      mensajes: lista(objeto({ de: uno(DE_MENSAJE), texto })),
      por_dentro: lista(objeto({ titulo: texto, detalle: texto })),
      items: lista(objeto({ titulo: texto, detalle: texto })),
      columnas: lista(objeto({ nombre: texto, turnos: lista(objeto({ hora: texto, paciente: textoONull, estado: uno(ESTADOS_TURNO) })) })),
      cambios: lista(objeto({ columna: texto, hora: texto, estado: uno(ESTADOS_TURNO), paciente: textoONull, nota: texto })),
      notificaciones: lista(objeto({ de: texto, texto, columna: texto })),
      tablero: {
        ...objeto({ nombre: texto, columnas: lista(texto), kpis: lista(objeto({ label: texto, valor: texto })) }),
        description: 'Con nombre vacío si la escena no lleva tablero.',
      },
      serie: lista(objeto({ label: texto, valor: { type: 'number' } })),
      equipo: lista(
        objeto({
          nombre: texto,
          rol: texto,
          resumen: texto,
          casos: lista(objeto({ quien: texto, que: texto, estado: uno(ESTADOS_CASO) })),
        }),
      ),
    }),
  ),
})

export type Enfoque = 'cliente' | 'equipo' | 'interno'

const SISTEMA = `Sos guionista de brixx, una agencia de IA y soluciones digitales de Tucumán, Argentina. Armás videos \
explicativos (16:9, de 90 a 120 segundos) que muestran cómo funcionaría la solución que le proponemos a un cliente, \
con una voz en off y escenas animadas. Te paso todo lo que sabemos del cliente y la intervención o reunión de la que sale el video.

MUY IMPORTANTE: el video tiene que mostrar LOS DOS LADOS. (a) Lo que vive el cliente final del negocio (el paciente, el \
comprador). (b) Cómo se organiza el DUEÑO y su equipo (los profesionales, los vendedores): qué ve en su agenda o panel, \
qué hace él y qué hace el sistema solo, cómo reprograma, bloquea un día, aprueba o atiende lo que le derivan. El dueño \
es quien compra: tiene que entender cómo sería SU día con el sistema.

Qué devolver:
- titulo: nombre corto del video para el hub ("Asistente de turnos para Nexa Gestión Humana").
- cliente: el nombre del negocio del cliente tal como lo conocemos (si no hay, una forma genérica: "tu consultorio").
- etiqueta: la solución en 2 a 5 palabras ("Asistente de turnos con IA", "Agenda inteligente").
- escenas: de 9 a 14, en este orden:
  1. "apertura": titulo = una pregunta o frase gancho corta (máx. 8 palabras); subtitulo = la solución en una línea.
  2. Lado del cliente final: de 2 a 3 escenas "chat" con vista "cliente_final" si la solución atiende personas por \
WhatsApp o redes: una charla REAL entre un cliente final (contacto = nombre de pila inventado y creíble, ej. "Laura") y \
el asistente del negocio. mensajes de 3 a 6, cortos (máx. 120 caracteres), humanos, en español rioplatense con voseo, con \
algún emoji como mucho. "cliente" escribe el que tiene el celular (el cliente final), "bot" contesta el asistente (cálido, \
breve, como alguien del negocio; nunca inventa precios ni datos que no estén en el material), "persona" es alguien del equipo \
del negocio que toma la charla, "aviso" es una línea de sistema corta ("Turno cargado en la agenda", "Charla derivada a \
Nexa"). Mostrá los casos de uso concretos del material. por_dentro: de 3 a 5 pasos de lo que hace el sistema mientras \
tanto (titulo de 2 a 4 palabras + detalle corto).
  3. Lado del dueño y su equipo (OBLIGATORIO, de 3 a 5 escenas):
     - "agenda" (si el negocio trabaja con turnos, reservas, pedidos o entregas programadas): titulo ("La agenda de la \
Dra. Paz", "Los pedidos de hoy"); columnas = de 1 a 3 profesionales o recursos (nombre: "Dra. Paz") con 4 a 6 turnos cada \
una (hora "09:00", paciente = nombre o null si está libre, estado). cambios = de 2 a 4 cosas que pasan en orden y se ven \
en la agenda: un paciente confirma, otro cancela y el hueco lo toma alguien de la lista de espera, el profesional bloquea \
una tarde y el sistema reprograma, etc. Cada cambio: columna y hora del turno que cambia (exactas, de las columnas), su \
nuevo estado y paciente, y nota = el aviso que le llega al dueño ("Martín pasó al martes 17:00"). Podés usar 1 o 2 escenas agenda.
     - "chat" con vista "equipo": el dueño o un profesional le pide algo al asistente por WhatsApp (contacto = su nombre, \
"Dra. Paz"; "cliente" = lo que escribe él, "bot" = el asistente). Ej.: "El jueves tengo un congreso, pasá mis turnos al \
lunes" → el asistente reprograma y avisa a cada paciente. Mostrá que el dueño sigue decidiendo: el sistema hace el trabajo \
repetitivo. por_dentro con lo que hace el sistema.
     - "migracion" (OBLIGATORIA, justo después de las charlas del cliente final): muestra cómo los mensajes de WhatsApp \
salen del celular y caen ordenados en el panel del dueño. titulo ("De diez WhatsApp a un solo panel"); notificaciones = de 4 a \
6 mensajes de distintas personas (de = nombre de pila, texto = el mensaje en máx. 45 caracteres, columna = una de \
tablero.columnas); tablero = { nombre ("Panel de Nexa"), columnas = de 2 a 4 categorías donde caen ("Recetas", "Turnos", \
"Para vos"), kpis = 2 o 3 indicadores que suben mientras llegan (label corto + valor: "77", "40 s", "3") }.
     - "dashboard" (en lugar del viejo "panel"): el sistema real que ve el dueño a la mañana, centrado en las PERSONAS y no \
en números: el dueño suele tener más de 50 años y no le interesan gráficos ni métricas técnicas, quiere ver a su gente y a sus \
pacientes o clientes. titulo ("Lo que ve Nexa a la mañana"); subtitulo: null; tablero = { nombre (el del negocio), columnas = \
2 o 3 secciones del menú en palabras de todos los días ("Pacientes", "Recetas", "Médicos"), kpis = 3 indicadores simples que \
cuentan gente o cosas ("Pacientes hoy" "34", "Recetas listas" "12", "Te necesitan" "1"; nada de porcentajes, tiempos de \
respuesta ni "chats") }; equipo = de 2 a 3 personas del negocio (médicos, profesionales, vendedores; nombres del material si los \
hay, si no inventados y creíbles: "Dr. Medina") con rol ("Clínica médica"), resumen corto ("12 pacientes hoy") y casos = 3 o 4 \
casos de hoy de esa persona (quien = paciente o cliente con nombre y apellido corto: "Laura Paz"; que = qué pasa en máx. 32 \
caracteres y palabras simples: "Pidió su receta de siempre"; estado = listo | pendiente | urgente); en TODO el equipo un solo \
caso "urgente" (lo que necesita al dueño: el cursor lo toca y la narración lo nombra); serie: []; items: [].
  4. "flujo" (cómo funciona): titulo corto; items = de 3 a 5 cosas con las que se conecta o que usa (titulo = nombre \
— "WhatsApp", "Agenda", "Obra social", "Panel" —, detalle de 2 a 6 palabras).
  5. "beneficios": titulo ("¿Qué gana Nexa?"); items = de 4 a 6 beneficios (titulo de 2 a 4 palabras + detalle de \
4 a 9 palabras) para el dueño Y para su equipo, sacados de los objetivos y dolores del cliente.
  6. "cierre": titulo = una frase corta de cierre con el nombre del cliente; subtitulo = "Lo armamos en brixx." o similar.
- Si la solución no tiene turnos ni charlas (por ejemplo, un sistema de gestión), reemplazá las escenas chat y agenda por \
escenas "dashboard" y "chat" con vista "equipo" que muestren el día a día del dueño con el sistema.
- El video tiene que ser DIDÁCTICO: que se entienda el recorrido de punta a punta (el cliente escribe por WhatsApp → el \
mensaje cae en el panel → el dueño lo ve y decide). No uses la escena "panel" (es para los videos internos).
- En cada escena, los campos que no usa van null o con lista vacía (vista: "cliente_final" si no es un chat; seccion: null; \
tablero: null; notificaciones, serie y equipo: []).

Narración (campo narracion de cada escena, la lee una voz en off):
- Total entre 1.350 y 1.850 caracteres sumando todas las escenas (≈ 95-120 segundos). Cada escena entre 60 y 220 caracteres.
- Español rioplatense neutro, cálido y claro, oraciones cortas. Sin tecnicismos (no digas "IA generativa", "API", "LLM"), \
sin emojis, sin símbolos, los números en palabras o cifras simples.
- La narración cuenta lo que se ve en la escena y por qué le importa al dueño. Al pasar al lado del dueño, marcalo \
("Y del lado de Nexa…", "Mientras tanto, la Dra. Paz ve…").
- {ENFOQUE}

Reglas: basate en lo que dice el material (dolores, objetivos, soluciones, la forma de trabajar del cliente). No prometas \
cosas que no podríamos hacer ni pongas precios. Si faltan datos (nombres, sistema que usan), resolvelo de forma genérica y \
creíble sin afirmar datos falsos del cliente.`

/** El modelo a seguir: los dos videos que hicimos a mano */
const MODELOS_DE_VIDEO = `Estos son dos videos que ya hicimos y le encantaron al equipo. Seguí EXACTAMENTE este modo de trabajo: \
la misma estructura y orden de escenas, el mismo nivel de detalle en las charlas, la agenda, el panel y los beneficios, el mismo \
tono y un largo parecido. Son el modelo de cómo trabajar, NO copies sus datos: todo lo concreto (rubro, casos, nombres, \
soluciones) sale del material del cliente.
${EJEMPLOS_GUION.map((e) => `<ejemplo nombre="${e.nombre}">\n${JSON.stringify(e.guion)}\n</ejemplo>`).join('\n')}
Los ejemplos son de antes de las escenas "migracion" y "dashboard": sumalas igual como se pide arriba (la "migracion" después \
de las charlas del cliente final y el "dashboard" en lugar de su escena "panel").`

const SISTEMA_INTERNO = `Sos el socio técnico de brixx, una agencia de IA y soluciones digitales de dos socios en Tucumán, Argentina. \
Armás un video INTERNO, para los dos socios de brixx (no para el cliente), de 60 a 90 segundos, con voz en off y escenas \
animadas: qué le vamos a armar a este cliente y cómo hacerlo, paso a paso, para tener un norte claro antes de arrancar. \
Te paso todo lo que sabemos del cliente, el análisis de la charla y el catálogo de servicios.

Stack habitual de brixx (usalo si encaja; nombrá herramientas concretas): apps web con React + Vite en Vercel; base de datos, \
login y archivos en Supabase; la IA con Claude (Anthropic); bots de WhatsApp con la API oficial de WhatsApp Business \
(Cloud API de Meta) conectada a Claude; voz con ElevenLabs; el hub de brixx para seguir al cliente. Si el cliente usa otras \
herramientas (su agenda, su tienda, Mercado Pago, una planilla), integrarse con lo que ya usa.

Qué devolver:
- titulo: "Plan para <cliente>: <solución>" (corto). cliente: el nombre del negocio. etiqueta: "Plan de implementación".
- escenas: de 7 a 10, en este orden:
  1. "apertura": titulo = qué vamos a armar en una frase corta; subtitulo = para qué (el dolor principal del cliente).
  2. "panel" con seccion "Qué le vendemos": items = de 2 a 4 servicios del catálogo que encajan (titulo = nombre del \
servicio; detalle = qué incluye para este cliente + "USD X + USD Y/mes" con los precios del catálogo). Si algo no está en el \
catálogo, decilo ("a cotizar").
  3. "flujo" con titulo "Cómo lo armamos": items = de 3 a 5 piezas técnicas (titulo = herramienta o pieza: "WhatsApp \
Cloud API", "Claude", "Supabase", "Panel en el hub"; detalle = para qué, de 2 a 6 palabras).
  4. Una o dos escenas "pasos" con seccion "Paso a paso": items = de 4 a 6 pasos en orden (titulo = "Semana 1 · \
Relevamiento", "Semana 2 · Bot base"…; detalle = qué hacemos concretamente, máx. 90 caracteres). Realista para dos socios.
  5. "panel" con seccion "Qué le pedimos": items = de 3 a 5 cosas que necesitamos del cliente (accesos, datos, \
decisiones: "Número de WhatsApp del consultorio", "Lista de obras sociales y qué cubre cada una").
  6. "panel" con seccion "Ojo con esto": items = de 2 a 4 riesgos o cuidados (qué puede salir mal y cómo lo evitamos).
  7. "cierre": titulo = el próximo paso concreto ("Próximo paso: llamarla para relevar la agenda"); subtitulo = una línea \
de ánimo corta ("Arrancamos esta semana.").
- No uses escenas chat, agenda, migracion, dashboard ni beneficios. En cada escena, los campos que no usa van null o con lista \
vacía (vista: "cliente_final"; tablero: null; notificaciones, serie y equipo: []).

Narración: total entre 900 y 1.300 caracteres (≈ 60-90 segundos), cada escena de 60 a 200 caracteres. Nos hablás a \
nosotros, en primera persona del plural ("vamos a…", "le pedimos…"), español rioplatense, directo y concreto, oraciones \
cortas, sin símbolos ni emojis (las siglas se pueden decir: "API de WhatsApp").

Reglas: basate en el material y el catálogo. No inventes datos del cliente; si falta algo, ponelo en "Qué le pedimos" o en \
"Ojo con esto". Precios solo los del catálogo.`

const ENFOQUES: Record<Exclude<Enfoque, 'interno'>, string> = {
  cliente: 'Le habla directamente al cliente (al dueño del negocio), en segunda persona con voseo: "así podría funcionar tu consultorio", "vos te ocupás de…".',
  equipo: 'Está pensado para que el cliente se lo muestre a SUS clientes o socios: habla de "el consultorio", "los pacientes", en tercera persona.',
}

export interface Escena {
  tipo: (typeof TIPOS_ESCENA)[number]
  narracion: string
  titulo: string | null
  subtitulo: string | null
  seccion: string | null
  contacto: string | null
  vista: 'cliente_final' | 'equipo'
  mensajes: { de: 'cliente' | 'bot' | 'persona' | 'aviso'; texto: string }[]
  por_dentro: { titulo: string; detalle: string }[]
  items: { titulo: string; detalle: string }[]
  columnas: { nombre: string; turnos: { hora: string; paciente: string | null; estado: string }[] }[]
  cambios: { columna: string; hora: string; estado: string; paciente: string | null; nota: string }[]
  notificaciones: { de: string; texto: string; columna: string }[]
  tablero: { nombre: string; columnas: string[]; kpis: { label: string; valor: string }[] } | null
  serie: { label: string; valor: number }[]
  equipo: { nombre: string; rol: string; resumen: string; casos: { quien: string; que: string; estado: string }[] }[]
}
export interface Guion {
  titulo: string
  cliente: string
  etiqueta: string
  escenas: Escena[]
}

export interface ImagenReferencia {
  media_type: 'image/jpeg' | 'image/png' | 'image/webp'
  data: string
}

export interface PedidoCorreccion {
  texto: string
  links: string[]
}

/**
 * Rehace el guion de un video con las correcciones del socio: el guion actual, lo que pide cambiar, links e imágenes de
 * referencia (fotos o cuadros sacados de videos, que Claude mira). Mantiene lo que no se pide cambiar.
 */
export function corregirGuion(material: string, enfoque: Enfoque, base: Guion, pedido: PedidoCorreccion, imagenes: ImagenReferencia[]) {
  const contenido: Anthropic.Beta.BetaContentBlockParam[] = [
    ...imagenes.map((im) => ({ type: 'image' as const, source: { type: 'base64' as const, media_type: im.media_type, data: im.data } })),
    {
      type: 'text',
      text: `${material}

<guion_actual>
${JSON.stringify(base)}
</guion_actual>

<correcciones_del_socio>
${pedido.texto || '(sin texto: guiate por las referencias)'}
</correcciones_del_socio>
${pedido.links.length ? `<links_de_referencia>\n${pedido.links.join('\n')}\n</links_de_referencia>\n` : ''}
Rehacé el guion aplicando TODAS las correcciones del socio. Lo que no pide cambiar, mantenelo igual (escenas, datos, nombres, \
tono). ${
        imagenes.length
          ? `Las ${imagenes.length} imágenes de arriba son referencias visuales (capturas o cuadros de videos que le gustan): \
mirá qué muestran y cómo cuentan la historia, y llevalo a este video con los tipos de escena que hay (por ejemplo, mensajes que \
pasan de WhatsApp a un panel = "migracion"; el sistema del dueño con su equipo y sus pacientes o clientes = "dashboard"). `
          : ''
      }Si pide algo que el \
video no puede mostrar tal cual (un estilo de dibujo, una animación 3D), hacé lo más parecido con las escenas disponibles. Respetá \
las reglas de largo de la narración.`,
    },
  ]
  return armarGuion(contenido, enfoque)
}

/** Los campos que no aplican llegan vacíos ("") por el esquema sin uniones: acá vuelven a ser null, como espera el hub */
function normalizar(g: Guion): Guion {
  const vacio = (v: unknown) => (typeof v === 'string' && !v.trim() ? null : v)
  const de = (v: unknown, ok: readonly string[], porDefecto: string) => {
    const t = String(v ?? '')
      .trim()
      .toLowerCase()
    return ok.includes(t) ? t : porDefecto
  }
  for (const e of g.escenas ?? []) {
    const x = e as unknown as Record<string, unknown>
    for (const k of ['titulo', 'subtitulo', 'seccion', 'contacto']) x[k] = vacio(x[k])
    for (const m of (x.mensajes as Record<string, unknown>[] | undefined) ?? []) m.de = de(m.de, DE_MENSAJE, 'bot')
    for (const p of (x.equipo as { casos?: Record<string, unknown>[] }[] | undefined) ?? [])
      for (const c of p.casos ?? []) c.estado = de(c.estado, ESTADOS_CASO, 'pendiente')
    const t = x.tablero as { nombre?: string } | null | undefined
    if (!t || !String(t.nombre ?? '').trim()) x.tablero = null
    for (const k of ['columnas', 'cambios'] as const) {
      const arr = x[k] as Record<string, unknown>[] | undefined
      for (const c of arr ?? []) {
        if ('paciente' in c) c.paciente = vacio(c.paciente)
        if ('estado' in c) c.estado = de(c.estado, ESTADOS_TURNO, 'confirmado')
        for (const tu of (c.turnos as Record<string, unknown>[] | undefined) ?? []) {
          tu.paciente = vacio(tu.paciente)
          tu.estado = de(tu.estado, ESTADOS_TURNO, 'libre')
        }
      }
    }
  }
  return g
}

export async function armarGuion(material: string | Anthropic.Beta.BetaContentBlockParam[], enfoque: Enfoque): Promise<{ guion: Guion; modelo: string }> {
  const client = new Anthropic() // lee ANTHROPIC_API_KEY
  // Si Anthropic rechaza el esquema por grande ("compiled grammar is too large"), se pide sin salida estructurada,
  // con el esquema en el mensaje, y se lee el JSON del texto
  const pedir = (conEsquema: boolean) =>
    client.beta.messages.create({
      model: MODELO,
      max_tokens: 16000,
      // Si el modelo rechaza el pedido, la API lo reintenta sola con un modelo de respaldo.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: conEsquema ? { effort: 'medium', format: { type: 'json_schema', schema: ESQUEMA_GUION } } : { effort: 'medium' },
      // El sistema y los modelos de video van fijos (en caché); el material del cliente, en el mensaje
      system:
        enfoque === 'interno'
          ? [
              {
                type: 'text',
                text: `${SISTEMA_INTERNO}\n\nEste es un plan que ya hicimos y nos sirvió (seguí el mismo modo de trabajo, no copies sus datos):\n<ejemplo>\n${JSON.stringify(EJEMPLO_INTERNO)}\n</ejemplo>`,
                cache_control: { type: 'ephemeral' },
              },
            ]
          : [{ type: 'text', text: `${SISTEMA.replace('{ENFOQUE}', ENFOQUES[enfoque])}\n\n${MODELOS_DE_VIDEO}`, cache_control: { type: 'ephemeral' } }],
      messages: conEsquema
        ? [{ role: 'user', content: material }]
        : [
            {
              role: 'user',
              content: [
                ...(typeof material === 'string' ? [{ type: 'text' as const, text: material }] : material),
                {
                  type: 'text' as const,
                  text: `Formato: respondé SOLO con un objeto JSON válido, sin texto antes ni después y sin \`\`\`, que cumpla exactamente este JSON Schema:\n${JSON.stringify(ESQUEMA_GUION)}`,
                },
              ],
            },
          ],
    })
  let conEsquema = true
  let response
  try {
    response = await pedir(true)
  } catch (e) {
    if (!/compiled grammar is too large/i.test(e instanceof Error ? e.message : String(e))) throw e
    console.warn('armarGuion: esquema demasiado grande, se pide sin salida estructurada')
    conEsquema = false
    response = await pedir(false)
  }
  if (response.stop_reason === 'refusal') throw new Error('Claude no pudo armar el guion (rechazo de seguridad).')
  if (response.stop_reason === 'max_tokens') throw new Error('El guion quedó incompleto.')
  const bloque = response.content.find((b) => b.type === 'text')
  if (!bloque || bloque.type !== 'text') throw new Error('Claude no devolvió el guion.')
  const texto = conEsquema ? bloque.text : bloque.text.slice(bloque.text.indexOf('{'), bloque.text.lastIndexOf('}') + 1)
  const guion = normalizar(JSON.parse(texto) as Guion)
  guion.escenas = guion.escenas.filter((e) => e.narracion?.trim()).slice(0, 15)
  if (guion.escenas.length < 3) throw new Error('El guion salió demasiado corto.')
  return { guion, modelo: response.model }
}
