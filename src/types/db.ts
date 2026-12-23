// Tipos de las tablas de Supabase. Mantener en sincronía con supabase/migrations/.

export type Seccion = 'sistema' | 'demo'
export type ModoApertura = 'iframe' | 'pestana'
export type EstadoFicha = 'activo' | 'en_desarrollo' | 'archivado'

export interface Ficha {
  id: string
  seccion: Seccion
  nombre: string
  cliente: string | null
  categoria: string | null
  descripcion: string | null
  url: string
  imagen_path: string | null
  modo_apertura: ModoApertura
  estado: EstadoFicha
  etiquetas: string[]
  orden: number
  /** Último chequeo del agente monitor (null = nunca se revisó) */
  en_linea?: boolean | null
  chequeo_at?: string | null
  chequeo_detalle?: string | null
  created_at: string
  updated_at: string
}

export type FichaInput = Omit<Ficha, 'id' | 'created_at' | 'updated_at' | 'en_linea' | 'chequeo_at' | 'chequeo_detalle'>

/**
 * Flujo de 5 etapas (0043): contacto → demo (le mostramos demos para entusiasmarlo) → propuesta (se la mandamos)
 * → implementacion (la aceptó) → mantenimiento. "perdido" no es una columna del tablero: se marca desde la ficha.
 */
export const ETAPAS = ['contacto', 'demo', 'propuesta', 'implementacion', 'mantenimiento', 'perdido'] as const
export type Etapa = (typeof ETAPAS)[number]
export type Moneda = 'ARS' | 'USD'

/** Las 5 columnas del tablero del pipeline (sin "perdido"). */
export const ETAPAS_TABLERO: readonly Etapa[] = ['contacto', 'demo', 'propuesta', 'implementacion', 'mantenimiento']
/** Etapas antes de que acepten la propuesta (pipeline abierto). */
export const ETAPAS_ABIERTAS: readonly Etapa[] = ['contacto', 'demo', 'propuesta']
/** Etapas de un cliente ganado: desde que aceptó la propuesta (implementación) en adelante. */
export const ETAPAS_GANADAS: readonly Etapa[] = ['implementacion', 'mantenimiento']
/** Clientes activos (pagan o están en curso). */
export const ETAPAS_ACTIVAS: readonly Etapa[] = ['implementacion', 'mantenimiento']

export interface Prospecto {
  id: string
  nombre: string
  empresa: string | null
  rubro: string | null
  telefono: string | null
  email: string | null
  etapa: Etapa
  valor_estimado: number | null
  moneda: Moneda
  /** Mantenimiento mensual de la propuesta vigente (lo sincroniza la base desde la cotización). 0042 */
  valor_mensual?: number | null
  moneda_mensual?: Moneda | null
  /** Qué se le vende (servicio o producto), al lado del precio en la tarjeta. Lo completa la propuesta si está vacío. 0045 */
  servicio?: string | null
  /** Qué incluye el mantenimiento (al lado de valor_mensual). Lo completa la propuesta si está vacío. 0046 */
  mantenimiento?: string | null
  responsable: string | null
  proxima_accion: string | null
  fecha_proxima_accion: string | null
  /** La próxima acción ya se hizo (círculo / tilde). Vuelve a false sola si cambia el texto. 0044 */
  proxima_accion_hecha?: boolean
  ficha_demo_id: string | null
  motivo_perdida: string | null
  notas: string | null
  orden: number
  /** Cuándo pasó a cliente (lo completa la base al entrar en una etapa ganada). */
  fecha_cierre: string | null
  instagram: string | null
  web: string | null
  industria: string | null
  /** Lo de arriba de la carpeta del cliente: lo arma Claude con todo lo que se sabe de él. */
  sintesis: Sintesis | null
  sintesis_at: string | null
  /** Archivos del cliente (carta física, logo, fotos de la marca…) en el bucket privado "clientes" (0084) */
  media?: MediaCliente[]
  /** Qué es la empresa en una oración (0090): la escribe la síntesis o un socio en Datos */
  descripcion?: string | null
  /** Cuándo buscó el hub la media en sus redes (0085), para no repetir la búsqueda */
  media_buscada?: string | null
  /** Tipo de cliente (0096): lo deduce el hub salvo que un socio lo elija (`tipo_cliente_manual`) */
  tipo_cliente?: TipoCliente | null
  tipo_cliente_manual?: boolean
  created_at: string
  updated_at: string
}

/** Tipo de cliente (0096), según de dónde sale su plata. En sincronía con TIPOS_CLIENTE de grabaciones/sintesis.ts */
export type TipoCliente = 'comercio' | 'creador' | 'infoproductor' | 'profesional'
export const TIPOS_CLIENTE: { valor: TipoCliente; label: string; corto: string; ayuda: string }[] = [
  { valor: 'comercio', label: 'Comercios y organizaciones', corto: 'Comercio', ayuda: 'Negocio con marca, local o equipo' },
  { valor: 'creador', label: 'Creadores de contenido', corto: 'Creador', ayuda: 'Vive de su audiencia: canjes, publicidad, colaboraciones' },
  { valor: 'infoproductor', label: 'Infoproductores', corto: 'Infoproductor', ayuda: 'Vende lo que sabe: cursos, ebooks, mentorías grupales' },
  { valor: 'profesional', label: 'Profesionales', corto: 'Profesional', ayuda: 'La marca es la persona: turnos, consultas, honorarios' },
]

/** Mantener en sincronía con ESQUEMA_SINTESIS en supabase/functions/grabaciones/sintesis.ts. */
export interface Sintesis {
  /** Qué es la empresa (pasa a prospectos.descripcion si está vacía o nadie la cambió) */
  descripcion?: string
  /** El tipo de cliente que deduce Claude (pasa a prospectos.tipo_cliente si no es manual) */
  tipo_cliente?: string
  situacion: string
  objetivos: string[]
  soluciones: { solucion: string; servicio_id: string | null; servicio: string; precio?: PrecioSolucion | null }[]
  hacer_ahora: TareaCarpeta[]
  falta_saber: string[]
  /** Desde cuándo el hub está estimando los costos de las soluciones (lo pone y lo saca la función) */
  precios_estimando?: string
  /** Cuántas etapas (desde la 1) llevan precio en la propuesta: 1 (va de a poco) o 2. Las demás van "A definir" */
  etapas_con_precio?: number
}

/** El costo de una solución de la carpeta: lo estima el hub (mercado + tipo de intervención) o lo pone un socio (`manual`) */
export interface PrecioSolucion {
  implementacion: number
  mensual: number
  moneda: 'USD'
  razon: string
  manual?: boolean
  fecha: string
}

/** Una tarea de "Hacé ahora" (checklist de la carpeta): `hecho`, `nota` y `propia` los ponen los socios */
export interface TareaCarpeta {
  accion: string
  fecha: string | null
  hecho?: boolean
  nota?: string
  /** La agregó un socio a mano (se mantiene al rearmar la carpeta y se puede sacar) */
  propia?: boolean
}

export interface MediaCliente {
  path: string
  nombre: string
  tipo: 'imagen' | 'pdf'
  fecha: string
  /** Encontrada por el hub en sus redes; sin origen = la subió un socio */
  origen?: 'instagram' | 'web' | 'google'
  /** El logo de la marca (lo elige un socio con "Usar como logo"); se ve en la tarjeta y en la carpeta */
  logo?: boolean
}

export type ProspectoInput = Omit<
  Prospecto,
  | 'id'
  | 'created_at'
  | 'updated_at'
  | 'fecha_cierre'
  | 'sintesis'
  | 'sintesis_at'
  | 'instagram'
  | 'web'
  | 'industria'
  | 'media'
  | 'media_buscada'
  | 'descripcion'
  | 'tipo_cliente'
  | 'tipo_cliente_manual'
> &
  Partial<Pick<Prospecto, 'instagram' | 'web' | 'industria' | 'descripcion' | 'tipo_cliente' | 'tipo_cliente_manual'>>

export interface Miembro {
  email: string
  nombre: string
}

export interface Ajustes {
  id: boolean
  tipo_cambio_usd: number | null
  /** Tasas iniciales del embudo (se usan hasta tener datos reales). */
  tasa_reunion_propuesta: number
  tasa_propuesta_cierre: number
  /** Cómo quieren los socios que sea Jarvis (tono, reglas, prioridades). Se edita en /jarvis. */
  jarvis_personalidad?: string | null
  /** Voice ID de ElevenLabs elegido en /jarvis (vacío = el del secret o la voz por defecto) */
  jarvis_voz_id?: string | null
  /** 'eleven_flash_v2_5' (rápida) | 'eleven_multilingual_v2' (más natural) */
  jarvis_voz_modelo?: string | null
  /** 'calmo' | 'animado' | 'energico' (vacío = calmo): expresividad y velocidad de la voz */
  jarvis_voz_energia?: EnergiaVoz | null
  /** Clave pública de MapTiler para el mapa de Jarvis (satélite, relieve y edificios). Vacío = mapa sin satélite. */
  mapa_clave?: string | null
}

export type EnergiaVoz = 'calmo' | 'animado' | 'energico'

/** Una acción que Jarvis preparó y espera confirmación (o ya se hizo). Ver supabase/functions/asistente/acciones.ts. */
export interface AccionJarvis {
  id: string
  tipo: 'agendar_reunion' | 'proxima_accion' | 'mover_etapa' | 'nota_cliente' | 'cotizacion_borrador'
  resumen: string
  estado: 'pendiente' | 'hecha' | 'cancelada' | 'error'
  resultado?: string | null
  link?: string | null
}

export type TipoMeta = 'mes' | 'trimestre'

export interface Meta {
  id: string
  tipo: TipoMeta
  periodo: string // YYYY-MM-DD, primer día del período
  clientes_nuevos: number | null
  ingreso_recurrente: number | null
}
export type MetaInput = Omit<Meta, 'id'>

export interface Servicio {
  id: string
  nombre: string
  descripcion: string | null
  precio_implementacion: number
  precio_mensual: number
  activo: boolean
  orden: number
  /** Lleva "Armar demo" en la carpeta (demo web: tienda, sistema de gestión, bot con chat, landing); si no, "Ver" (0064) */
  demo: boolean
}
export type ServicioInput = Omit<Servicio, 'id'>

export type EstadoCotizacion = 'borrador' | 'enviada' | 'aceptada' | 'rechazada'

export interface CotizacionItem {
  id: string
  cotizacion_id: string
  servicio_id: string | null
  descripcion: string
  cantidad: number
  precio_implementacion: number
  precio_mensual: number
  orden: number
  /** Etapa de la propuesta (1, 2, 3…; null = sin etapa). 0027 */
  etapa?: number | null
  /** Se ofrece aparte: se muestra con su precio pero no suma al total. 0027 */
  opcional?: boolean
  /** Tarjeta del servicio en la propuesta: una línea, qué incluye y qué se entrega. 0027 */
  resumen?: string | null
  incluye?: string[]
  entregable?: string | null
}
export type CotizacionItemInput = Omit<CotizacionItem, 'id' | 'cotizacion_id'>

export interface Cotizacion {
  id: string
  numero: number
  prospecto_id: string | null
  titulo: string | null
  estado: EstadoCotizacion
  fecha: string
  valida_hasta: string | null
  moneda: Moneda
  descuento_pct: number
  notas: string | null
  /** Primera hoja de la propuesta: para quién y por qué. 0027 */
  introduccion?: string | null
  /** Video de la segunda hoja: "/material/….html", YouTube o un .mp4. 0027 */
  video_url?: string | null
  /** Etapas en orden (Etapa 1, 2, 3…). 0027 */
  etapas?: EtapaCotizacion[]
  /** Los demás textos de la propuesta (portada, punto de partida, mantenimiento, condiciones). 0027 */
  propuesta?: ContenidoPropuesta
  /** Link público de la propuesta (/p/<token>), sin iniciar sesión. null = no es pública. 0029 */
  token_publico?: string | null
  /** Video del hub (MP4 guardado) que va en la propuesta. Sin video_id ni video_url, va el último guardado del cliente. 0032 */
  video_id?: string | null
  /** Implementación que finalmente se cobra (reemplaza a ítems − descuento); puede ir en otra moneda. 0042 */
  precio_acordado?: number | null
  moneda_acordado?: Moneda | null
  created_at: string
  updated_at: string
  cotizacion_items: CotizacionItem[]
}

export interface ContenidoPropuesta {
  /** Segunda línea gris del título de la portada ("en automatización y gestión.") */
  subtitulo?: string
  punto_texto?: string
  puntos?: { titulo: string; detalle: string }[]
  objetivos?: string[]
  /** Conclusión: "Antes" y "Después" lado a lado (si falta, antes = los puntos y después = los objetivos) */
  comparacion?: { antes: string; despues: string }[]
  plan_titulo?: string
  plan_texto?: string
  mantenimiento?: string[]
  mantenimiento_nota?: string
  aviso?: { titulo: string; texto: string }
  pago?: string
  /** Debajo de la forma de pago, en grande: que se puede financiar */
  financiacion?: string
  moneda_texto?: string
  validez?: string
  cierre?: string
  /** Párrafo de la última hoja ("Conclusión de la propuesta"). Vacío: la introducción */
  conclusion?: string
  telefono?: string
  /** true: la propuesta va sin video (no se usa el último video del cliente) */
  sin_video?: boolean
  /** Hoja "Seguridad" (va sola si la propuesta tiene un bot o asistente; vacía usa el texto por defecto) */
  seguridad?: { intro?: string; puntos?: { titulo: string; detalle: string }[]; recomendaciones?: string[] }
  /** true: la propuesta va sin la hoja de seguridad */
  sin_seguridad?: boolean
  /** Hoja "Tus redes hoy frente a tu rubro": foto del último informe de Competencia y contenido (agentes/redes.ts) */
  redes?: RedesPropuesta
  /** true: la propuesta va sin la hoja de redes y competencia */
  sin_redes?: boolean
  /** Reemplazos de cualquier texto que se ve en la propuesta (también los rótulos fijos), puestos por "Corregir con IA" */
  reemplazos?: { de: string; a: string }[]
}

/** Adelanto del análisis de redes y competencia en la propuesta (en sincronía con RedesPropuesta de agentes/redes.ts) */
export interface RedesPropuesta {
  fecha: string
  informe_id: string
  cuentas: {
    usuario: string
    es_cliente: boolean
    seguidores: number | null
    por_semana: number | null
    interaccion_pct: number | null
    formato: string | null
    error: string | null
  }[]
  hallazgos: { ellos: string; cliente: string; oportunidad: string }[]
  ideas: { titulo: string; formato: string; gancho: string }[]
}

export interface EtapaCotizacion {
  titulo: string
  detalle: string
  /** Tiempo estimado ("3 a 4 semanas") */
  plazo?: string | null
  /** Dónde está la etapa: sin estado = por empezar. En la propuesta, las que están en implementación o terminadas llevan un tilde */
  estado?: EstadoEtapa | null
}
export type EstadoEtapa = 'en_curso' | 'terminada'
export const ESTADO_ETAPA_LABEL: Record<EstadoEtapa, string> = { en_curso: 'En implementación', terminada: 'Terminada' }
export type CotizacionInput = Omit<Cotizacion, 'id' | 'numero' | 'created_at' | 'updated_at' | 'cotizacion_items'>

export type ConceptoCobro = 'anticipo' | 'saldo' | 'abono' | 'extra'

export interface Cobro {
  id: string
  fecha: string
  monto: number
  moneda: Moneda
  concepto: ConceptoCobro
  prospecto_id: string | null
  cotizacion_id: string | null
  notas: string | null
}
export type CobroInput = Omit<Cobro, 'id'>

export type CategoriaCosto = 'apps' | 'ia' | 'hosting' | 'dominios' | 'fees' | 'adquisicion'
export type FrecuenciaCosto = 'mensual' | 'anual' | 'unico'

export interface Costo {
  id: string
  nombre: string
  categoria: CategoriaCosto
  monto: number
  moneda: Moneda
  frecuencia: FrecuenciaCosto
  desde: string
  hasta: string | null
  notas: string | null
}
export type CostoInput = Omit<Costo, 'id'>

export interface Reunion {
  id: string
  titulo: string
  inicio: string
  duracion_min: number
  prospecto_id: string | null
  lugar_o_link: string | null
  responsable: string | null
  notas: string | null
}
export type ReunionInput = Omit<Reunion, 'id'>

export type EstadoGrabacion = 'pendiente' | 'transcribiendo' | 'analizando' | 'lista' | 'error'

export interface Segmento {
  hablante: string
  inicio_ms: number
  fin_ms: number
  texto: string
}

export type TipoPuntoClave = 'necesidad' | 'dolor' | 'presupuesto' | 'plazo' | 'objecion' | 'oportunidad' | 'decision' | 'otro'

/** Respuesta de Claude. Mantener en sincronía con ESQUEMA en supabase/functions/grabaciones/analisis.ts. */
export interface Analisis {
  /** Solo en audios subidos: qué quiere la persona */
  lo_que_quiere?: string
  /** Solo en audios subidos: mensaje sugerido para contestarle */
  respuesta_sugerida?: string
  resumen: string
  puntos_clave: { titulo: string; detalle: string; tipo: TipoPuntoClave; cita: string; segundo: number | null }[]
  decisiones: string[]
  proximos_pasos: { accion: string; responsable: string | null; fecha: string | null }[]
  propuesta: {
    enfoque: string
    servicios: { servicio_id: string | null; nombre: string; motivo: string; etapa: 1 | 2 | 3 }[]
    riesgos: string[]
  }
  preguntas_pendientes: string[]
}

/** reunion = grabada con el micrófono; audio = archivo subido (por ejemplo, de WhatsApp); texto = chat o notas pegadas */
export type OrigenGrabacion = 'reunion' | 'audio' | 'texto'

/**
 * Análisis de una intervención (audio o texto de un cliente, con sus links).
 * Mantener en sincronía con ESQUEMA_INTERVENCION en supabase/functions/grabaciones/intervencion.ts.
 */
export interface AnalisisIntervencion {
  tipo: 'intervencion'
  cliente: {
    nombre: string | null
    empresa: string | null
    email: string | null
    telefono: string | null
    instagram: string | null
    web: string | null
    rubro: string | null
    industria: string | null
  }
  en_una_linea: string
  dolores: string[]
  cuellos_de_botella: string[]
  soluciones: { solucion: string; servicio_id: string | null; servicio: string }[]
  falta_saber: string[]
  propuesta: { asunto: string; mensaje: string }
  /** true si el hub creó la carpeta del cliente con esta intervención */
  carpeta_creada?: boolean
}

export const esIntervencion = (a: unknown): a is AnalisisIntervencion => !!a && typeof a === 'object' && (a as { tipo?: string }).tipo === 'intervencion'

export interface Grabacion {
  id: string
  origen: OrigenGrabacion
  titulo: string
  reunion_id: string | null
  prospecto_id: string | null
  audio_path: string | null
  audio_mime: string | null
  duracion_seg: number | null
  estado: EstadoGrabacion
  error: string | null
  proveedor: string
  proveedor_id: string | null
  segmentos: Segmento[] | null
  hablantes: Record<string, string>
  analisis: Analisis | AnalisisIntervencion | null
  /** Texto pegado en una intervención (chat, mail o notas) */
  texto_original: string | null
  /** Links cargados con la intervención (Instagram, web…) */
  urls: string[]
  modelo: string | null
  grabado_por: string | null
  created_at: string
  updated_at: string
}

/** Agentes de Jarvis que trabajan solos (0018). */
export type IdAgente = 'preparador' | 'postventa' | 'monitor' | 'cobranzas' | 'propuesta' | 'auditor' | 'meta_ads' | 'contenido' | 'financiero' | 'ventas'

export interface AgenteConfig {
  agente: IdAgente
  activo: boolean
  hora: number
  ultima_corrida: string | null
  ultimo_estado: string | null
}

export interface MensajeAgente {
  prospecto_id: string
  cliente: string
  contacto?: string
  telefono: string | null
  tipo?: string
  detalle?: string
  texto: string
}

export interface ClientePostventa {
  prospecto_id: string
  cliente: string
  telefono: string | null
  salud: 'bien' | 'atencion' | 'riesgo'
  motivo: string
  oportunidad: string
  mensaje: string
}

export interface InformeAgente {
  id: string
  agente: IdAgente
  titulo: string
  resumen: string | null
  contenido: string | null
  datos: {
    mensajes?: MensajeAgente[]
    clientes?: ClientePostventa[]
    url?: string
    detalle?: string
    cotizacion_id?: string
    numero?: string
    campana?: CampanaMeta
    parametros?: { referentes?: string[]; objetivo?: string }
    cuentas?: CuentaCompetencia[]
    estrategia?: EstrategiaContenido
  }
  prospecto_id: string | null
  reunion_id: string | null
  estado: 'trabajando' | 'lista' | 'error'
  error: string | null
  leido: boolean
  pedido_por: string | null
  created_at: string
}

/** Propuesta de campaña de Meta Ads (misma estructura que ejemplo-datos.json del skill campanas-meta-ads). */
export interface AnguloMeta {
  tipo: 'video' | 'imagen'
  pack?: boolean
  bg: string
  nombre: string
  overlay: string
  brief: string
  texto: string
  titulo: string
}
export interface ProductoMeta {
  key: string
  nombre: string
  codigo: string
  costo: string
  venta: string
  promo_label: string
  promo: string
  cpa: string
  max_evento: string
  cpc: string
  cpm: string
  angulos: AnguloMeta[]
}
export interface CampanaMeta {
  cliente: string
  fecha: string
  contacto: string
  titulo: string
  subtitulo: string
  descripcion: string
  cta: string
  leyenda_video: string
  leyenda_imagen: string
  campos: Record<string, string>
  kpis: { label: string; valor: string; nota: string }[]
  productos_titulo: string
  columna_promo: string
  columna_evento: string
  nota_productos: string
  cortes: [string, string, string][]
  nota_cortes: string
  pasos: [string, string][]
  antes_de_lanzar: string[]
  reglas: string[]
  auditoria: { titulo: string; items: string[] } | null
  productos: ProductoMeta[]
}

/** Un negocio que Jarvis encontró en una búsqueda por zona (jarvis_busquedas.lugares). */
export interface LugarBusqueda {
  nombre: string
  lat: number | null
  lng: number | null
  direccion?: string | null
  telefono?: string | null
  web?: string | null
  instagram?: string | null
  horario?: string | null
  nota?: string | null
  fuente: 'google' | 'osm' | 'web'
  /** De Google Maps: puntaje, cantidad de reseñas y link a la ficha */
  rating?: number | null
  resenas?: number | null
  maps?: string | null
  osm?: string
  /** Si ya se sumó al pipeline */
  prospecto_id?: string | null
  /** Aviso de una inmobiliaria ("buscame casas en venta…"): el contacto del lugar es el de la inmobiliaria */
  propiedad?: PropiedadBusqueda
}

export interface PropiedadBusqueda {
  titulo: string
  precio: string | null
  /** El aviso en la web de la inmobiliaria */
  url: string
  fotos: string[]
  direccion: string | null
  inmobiliaria: string
  /** Sin dirección en el aviso: el punto del mapa es el de la inmobiliaria */
  aproximada: boolean
  /** La demo armada con esta propiedad */
  demo_id?: string | null
}

/** "Buscame hamburgueserías en Yerba Buena": lo que encontró Jarvis (lo escribe la función asistente). */
export interface BusquedaJarvis {
  id: string
  usuario: string
  rubro: string
  zona: string
  centro: { lat: number; lng: number; bbox?: [number, number, number, number] } | null
  lugares: LugarBusqueda[]
  created_at: string
}

/** Lo que Jarvis le pide al mapa: abrir una búsqueda o volar a un lugar. */
export interface AvisoMapa {
  busqueda_id?: string
  centro?: { lat: number; lng: number; zoom?: number }
  titulo?: string
  /** Aviso de que arrancó una búsqueda: el mapa no se mueve hasta que lleguen los resultados */
  previo?: boolean
  /** Dónde se busca ("Yerba Buena"), para el globo de apertura */
  zona?: string
  /** Si se abrió desde una oportunidad potencial: su id (para el mensaje en la ficha de cada negocio) */
  oportunidad_id?: string
}

/** Una corrida del análisis de oportunidades potenciales de una región (0048) */
export interface AnalisisOportunidades {
  id: string
  region: string
  enfoque: string | null
  estado: 'trabajando' | 'buscando' | 'lista' | 'error'
  resumen: string | null
  error: string | null
  pedido_por: string | null
  created_at: string
  updated_at: string
}

/** A quién ya se le escribió desde una oportunidad */
export interface ContactoOportunidad {
  nombre: string
  via: 'whatsapp' | 'instagram' | 'copiado'
  fecha: string
  por: string | null
}

/** Una oportunidad potencial: rubro en una zona, qué ofrecerles, por qué, mensaje para calentar y sus negocios en el mapa */
export interface Oportunidad {
  id: string
  analisis_id: string
  orden: number
  titulo: string
  rubro: string
  nicho: string | null
  zona: string
  servicio_id: string | null
  servicio: string | null
  por_que: string | null
  dolor: string | null
  propuesta: string | null
  /** {negocio} se reemplaza por el nombre de cada negocio */
  mensaje: string | null
  puntaje: number
  busqueda_id: string | null
  contactados: ContactoOportunidad[]
  descartada: boolean
  created_at: string
}

// ---------------------------------------------------------------------------
// Videos explicativos (0023, función "videos"). Mantener en sincronía con ESQUEMA_GUION en
// supabase/functions/videos/guion.ts y con el dibujo de cada escena en features/videos/lienzo.ts.
// ---------------------------------------------------------------------------
export type TipoEscenaVideo = 'apertura' | 'chat' | 'agenda' | 'migracion' | 'dashboard' | 'flujo' | 'panel' | 'pasos' | 'beneficios' | 'cierre'

export type EstadoTurnoVideo = 'confirmado' | 'pendiente' | 'libre' | 'reprogramado' | 'bloqueado'

export interface EscenaVideo {
  tipo: TipoEscenaVideo
  narracion: string
  titulo: string | null
  subtitulo: string | null
  /** Etiqueta chica arriba del título ("Qué le vendemos", "Paso a paso"); si falta, la de cada tipo */
  seccion?: string | null
  /** Escenas chat: quién escribe (el cliente final del negocio, o el dueño/profesional en una charla interna) */
  contacto: string | null
  /** Escenas chat: "cliente_final" (un cliente del negocio) o "equipo" (el dueño o un profesional con su asistente).
   *  Opcional: los videos de antes de 0024 no lo tienen. */
  vista?: 'cliente_final' | 'equipo'
  /** Escenas agenda: una columna por profesional (o recurso) con sus turnos */
  columnas?: { nombre: string; turnos: { hora: string; paciente: string | null; estado: EstadoTurnoVideo }[] }[]
  /** Escenas agenda: lo que va pasando, en orden (cada uno cambia un turno y deja un aviso) */
  cambios?: { columna: string; hora: string; estado: EstadoTurnoVideo; paciente: string | null; nota: string }[]
  mensajes: { de: 'cliente' | 'bot' | 'persona' | 'aviso'; texto: string }[]
  /** Escenas chat: lo que hace el sistema mientras tanto */
  por_dentro: { titulo: string; detalle: string }[]
  /** flujo, panel, dashboard (filas de la lista) y beneficios */
  items: { titulo: string; detalle: string }[]
  /** migracion: los mensajes de WhatsApp que salen del celular y caen en una columna del panel */
  notificaciones?: { de: string; texto: string; columna: string }[]
  /** migracion y dashboard: el panel del dueño (nombre, columnas del tablero e indicadores) */
  tablero?: { nombre: string; columnas: string[]; kpis: { label: string; valor: string }[] } | null
  /** dashboard: el gráfico de barras (por día o por médico) */
  serie?: { label: string; valor: number }[]
  /** dashboard: las personas del negocio (médicos, vendedores) y los casos de hoy de cada una (pacientes, clientes) */
  equipo?: { nombre: string; rol: string; resumen: string; casos: { quien: string; que: string; estado: EstadoCasoVideo }[] }[]
}

export interface GuionVideo {
  titulo: string
  cliente: string
  etiqueta: string
  escenas: EscenaVideo[]
}

export interface AudioEscenaVideo {
  escena: number
  path: string | null
  duracion: number
  /** Cada palabra con su inicio y fin en segundos, relativos al audio de la escena */
  palabras: { w: string; s: number; e: number }[]
}

/** Lo que se pidió corregir de un video: arma una versión nueva (videos.base_id = el original). 0036 */
/** Estado de un caso en el panel del video: resuelto, esperando o que necesita al dueño */
export type EstadoCasoVideo = 'listo' | 'pendiente' | 'urgente'

export interface CorreccionVideo {
  texto: string
  links: string[]
  /** Rutas en el bucket videos de las imágenes de referencia (fotos o cuadros sacados de videos) */
  imagenes: string[]
  fecha: string
  por: string
}

export type EstadoVideo = 'guion' | 'voz' | 'listo' | 'error'

/** cliente: le habla al dueño · equipo: para que se lo muestre a los suyos · interno: para brixx (qué armar y cómo) */
export type EnfoqueVideo = 'cliente' | 'equipo' | 'interno'

export interface Video {
  id: string
  prospecto_id: string | null
  grabacion_id: string | null
  titulo: string
  enfoque: EnfoqueVideo
  estado: EstadoVideo
  error: string | null
  guion: GuionVideo | null
  audios: AudioEscenaVideo[]
  con_voz: boolean
  pedido_por: string | null
  /** Si es una versión corregida: el video del que sale y lo que se pidió cambiar (0036) */
  base_id?: string | null
  correcciones?: CorreccionVideo | null
  /** El video ya grabado (MP4 o WebM) en Storage: queda en la carpeta del cliente (0031) */
  archivo_path?: string | null
  created_at: string
  updated_at: string
}

/** Foto del momento de una cuenta de Instagram leída con la API de Meta (0034) */
export interface RedPerfil {
  id: string
  prospecto_id: string | null
  red: 'instagram' | 'facebook'
  usuario: string
  datos: {
    usuario: string
    nombre: string | null
    biografia: string | null
    web: string | null
    foto: string | null
    seguidores: number
    seguidos: number
    publicaciones: number
    ultimas: { fecha: string; tipo: string; me_gusta: number | null; comentarios: number | null; link: string | null; texto: string }[]
  }
  metricas: {
    analizadas: number
    por_semana: number | null
    dias_desde_ultima: number | null
    promedio_me_gusta: number | null
    promedio_comentarios: number | null
    interaccion_pct: number | null
    formatos: Record<string, number>
    interaccion_por_formato: Record<string, number>
    hashtags: string[]
    mejores: { link: string | null; tipo: string; interaccion: number; texto: string }[]
  }
  created_at: string
}

/** Una cuenta de Instagram en la comparación del agente "Competencia y contenido" (números de la API de Meta) */
export interface CuentaCompetencia {
  usuario: string
  es_cliente: boolean
  error?: string
  seguidores?: number
  publicaciones?: number
  por_semana?: number | null
  dias_desde_ultima?: number | null
  interaccion_pct?: number | null
  promedio_me_gusta?: number | null
  formatos?: Record<string, number>
  interaccion_por_formato?: Record<string, number>
  hashtags?: string[]
  mejores?: { link: string | null; tipo: string; interaccion: number; texto: string }[]
}

/** La estrategia del agente "Competencia y contenido" (en sincronía con Estrategia de agentes/contenido.ts) */
export interface EstrategiaContenido {
  resumen: string
  referentes_nuevos: string[]
  que_les_funciona: { usuario: string; que: string; ejemplo: string }[]
  tendencias: { titulo: string; detalle: string }[]
  brechas: { que_hacen_ellos: string; que_hace_el_cliente: string; oportunidad: string }[]
  ideas: {
    titulo: string
    formato: 'reel' | 'carrusel' | 'foto' | 'historia'
    pilar: string
    gancho: string
    guion: string[]
    caption: string
    cta: string
    hashtags: string[]
    inspirado_en: string
    por_que: string
  }[]
  calendario: { dia: string; idea: string }[]
  recomendaciones: string[]
  que_ofrecerle: string
}

// ---------------------------------------------------------------------------
// Demos armadas por Claude (0038): el contenido sigue ESQUEMA_DEMO de supabase/functions/agentes/demo.ts
// ---------------------------------------------------------------------------
export type EstiloDemo = 'montana' | 'mar' | 'ciudad' | 'calido' | 'natural' | 'minimal'
export type TextosDemo = Record<
  | 'reservar'
  | 'ver_mapa'
  | 'elegir_dia'
  | 'cuanto_tiempo'
  | 'a_que_hora'
  | 'ocupado'
  | 'personas'
  | 'extras'
  | 'continuar'
  | 'atras'
  | 'metodo_pago'
  | 'pagar'
  | 'procesando'
  | 'confirmado'
  | 'que_sigue'
  | 'nueva_reserva'
  | 'total'
  | 'aviso_demo'
  | 'como_llegar'
  | 'abrir_maps'
  | 'ahora'
  | 'proximo'
  | 'pronto'
  | 'hora'
  | 'horas'
  | 'hasta'
  | 'tu_reserva'
  | 'por_persona'
  | 'consultar'
  | 'tarjeta'
  | 'numero_tarjeta'
  | 'vencimiento'
  | 'telefono',
  string
> &
  /** Las de inmuebles (desde las variantes arquitectura / inmobiliaria; las demos viejas no las tienen) */
  Partial<Record<TextoInmuebles, string>>
export type TextoInmuebles =
  | 'disponible'
  | 'reservada'
  | 'vendida'
  | 'dormitorios'
  | 'banos'
  | 'superficie'
  | 'exterior'
  | 'piso'
  | 'ver_detalle'
  | 'agendar_visita'
  | 'todas'
  | 'solo_disponibles'
  | 'plan_de_pago'
  | 'anticipo'
  | 'cuotas'
  | 'cuota'
  | 'entrega'
/** Variantes del servicio de landings premium (la pone la función) */
export type PlantillaDemo = 'general' | 'arquitectura' | 'inmobiliaria'
export interface UnidadDemo {
  nombre: string
  tipologia: string
  dormitorios: number
  banos: number
  /** m² cubiertos */
  superficie: number
  /** m² de balcón, patio o terraza (0 si no tiene) */
  exterior: number
  piso: string
  orientacion: string
  /** 0 = consultar */
  precio: number
  estado: 'disponible' | 'reservada' | 'vendida'
  /** Imagen y plano: índices del material (-1 = sin) y su ruta (la pone la función; manda sobre el índice) */
  indice: number
  plano: number
  path?: string | null
  plano_path?: string | null
}
export interface LugarDemo {
  nombre: string
  detalle: string
  lat: number
  lng: number
  estado: 'ahora' | 'proximo' | 'pronto'
  fechas: string
  como_llegar: string
}
export interface EscenaDemo {
  /** Título gigante de la portada (2 o 3 palabras) */
  grande: string
  /** Título corto al lado del círculo elegido */
  titulo: string
  texto: string
  /** Foto o video del material de la demo (`material[].path`) */
  path: string
}

export interface EscenasDemo {
  items: EscenaDemo[]
  /** Etiqueta del lugar en la barra de reserva ("Dove") */
  lugar: string
  /** Título de las tarjetas de las paradas del mapa */
  tappe_titulo: string
  /** Foto de cada parada, en el orden de `mapa.lugares` (si falta, la de una escena) */
  tappe_fotos: string[]
}

export interface ContenidoDemo {
  /** Página propia del sitio (`/material/…`) que la demo abre en lugar del diseño armado (catálogos hechos a mano) */
  pagina?: string
  /**
   * Portada con escenas (opcional, la carga un socio o una migración): fondo a todo el ancho que cambia de escena
   * con un título gigante, las escenas en círculos a la derecha, una barra de reserva flotante y las paradas del
   * mapa como tarjetas con foto. Se conserva al rehacer la demo.
   */
  escenas?: EscenasDemo | null
  idioma: string
  titulo: string
  marca: { nombre: string; eslogan: string }
  paleta: { primario: string; acento: string; fondo: string; texto: string }
  estilo: EstiloDemo
  hero: { titulo: string; subtitulo: string; pastillas: string[]; boton_principal: string; boton_secundario: string }
  textos: TextosDemo
  mapa: { titulo: string; texto: string; lugares: LugarDemo[] } | null
  reservas: {
    titulo: string
    texto: string
    duraciones: number[]
    desde: number
    hasta: number
    preparacion: { etiqueta: string; explicacion: string } | null
    precio: number
    moneda: string
    precio_por: 'grupo' | 'persona'
    capacidad: number
    extras: { nombre: string; detalle: string; precio: number; por_persona: boolean }[]
    metodos_pago: string[]
    despues: string[]
    mensaje_whatsapp: string
  } | null
  /** Bot o asistente de WhatsApp: charlas de ejemplo (las demos viejas no lo traen) */
  chat?: {
    titulo: string
    texto: string
    contacto: string
    conversaciones: { titulo: string; mensajes: { de: 'cliente' | 'bot' | 'vendedor'; texto: string }[] }[]
  } | null
  catalogo: {
    titulo: string
    texto: string
    moneda: string
    categorias: { nombre: string; items: { nombre: string; descripcion: string; precio: number | null }[] }[]
  } | null
  pasos: { titulo: string; items: { titulo: string; texto: string }[] }
  preguntas: { titulo: string; items: { pregunta: string; respuesta: string }[] }
  contacto: { titulo: string; texto: string; boton: string }
  /** Con material del cliente (0039): índice de la foto de la portada y las que van en la galería */
  portada?: number | null
  /** Banda de cifras debajo de la portada ("6 · personas", "85° · stufa a legna") */
  numeros?: { valor: string; etiqueta: string }[]
  /** Secciones editoriales (imagen o video + texto + puntos), alternadas: la experiencia, el proyecto, los materiales, las unidades… */
  secciones?: {
    titulo: string
    texto: string
    puntos: { titulo: string; texto: string }[]
    etiquetas: string[]
    indice: number | null
    path?: string | null
    /** "Del dibujo a la obra": la sección pasa a un recorrido con el scroll (lo carga un socio o una migración; rehacer lo conserva) */
    recorrido?: {
      pasos: {
        titulo: string
        texto: string
        path: string
        /** Cómo entra la etapa: dibujo, grietas, entrar (por la puerta), alejar (por la ventana) o viaje (por las paradas del mapa) */
        efecto?: 'dibujo' | 'grietas' | 'entrar' | 'alejar' | 'viaje' | null
        /** El video avanza con el scroll */
        scrub?: boolean | null
        /** Punto por donde se entra o se sale ("50% 45%") */
        origen?: string | null
        /** Las etiquetas de la sección aparecen en esta etapa */
        materiales?: boolean | null
      }[]
    } | null
  }[]
  /** Ruta de la foto de la portada y de cada foto de la galería (la pone la función; manda sobre el índice) */
  portada_path?: string | null
  galeria_titulo?: string
  galeria?: { indice: number; titulo: string; texto: string; path?: string }[]
  plantilla?: PlantillaDemo
  /** Inmobiliaria: unidades con disponibilidad y plan de pago */
  unidades?: {
    titulo: string
    texto: string
    moneda: string
    financiacion: { anticipo_pct: number; cuotas: number; texto: string }
    items: UnidadDemo[]
  } | null
  /** Inmobiliaria: avance de obra */
  avance?: {
    titulo: string
    texto: string
    entrega: string
    etapas: { nombre: string; estado: 'hecho' | 'en_curso' | 'pendiente'; fecha: string; porcentaje: number }[]
  } | null
  /** Arquitectura: obras del estudio */
  obras?: {
    titulo: string
    texto: string
    items: { nombre: string; lugar: string; anio: string; tipo: string; texto: string; indice: number; path?: string | null }[]
  } | null
}
/** Una imagen del cliente subida a la demo (bucket público "demos") */
export interface MaterialDemo {
  /** La imagen (si es un video, su primer cuadro: es lo que mira Claude) */
  path: string
  /** Si el material es un video, su archivo (mp4/mov/webm) */
  video?: string | null
  /** Quién lo subió: el socio desde el hub o el cliente desde su link de revisión */
  de?: 'socio' | 'cliente'
  nombre?: string
  ancho?: number | null
  alto?: number | null
}
/** Proveedor de videos 3D: Runway, Higgsfield o Hailuo (MiniMax) (los viejos, sin proveedor, son de Runway) */
export type ProveedorVideo = 'runway' | 'higgsfield' | 'minimax'
export const PROVEEDORES_VIDEO: ProveedorVideo[] = ['runway', 'higgsfield', 'minimax']
export const NOMBRE_PROVEEDOR_VIDEO: Record<ProveedorVideo, string> = { runway: 'Runway', higgsfield: 'Higgsfield', minimax: 'Hailuo' }
/** Los proveedores con clave y crédito (tolera una función vieja que no informe alguno) */
export const proveedoresDisponibles = (p: Partial<ProveedoresVideo> | null) => PROVEEDORES_VIDEO.filter((k) => p?.[k]?.disponible)
/** "Comparar los dos" / "Comparar los tres" */
export const textoComparar = (n: number) => `Comparar los ${n === 2 ? 'dos' : n === 3 ? 'tres' : n}`
/** Clave y créditos de cada proveedor de videos 3D (`creditos` null = no lo informa) */
export type ProveedoresVideo = Record<ProveedorVideo, { configurado: boolean; creditos: number | null; disponible: boolean }>
/** Video 3D hecho con IA a partir de una imagen del material */
export interface VideoDemo {
  id: string
  imagen: string
  estado: 'generando' | 'listo' | 'error'
  tarea?: string
  proveedor?: ProveedorVideo
  /** Pedidos juntos en varios proveedores para comparar: comparten grupo hasta que el socio elige uno */
  grupo?: string
  elegido?: boolean
  path?: string
  error?: string
  creado?: string
}

/** Los videos que se muestran: de cada comparación, el elegido o (mientras no se elige) el primero listo */
export function videosVisibles(videos: VideoDemo[]): VideoDemo[] {
  return videos.filter((v) => {
    if (!v.grupo) return true
    const grupo = videos.filter((x) => x.grupo === v.grupo)
    const elegido = grupo.find((x) => x.elegido)
    if (elegido) return elegido.id === v.id
    return grupo.find((x) => x.estado === 'listo')?.id === v.id
  })
}
/** Renders con IA (0077): de un plano, boceto o foto de obra a una foto hiperrealista de cada ambiente */
export type ProveedorRender = 'gemini' | 'openai'
export const NOMBRE_PROVEEDOR_RENDER: Record<ProveedorRender | 'manual', string> = { gemini: 'Gemini', openai: 'OpenAI', manual: 'a mano' }
export interface RenderDemo {
  id: string
  ambiente: string
  vista: string
  /** El pedido que se le hizo a la IA (el mismo que se copia para ChatGPT) */
  pedido: string
  /** El plano, boceto o foto de obra del que sale */
  base: string
  estado: 'generando' | 'listo' | 'error'
  proveedor: ProveedorRender | 'manual'
  path?: string
  error?: string
  creado: string
}
/** Un render que sigue "generando" a los 6 minutos se cortó */
export const renderColgado = (r: RenderDemo) => r.estado === 'generando' && Date.now() - new Date(r.creado).getTime() > 6 * 60_000
/** Un cambio pedido sobre la demo (por el socio o por el cliente desde su link de revisión) */
export interface RevisionDemo {
  id: string
  fecha: string
  autor: 'socio' | 'cliente'
  nombre?: string | null
  notas: string
  links: string[]
  material: string[]
  /** Hay una versión anterior guardada para volver atrás */
  restaurable?: boolean
  /** Lo que no se pudo importar de Google Drive */
  avisos?: string[]
}
export interface DemoArmada {
  id: string
  /** La variante con la que se armó (sale de contenido.plantilla) */
  plantilla?: PlantillaDemo | null
  prospecto_id: string
  solucion: string
  servicio: string | null
  titulo: string | null
  estado: 'armando' | 'lista' | 'error'
  error: string | null
  token_publico: string
  ficha_id: string | null
  pedido_por: string | null
  material: MaterialDemo[]
  videos: VideoDemo[]
  /** Renders con IA (0077) */
  renders: RenderDemo[]
  instrucciones: string | null
  /** Link de revisión para el cliente (/r/:token_revision): ve la demo, sube material y deja notas */
  token_revision: string
  revisiones: RevisionDemo[]
  created_at: string
  updated_at: string
}

// ---------------------------------------------------------------------------
// Herramientas (0041): productos de brixx que se venden por suscripción
// ---------------------------------------------------------------------------
export type EstadoHerramienta = 'idea' | 'en_desarrollo' | 'beta' | 'lista' | 'pausada'
export type CobroHerramienta = 'suscripcion' | 'unico' | 'mixto'
export type EstadoFuncion = 'hecho' | 'en_curso' | 'pendiente'
export interface FuncionHerramienta {
  titulo: string
  detalle: string
  estado: EstadoFuncion
}
export interface Herramienta {
  id: string
  nombre: string
  /** Para quién es */
  publico: string | null
  /** Qué hace, en una línea */
  resumen: string | null
  /** Qué le resuelve al cliente y por qué paga todos los meses */
  problema: string | null
  funciones: FuncionHerramienta[]
  estado: EstadoHerramienta
  cobro: CobroHerramienta
  /** Servicio del catálogo con los precios */
  servicio_id: string | null
  /** Demo o app */
  url: string | null
  notas: string | null
  orden: number
  /** Ofrece cuentas de prueba (portal /estudio/:clave, 0097): el panel de redes */
  cuentas_prueba?: boolean
  created_at: string
  updated_at: string
}
export type HerramientaInput = Omit<Herramienta, 'id' | 'created_at' | 'updated_at'>

// ---------------------------------------------------------------------
// Plantillas 3D: cartas para bares y tiendas (0050, tabla cartas; plantillas por rubro y personalizadas desde la 0088)
// ---------------------------------------------------------------------
export type EstadoPieza = 'generando' | 'listo' | 'error'
/** Foto, video o modelo 3D de un plato (lo escribe la función "agentes") */
export interface PiezaCarta {
  estado: EstadoPieza
  path?: string | null
  /** Modelo 3D para iPhone (.usdz), si el proveedor lo da */
  path_ios?: string | null
  proveedor?: string | null
  tarea?: string | null
  progreso?: number | null
  error?: string | null
  /** Foto propia (subida), no generada */
  real?: boolean
  creado?: string
}
export interface PlatoCarta {
  id: string
  categoria: string
  nombre: string
  descripcion: string
  precio: number | null
  /** Tiendas (0052): el lado más largo del producto real, en cm (para verlo a tamaño real) */
  medida?: number | null
  /** Indicación de la foto para el modelo de imágenes (en inglés) */
  indicacion: string
  foto?: PiezaCarta | null
  video?: PiezaCarta | null
  modelo?: PiezaCarta | null
  /** De dónde salió (0099): "web" = producto real de la web de la marca; "muestra" = muestra en 3D de brixx que se conserva de la plantilla */
  origen?: 'web' | 'muestra' | null
  /** Link al producto en la web de la marca */
  url?: string | null
  /** Foto sin fondo (0101): pendiente | procesando | listo | error, y la foto de antes */
  recorte?: 'pendiente' | 'procesando' | 'listo' | 'error' | null
  recorte_desde?: string | null
  recorte_error?: string | null
  foto_original?: string | null
}
export type MonedaCarta = 'ARS' | 'USD' | 'EUR'
/** bar: carta de bar o restaurante; tienda: catálogo de e-commerce (0052) */
export type TipoCarta = 'bar' | 'tienda'
/** Diseño público de una tienda (0054): running (marca de deporte) o urbana (ropa urbana: perchero y looks) */
export type DisenoTienda = 'running' | 'urbana'
/** Tienda urbana (0054): una foto de cuerpo entero con un outfit y las prendas que tiene puestas */
export interface LookTienda {
  id: string
  nombre: string
  /** Ruta en el bucket ({carta}/real-look-….jpg) */
  foto: string
  /** Ids de los productos (platos) del look */
  productos: string[]
}
/** Tiendas (0053): una foto de campaña con IA (persona usando el producto en un paisaje), en dos formatos */
export interface EscenaCampana {
  /** 'portada' o el nombre de la categoría */
  clave: string
  indicacion: string
  producto?: string | null
  /** Para la compu (16:9) */
  ancha?: PiezaCarta | null
  /** Para el celular (9:16) */
  alta?: PiezaCarta | null
}
export interface Carta {
  id: string
  prospecto_id: string | null
  /** Plantilla general por rubro (Plantillas 3D, sin ficha en Demos web); false = personalizada para una marca (0088) */
  es_plantilla: boolean
  /** Rubro o industria ("Hamburguesería", "Running"…) */
  rubro: string | null
  /** La plantilla de la que salió una personalizada */
  plantilla_id: string | null
  nombre: string
  tipo: TipoCarta
  diseno: DisenoTienda
  pedido: string | null
  titulo: string | null
  subtitulo: string | null
  moneda: MonedaCarta
  whatsapp: string | null
  /** fondo, superficie, acento, texto */
  paleta: string[]
  platos: PlatoCarta[]
  /** Tiendas: fotos de campaña (portada y las primeras categorías) */
  campana: EscenaCampana[]
  /** Tienda urbana: looks para "Probate el look" */
  looks: LookTienda[]
  estado: 'armando' | 'lista' | 'error'
  error: string | null
  token_publico: string
  ficha_id: string | null
  pedido_por: string | null
  /** Personalizada para una marca (0099): su Instagram y su web actual, y lo que los agentes encontraron */
  instagram?: string | null
  web?: string | null
  /** Tienda (0101): el logo de la marca (de su Instagram o subido) y una foto del local para el fondo del perchero */
  logo?: string | null
  fondo?: string | null
  fuentes?: {
    instagram: { usuario: string; seguidores: number } | null
    web: { plataforma: string | null; productos: number } | null
    avisos: string[]
    fecha: string
  } | null
  created_at: string
  updated_at: string
}
/** Lo que devuelve carta_publica(token): solo lo listo */
export interface PlatoPublico {
  id: string
  categoria: string
  nombre: string
  descripcion: string
  precio: number | null
  medida: number | null
  foto: string | null
  video: string | null
  modelo: string | null
  modelo_ios: string | null
}
export interface CartaPublica {
  nombre: string
  tipo: TipoCarta
  titulo: string
  subtitulo: string | null
  moneda: MonedaCarta
  whatsapp: string | null
  paleta: string[]
  platos: PlatoPublico[]
  /** Fotos de campaña listas (rutas en el bucket) */
  campana?: { clave: string; ancha: string | null; alta: string | null }[]
  diseno?: DisenoTienda
  looks?: LookTienda[]
  /** 0101: logo de la marca y foto del local (rutas en el bucket) */
  logo?: string | null
  fondo?: string | null
}

/** "Ver" y "Empezar" de una solución de la carpeta (0064): el flujo paso a paso y el checklist de implementación */
export type QuienSolucion = 'cliente' | 'brixx' | 'sistema' | 'equipo'
export interface SolucionTrabajo {
  id: string
  prospecto_id: string
  /** El texto de la solución sin "Etapa N:" */
  solucion: string
  servicio: string | null
  flujo: { resumen: string; pasos: { titulo: string; detalle: string; quien: QuienSolucion }[]; resultado: string } | null
  checklist: { tarea: string; detalle: string; quien: QuienSolucion; plazo: string; hecho: boolean }[] | null
  creado_por: string | null
  created_at: string
  updated_at: string
}

/** Panel de redes de una marca (0093, skill panel-redes = herramienta "Estudio de contenido con IA") */
export interface PanelRedes {
  id: string
  prospecto_id: string | null
  propio: boolean
  token: string
  estado: 'pendiente' | 'trabajando' | 'listo' | 'error'
  error: string | null
  updated_at: string
}

/** El config.json de la skill panel-redes (assets/example_config.json), con las imágenes como URLs */
export interface ConfigPanelRedes {
  brand: string
  handle: string
  tagline: string
  key: string
  colors: { ink: string; cream: string; gold: string; gold2: string; goldd: string; dark: string }
  logo: string
  hero_photo: string
  nonService?: string[]
  snapshot?: { at: string; likes_comments: Record<string, [number, number]> }
  posts: { n: number; name: string; file: string; hook: string; caption: string; tags: string; img: string; date?: string; link?: string; slides?: string[]; video?: string; estado?: 'pendiente' | 'programado' }[]
  est: Record<string, [number, number, number, string, string]>
  hooks: Record<string, string[]>
  default_date?: string
  seguidores?: number
  /** "Lo que funciona en tu rubro": del último análisis de Competencia y contenido (sin él, la tarjeta no va) */
  competencia?: { fecha?: string; funciona: { usuario?: string; que: string; ejemplo?: string }[]; tendencias?: { titulo: string; detalle?: string }[] } | null
}

/** Cuenta de prueba del panel de redes (0097): el creador entra con /estudio/<clave> y arma hasta `tope` sub-paneles */
export interface EstudioCuenta {
  id: string
  nombre: string
  clave: string
  tope: number
  activa: boolean
  notas: string | null
  created_at: string
  updated_at: string
}

/** Publicación del Instagram de brixx (sección Redes, 0103): un socio la programa y el hub la sube sola a su hora */
export type EstadoPublicacionRedes = 'borrador' | 'programada' | 'publicando' | 'publicada' | 'error'
/** Mejora o corrección que un socio escribió con "Editar" en un post del panel de redes de brixx (0104) */
export interface CorreccionRedes {
  id: string
  post: number
  nombre: string
  texto: string
  estado: 'pendiente' | 'hecha'
  por: string | null
  created_at: string
  hecha_at: string | null
}

export interface PublicacionRedes {
  id: string
  imagenes: { path: string }[]
  caption: string
  programada_para: string | null
  estado: EstadoPublicacionRedes
  error: string | null
  ig_media_id: string | null
  permalink: string | null
  publicada_at: string | null
  /** aprobado: un post propuesto del panel que un socio aprobó (sus imágenes son archivos del sitio) */
  origen: { post?: number; hook?: string; aprobado?: boolean } | null
  creado_por: string | null
  created_at: string
  updated_at: string
}

/** Contenido de un cliente (0106): borrador (solo socios) → propuesta → aprobada → publicada; cambios = pidió algo; idea = la propuso él */
export type EstadoContenido = 'idea' | 'borrador' | 'propuesta' | 'cambios' | 'aprobada' | 'publicando' | 'publicada' | 'error'
export interface PiezaContenido {
  id: string
  panel_id: string
  titulo: string
  /** rutas en el bucket público "contenido"; un reel es el mp4 y su portada */
  medios: { path: string }[]
  caption: string
  fecha: string | null
  estado: EstadoContenido
  pedido: string | null
  respondida_at: string | null
  error: string | null
  ig_media_id: string | null
  permalink: string | null
  publicada_at: string | null
  creado_por: string | null
  created_at: string
  updated_at: string
}

/** El panel de un cliente visto desde Contenido de clientes */
export interface PanelContenido {
  id: string
  token: string
  estado: PanelRedes['estado']
  instagram: string | null
  ig_user_id: string | null
  publicar_solo: boolean
  prospecto_id: string
  logo: string | null
  prospectos: { nombre: string; empresa: string | null; instagram: string | null; telefono: string | null } | null
}
