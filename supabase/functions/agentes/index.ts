// Edge Function "agentes": los agentes de Jarvis que trabajan solos (programados) o a pedido.
//
// Pedidos (POST JSON):
//   { accion: "tic" }                          → corre lo que toque ahora (lo llama el programador de la base
//                                                cada 15 min con su token, o el hub al abrirse) → { ok, corridos }
//   { accion: "correr", agente, reunion_id?, prospecto_id?, grabacion_id?, parametros? }
//                                              → corre un agente ya (a pedido de un socio) → { ok, id?, resumen? }
//   { accion: "introduccion_propuesta", prospecto_id, etapas? } → solo la introducción de una propuesta nueva (no guarda) → { introduccion }
//   { accion: "flujo_solucion", prospecto_id, solucion, servicio?, rehacer? } → flujo paso a paso de la solución ("Ver") → { fila }
//   { accion: "empezar_solucion", prospecto_id, solucion, servicio?, rehacer? } → checklist de implementación ("Empezar") → { fila }
//   { accion: "textos_propuesta", id, fondo? } → escribe los textos de la propuesta de esa cotización (formato Alcione);
//                                              con fondo: true responde enseguida y lo hace en segundo plano
//   { accion: "estimar_precios", prospecto_id, todas? } → estima en segundo plano el costo de las soluciones de la carpeta
//                                              (mercado + tipo de intervención); responde enseguida { estimando }
//   { accion: "corregir_propuesta", id, hoja, pedido, visibles? } → corrige los textos de la propuesta (botón "Corregir con IA",
//                                              en la hoja donde está el socio) → { respuesta, cambios, antes }
//   { accion: "redes_estado" | "redes_publicar", id | "redes_texto", idea, imagen? } → Instagram de brixx: conexión, publicar ya, texto con Claude (el tic publica lo programado)
//   { accion: "contenido_panel", prospecto_id | "contenido_conectar", panel_id | "contenido_publicar", id | "contenido_texto", panel_id, idea, imagen? }
//                                              → contenido de clientes (0106): panel, conexión de su Instagram, publicar lo aprobado y escribir
//   { accion: "reel_voz", audio } → { id } · "reel_palabras", id → { estado, palabras } · "reel_plan", panel_id, clips, palabras, cuadros, indicacion?, anterior? }
//                                              → reels editados solos (0107): transcribe y decide los cortes; el video lo arma el navegador
//   { accion: "panel_redes", prospecto_id | propio | token, rehacer? } → panel de redes de la marca (skill panel-redes):
//                                              lee su Instagram, Claude escribe potencial y hooks → paneles_redes { estado, token }
//   { accion: "redes_propuesta", id, rehacer? } → hoja "Tus redes hoy frente a tu rubro": copia el último informe de
//                                              contenido del cliente a propuesta.redes o arranca el agente → { estado, motivo? }
//   { accion: "restaurar_textos_propuesta", id, textos } → "Deshacer": deja los textos como estaban (`antes`)
//   { accion: "meta_diagnostico", usuario? } → qué permisos tiene el token, qué ve y si puede leer cuentas (sin mostrar el token)
//   { accion: "instagram", prospecto_id?, usuario? } → lee la cuenta de Instagram (API de Meta), guarda la foto del momento → { perfil }
//   { accion: "continuar_contenido", id }     → segundo paso de Competencia y contenido (se llama sola)
//   { accion: "continuar_meta", id }           → segundo paso de la campaña de Meta Ads (se llama sola)
//   { accion: "estado" }                       → agentes, última corrida y si el programador está andando
//   { accion: "armar_demo", prospecto_id, solucion, servicio? } → Claude arma el contenido de una demo para esa solución
//                                              (en segundo plano; queda en demos_armadas y como ficha en Demos web) → { ok, id }
//   { accion: "rehacer_demo", id, material?, instrucciones? } → la rehace mirando el material del cliente (fotos, bocetos…)
//   { accion: "video_demo", id, path, indicacion?, proveedor? } → video 3D de una foto con Runway, Higgsfield y/o Hailuo (el que
//                                                 tenga clave y crédito; proveedor = runway | higgsfield | minimax | ambos = todos para comparar) → { ok, videos, avisos }
//   { accion: "videos_demo", id }               → cómo van los videos 3D; los listos se guardan en el bucket → { videos, proveedores }
//   { accion: "proveedores_video" }             → clave y créditos de Runway, Higgsfield y Hailuo → { proveedores }
//   { accion: "elegir_video_demo", id, video_id } → de dos videos comparados, se queda con ese y borra el otro → { videos }
//   { accion: "restaurar_demo", id, revision_id } → vuelve al contenido de antes de ese cambio
//   Renders con IA (renders.ts, 0077): "proveedores_render" → Gemini / OpenAI con clave; "ambientes_render" {id, base} → los ambientes
//   que Claude ve en el plano; "pedidos_render" {ambientes, estilo, luz, gente} → el texto para copiar en ChatGPT; "renderizar" {id, base,
//   ambientes, estilo, luz, gente, cambio?, referencias?, proveedor?} → los pide en segundo plano; "render_manual" {id, base, ambiente, vista,
//   pedido, path} → suma la foto hecha a mano; "borrar_render" {id, render_id}
//   { accion: "importar_drive", id, url }      → copia las fotos y videos de un link de Google Drive al bucket de la demo
//                                                (no la rehace: el hub los suma a la lista) → { material, avisos }
//   { accion: "oportunidades", region?, enfoque? } → oportunidades potenciales de la región (Tucumán por defecto): rubros,
//                                                zona, qué ofrecerles, mensaje para calentar y sus negocios en el mapa → { ok, id }
//   { accion: "continuar_oportunidades", id }  → segundo paso de las oportunidades (se llama sola)
//   Plantillas 3D: carta para bares y tienda (cartas.ts): { accion: "armar_carta", nombre, tipo? (bar | tienda), diseno? (running | urbana), es_plantilla?, rubro?, plantilla_id?, pedido?, prospecto_id?, instagram?, web?, moneda?, whatsapp?, fotos? } → { ok, id }
//   (Claude escribe la carta y, con fotos, larga la foto de cada plato; con instagram y web, lee la identidad de la marca y TODOS
//   los productos de su web, y conserva las muestras en 3D de la plantilla); "foto_plato" / "video_plato" / "modelo_plato" {id, plato_id};
//   "carta_estado" {id} (consulta lo que está en camino, platos y campaña, y guarda lo listo); "campana_carta" {id, clave?, pedido?}
//   (fotos de campaña de una tienda: portada y 2 categorías, ancha y alta; en segundo plano); "editar_platos" {id, platos}; "foto_real_plato"
//   {id, plato_id, path}; "identidad_carta" {id, pisar?} (logo y foto del local desde su Instagram); "logo_carta" / "fondo_carta" {id, path | null};
//   "fondos_carta" {id, ids?} (prendas sin fondo con IA, en segundo plano); "deshacer_fondo_plato" {id, plato_id}; "foto_real_campana" {id, clave, formato (ancha | alta), path}; "looks_carta" {id, looks: [{id, nombre, foto, productos}]}; "modelo_real_plato" {id, plato_id, path (.glb), path_ios? (.usdz)}; "modelos_carta" {id} (el 3D de todos los productos que no lo tienen, en alta); "proveedores_carta" → qué hay para fotos, videos y modelos 3D
//   { accion: "demo_propiedad", busqueda_id, indice } → de una propiedad que encontró Jarvis en el mapa: carpeta de la
//                                                  inmobiliaria + demo inmobiliaria con las fotos del aviso
// armar_demo y rehacer_demo aceptan además plantilla (general | arquitectura | inmobiliaria) y drive (links de Drive).
// También la llama el conector de Claude (función "conector", firmada con x-brixx-conector).
// Sin sesión (link de revisión del cliente, validado por su token): revision_subida y revision_enviar (revision.ts)
// Sin sesión (portal de prueba del panel de redes, validado por la clave de la cuenta): estudio_estado, estudio_subida,
// estudio_guardar, estudio_rehacer y estudio_borrar (estudio.ts)
//
// Programados: preparador (brief antes de cada reunión), postventa (semanal), monitor (cada hora),
// cobranzas (diario), financiero y ventas (mensuales). A pedido, desde la carpeta del cliente: propuesta (cotización en borrador +
// mensaje), auditor (redes y web) y meta_ads (propuesta de campaña). Solo LEEN el hub y escriben su
// informe (la propuesta, además, deja la cotización en BORRADOR): nunca le mandan nada a un cliente ni
// tocan Meta. Usa ANTHROPIC_API_KEY (el monitor no la necesita).
import {
  conectarPanel,
  contenidoVencido,
  estadoRedes,
  publicacionesVencidas,
  publicarContenido,
  publicarContenidos,
  publicarUna,
  publicarVencidas,
  textoPublicacion,
} from './publicar.ts'
import { estadoVozReel, type PedidoPlan, planReel, vozReel } from './reel.ts'
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { ahoraAR, nuevoContexto, type Contexto } from './comun.ts'
import { correrMonitor } from './monitor.ts'
import { correrCobranzas } from './cobranzas.ts'
import { correrPostventa } from './postventa.ts'
import { prepararReunion, proximaReunion, reunionesPorPreparar } from './preparador.ts'
import { armarPropuesta } from './propuesta.ts'
import { armarTextosPropuesta, escribirIntroduccion } from './textos.ts'
import { corregirPropuesta, restaurarTextos } from './corregir.ts'
import { estimarPrecios, marcarEstimando } from './precios.ts'
import { buscarMedia } from './media.ts'
import { describirClientes } from './descripciones.ts'
import { sincronizarPropuestas } from './sincronizar.ts'
import { empezarSolucion, verFlujo } from './soluciones.ts'
import { armarContenido, empezarContenido, leerParametrosContenido } from './contenido.ts'
import { redesPropuesta } from './redes.ts'
import { panelContenido, pedirPanel } from './panel.ts'
import { diagnosticoMeta, ErrorMeta, metaConfigurado, usuarioInstagram } from '../asistente/meta.ts'
import { auditar } from './auditor.ts'
import { armarMeta, empezarMeta, leerParametros } from './meta.ts'
import { correrFinanciero } from './financiero.ts'
import { correrVentas } from './ventas.ts'
import { armarOportunidades, empezarOportunidades, REGION_POR_DEFECTO } from './oportunidades.ts'
import { armarDemo, esPlantilla, MAX_MATERIAL, urlDemos, type Material } from './demo.ts'
import { driveConfigurado, esLinkDrive, importarDrive } from './drive.ts'
import { accionRevision, limpiarMaterial, nuevoCambio } from './revision.ts'
import { accionEstudio } from './estudio.ts'
import { indicacionVideo, proporcion } from './runway.ts'
import { consultarEn, NOMBRE, pedirVideos, PROVEEDORES, proveedores, type Proveedor } from './video3d.ts'
import { textoError } from '../asistente/errores.ts'
import {
  ambientesRender,
  elegirProveedor,
  esEstilo,
  esLuz,
  hacerRenders,
  nombreProveedorRender,
  pedidoRender,
  proveedoresRender,
  sumarRenders,
  type OpcionesRender,
  type Render,
} from './renders.ts'
import { carpetaInmobiliaria, copiarFotos, pedidoPropiedad } from './propiedad.ts'
import type { Lugar } from '../asistente/lugares.ts'
import {
  actualizarCampana,
  fotoRealCampana,
  guardarLooks,
  actualizarCarta,
  armarCampana,
  armarCarta,
  editarPlatos,
  fotoReal,
  modeloReal,
  pedirFoto,
  pedirModeloPlato,
  pedirModelosCarta,
  pedirVideoPlato,
  proveedoresCarta,
  type Plato,
} from './cartas.ts'
import { deshacerRecorte, identidadInstagram, pedirRecortes, procesarRecortes } from './tiendaIdentidad.ts'

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined

const URL_SUPABASE = Deno.env.get('SUPABASE_URL')!
const ANON = Deno.env.get('SUPABASE_ANON_KEY')!
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const admin: SupabaseClient = createClient(URL_SUPABASE, SERVICE, { auth: { persistSession: false } })

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'content-type': 'application/json' } })

const AGENTES = ['preparador', 'postventa', 'monitor', 'cobranzas', 'propuesta', 'auditor', 'meta_ads', 'contenido', 'financiero', 'ventas'] as const
type Agente = (typeof AGENTES)[number]
/** Los que necesitan Claude (el monitor no) */
const CON_IA: Agente[] = ['preparador', 'postventa', 'cobranzas', 'propuesta', 'auditor', 'meta_ads', 'contenido', 'financiero', 'ventas']
/** Los que trabajan sobre un cliente puntual */
const POR_CLIENTE: Agente[] = ['propuesta', 'auditor', 'meta_ads', 'contenido']

async function hmac(texto: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(SERVICE), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(texto))
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, '0')).join('')
}

/** Quién llama: un socio (con su sesión), el conector de Claude (firmado) o el programador de la base (con el token interno) */
async function quien(req: Request): Promise<{ socio: string | null; interno?: boolean } | null> {
  // La función "grabaciones", al rearmar una carpeta, pide la estimación de costos sin sesión de socio:
  // firma interna (la misma de los videos automáticos, videos/auto.ts), que solo tienen las funciones
  const interno = req.headers.get('x-brixx-interno')
  if (interno) return interno === (await hmac('brixx:videos-interno')) ? { socio: null, interno: true } : null
  const conector = req.headers.get('x-brixx-conector')
  if (conector) return conector === (await hmac('conector-agentes')) ? { socio: 'Claude (conector)' } : null
  const token = req.headers.get('x-agentes-token')
  if (token) {
    const { data } = await admin.rpc('agentes_token_valido', { t: token })
    return data === true ? { socio: null } : null
  }
  const auth = req.headers.get('Authorization')
  if (!auth) return null
  const cliente = createClient(URL_SUPABASE, ANON, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } })
  const [{ data: ok, error }, { data: user }] = await Promise.all([cliente.rpc('es_miembro'), cliente.auth.getUser()])
  if (error || ok !== true || !user.user?.email) return null
  // Deja anotada la dirección de las funciones, para que el programador de la base sepa a dónde llamar
  admin.rpc('agentes_guardar_url', { u: `${URL_SUPABASE}/functions/v1` }).then(
    () => {},
    () => {},
  )
  return { socio: user.user.email }
}

const enSegundoPlano = (p: Promise<unknown>) => {
  const seguro = p.catch((e) => console.error('Agente con error:', e))
  if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(seguro)
  return seguro
}

const hayClaude = () => Boolean(Deno.env.get('ANTHROPIC_API_KEY'))

/**
 * Se queda con la corrida de un agente si ya le toca (marca la hora antes de correr, así dos avisos
 * juntos no lo corren dos veces). `desde`: solo si la última corrida fue antes de esa fecha.
 */
async function tomarTurno(agente: Agente, desde: Date): Promise<boolean> {
  const { data } = await admin
    .from('agentes_config')
    .update({ ultima_corrida: new Date().toISOString(), ultimo_estado: 'Trabajando…' })
    .eq('agente', agente)
    .eq('activo', true)
    .or(`ultima_corrida.is.null,ultima_corrida.lt.${desde.toISOString()}`)
    .select('agente')
  return Boolean(data?.length)
}

/** Corre lo que toque ahora. Devuelve qué arrancó. */
async function tic(ctx: Contexto): Promise<string[]> {
  const { data: config } = await admin.from('agentes_config').select('agente, activo, hora, ultima_corrida')
  const cfg = new Map((config ?? []).map((c) => [c.agente as string, c]))
  const { fecha, hora } = ahoraAR()
  const inicioDeHoy = new Date(`${fecha}T00:00:00-03:00`)
  const corridos: string[] = []

  // Monitor: cada hora
  if (cfg.get('monitor')?.activo && (await tomarTurno('monitor', new Date(Date.now() - 55 * 60_000)))) {
    corridos.push('monitor')
    enSegundoPlano(correrMonitor(ctx))
  }
  // Redes: las publicaciones programadas que ya llegaron a su hora (no necesitan a Claude)
  const vencidas = await publicacionesVencidas(ctx).catch(() => [])
  if (vencidas.length) {
    corridos.push(`redes:${vencidas.length}`)
    enSegundoPlano(publicarVencidas(ctx, vencidas))
  }
  // Contenido de clientes: lo que aprobaron, de las cuentas conectadas con "Publicar solo" prendido
  const deClientes = await contenidoVencido(ctx).catch(() => [])
  if (deClientes.length) {
    corridos.push(`contenido:${deClientes.length}`)
    enSegundoPlano(publicarContenidos(ctx, deClientes))
  }
  if (!hayClaude()) return corridos

  // Preparador: las reuniones que arrancan en la próxima hora y media (hasta 2 por aviso)
  if (cfg.get('preparador')?.activo) {
    for (const r of (await reunionesPorPreparar(ctx)).slice(0, 2)) {
      const p = await prepararReunion(ctx, r, false)
      if (p) {
        corridos.push(`preparador:${r.id}`)
        enSegundoPlano(p.trabajo)
      }
    }
  }
  // Cobranzas: una vez por día, desde la hora elegida
  const cob = cfg.get('cobranzas')
  if (cob?.activo && hora >= Number(cob.hora ?? 8) && (await tomarTurno('cobranzas', inicioDeHoy))) {
    corridos.push('cobranzas')
    enSegundoPlano(correrCobranzas(ctx, false))
  }
  // Postventa: una vez por semana, desde la hora elegida
  const pv = cfg.get('postventa')
  if (pv?.activo && hora >= Number(pv.hora ?? 8) && (await tomarTurno('postventa', new Date(inicioDeHoy.getTime() - 6 * 864e5)))) {
    corridos.push('postventa')
    enSegundoPlano(correrPostventa(ctx, false))
  }
  // Analistas: una vez por mes, desde el día 1 a la hora elegida
  const inicioDelMes = new Date(`${fecha.slice(0, 7)}-01T00:00:00-03:00`)
  for (const [agente, correr] of [
    ['financiero', correrFinanciero],
    ['ventas', correrVentas],
  ] as const) {
    const c = cfg.get(agente)
    if (c?.activo && hora >= Number(c.hora ?? 9) && (await tomarTurno(agente, inicioDelMes))) {
      corridos.push(agente)
      enSegundoPlano(correr(ctx, false))
    }
  }
  return corridos
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405)

  let body: {
    accion?: string
    agente?: string
    reunion_id?: string
    prospecto_id?: string
    grabacion_id?: string
    parametros?: Record<string, unknown>
    id?: string
    solucion?: string
    servicio?: string
    material?: Material[]
    instrucciones?: string
    path?: string
    indicacion?: string
    revision_id?: string
    plantilla?: string
    drive?: string[]
    url?: string
    region?: string
    enfoque?: string
    proveedor?: string
    video_id?: string
    busqueda_id?: string
    indice?: number
    base?: string
    ambientes?: unknown
    estilo?: string
    luz?: string
    gente?: string
    cambio?: string
    referencias?: unknown
    render_id?: string
    ambiente?: string
    vista?: string
    pedido?: string
  }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Pedido inválido' }, 400)
  }

  // Link de revisión del cliente: sin sesión, lo valida el token de revisión de la demo
  if (body.accion === 'revision_subida' || body.accion === 'revision_enviar') {
    try {
      const ctxCliente = nuevoContexto(admin, null)
      return await accionRevision(
        admin,
        body as Record<string, unknown>,
        json,
        (id, drive) => enSegundoPlano(armarDemo(ctxCliente, id, { drive, de: 'cliente' })),
        hayClaude(),
      )
    } catch (e) {
      console.error('revisión', e)
      return json({ error: e instanceof Error ? e.message : 'Error' }, 500)
    }
  }

  // Portal de prueba del panel de redes: sin sesión, lo valida la clave de la cuenta
  if (typeof body.accion === 'string' && body.accion.startsWith('estudio_')) {
    try {
      return await accionEstudio(admin, body as Record<string, unknown>, json, enSegundoPlano, hayClaude())
    } catch (e) {
      console.error('portal de redes', e)
      return json({ error: e instanceof Error ? e.message : 'Error' }, 500)
    }
  }

  const llamador = await quien(req)
  if (!llamador) return json({ error: 'No autorizado' }, 401)
  const ctx = nuevoContexto(admin, llamador.socio)
  const plantilla = esPlantilla(body.plantilla) ? body.plantilla : null
  const drive = (Array.isArray(body.drive) ? body.drive : [])
    .map((l) => String(l ?? '').trim())
    .filter(esLinkDrive)
    .slice(0, 5)

  try {
    if (body.accion === 'tic') return json({ ok: true, corridos: await tic(ctx) })

    if (body.accion === 'estado') {
      const [{ data: config }, programados] = await Promise.all([
        admin.from('agentes_config').select('*'),
        createClient(URL_SUPABASE, ANON, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } }, auth: { persistSession: false } })
          .rpc('agentes_programados')
          .then((r) => r.data === true),
      ])
      return json({ agentes: config ?? [], programados, claude: hayClaude(), meta: metaConfigurado() })
    }

    if (body.accion === 'meta_diagnostico') {
      if (!llamador.socio) return json({ error: 'Solo a pedido de un socio.' }, 403)
      const b = body as { usuario?: string }
      return json({ ok: true, lineas: await diagnosticoMeta(b.usuario ? usuarioInstagram(b.usuario) : null) })
    }

    if (body.accion === 'instagram') {
      if (!llamador.socio) return json({ error: 'Solo a pedido de un socio.' }, 403)
      if (!metaConfigurado()) return json({ error: 'Falta conectar la API de Meta.', falta: 'meta' }, 503)
      const b = body as { prospecto_id?: string; usuario?: string }
      let usuario = b.usuario ?? null
      if (!usuario && b.prospecto_id) {
        const { data: p } = await admin.from('prospectos').select('instagram').eq('id', b.prospecto_id).maybeSingle()
        usuario = (p?.instagram as string | null) ?? null
      }
      if (!usuario) return json({ error: 'Este cliente no tiene Instagram cargado en su carpeta.' }, 400)
      try {
        const r = await ctx.hub.instagramPerfil(usuario, b.prospecto_id ?? null)
        // Se devuelve también la foto armada, así la carpeta la muestra aunque no se haya podido guardar
        const { metricas, ...datos } = r.perfil
        return json({
          ok: true,
          foto: {
            id: r.foto_id ?? 'sin-guardar',
            prospecto_id: r.prospecto_id,
            red: 'instagram',
            usuario: r.perfil.usuario.toLowerCase(),
            datos,
            metricas,
            created_at: r.created_at ?? new Date().toISOString(),
          },
          error_guardado: r.error_guardado,
        })
      } catch (e) {
        const motivo = e instanceof ErrorMeta ? e.motivo : 'meta'
        return json({ error: textoError(e), motivo }, motivo === 'no_encontrada' ? 404 : 502)
      }
    }

    if (body.accion === 'introduccion_propuesta') {
      const b = body as { prospecto_id?: string; etapas?: unknown }
      if (!llamador.socio || !b.prospecto_id) return json({ error: 'Pedido inválido.' }, 400)
      if (!hayClaude()) return json({ error: 'Falta cargar la clave de Anthropic.', falta: 'anthropic' }, 503)
      const etapas = Array.isArray(b.etapas) ? b.etapas.filter((x): x is string => typeof x === 'string').slice(0, 6) : []
      const introduccion = await escribirIntroduccion(ctx, b.prospecto_id, etapas)
      return json({ introduccion })
    }

    if (body.accion === 'flujo_solucion' || body.accion === 'empezar_solucion') {
      const b = body as { prospecto_id?: string; solucion?: unknown; servicio?: unknown; rehacer?: unknown }
      const solucion = typeof b.solucion === 'string' ? b.solucion.trim().slice(0, 600) : ''
      if (!llamador.socio || !b.prospecto_id || !solucion) return json({ error: 'Pedido inválido.' }, 400)
      if (!hayClaude()) return json({ error: 'Falta cargar la clave de Anthropic.', falta: 'anthropic' }, 503)
      const servicio = typeof b.servicio === 'string' && b.servicio.trim() ? b.servicio.trim().slice(0, 120) : null
      const hacer = body.accion === 'flujo_solucion' ? verFlujo : empezarSolucion
      const fila = await hacer(ctx, b.prospecto_id, solucion, servicio, b.rehacer === true)
      return json({ fila })
    }

    if (body.accion === 'textos_propuesta') {
      if (!llamador.socio || !body.id) return json({ error: 'Pedido inválido.' }, 400)
      if (!hayClaude()) return json({ error: 'Falta cargar la clave de Anthropic.', falta: 'anthropic' }, 503)
      const trabajo = armarTextosPropuesta(ctx, body.id)
      if ((body as { fondo?: boolean }).fondo) {
        enSegundoPlano(trabajo)
        return json({ ok: true })
      }
      await trabajo
      return json({ ok: true })
    }

    if (body.accion === 'estimar_precios') {
      const b = body as { prospecto_id?: string; todas?: boolean }
      if (!(llamador.socio || llamador.interno) || !b.prospecto_id) return json({ error: 'Pedido inválido.' }, 400)
      if (!hayClaude()) return json({ error: 'Falta cargar la clave de Anthropic.', falta: 'anthropic' }, 503)
      const id = b.prospecto_id
      if (!(await marcarEstimando(ctx, id, true))) return json({ estimando: true })
      enSegundoPlano(
        estimarPrecios(ctx, id, { todas: b.todas === true }).catch(async (e) => {
          await marcarEstimando(ctx, id, false)
          throw e
        }),
      )
      return json({ estimando: true })
    }

    // La carpeta cambió de etapas ("Soluciones que le proponemos"): las propuestas abiertas la siguen
    if (body.accion === 'sincronizar_propuestas') {
      const b = body as { prospecto_id?: string }
      if (!llamador.socio || !b.prospecto_id) return json({ error: 'Pedido inválido.' }, 400)
      const { cambiadas, textos } = await sincronizarPropuestas(ctx, b.prospecto_id)
      if (cambiadas.length && hayClaude()) enSegundoPlano(textos)
      return json({ cambiadas })
    }

    if (body.accion === 'corregir_propuesta') {
      const b = body as { id?: string; hoja?: unknown; pedido?: unknown; visibles?: unknown }
      const pedido = typeof b.pedido === 'string' ? b.pedido.trim().slice(0, 1500) : ''
      if (!llamador.socio || !b.id || !pedido) return json({ error: 'Pedido inválido.' }, 400)
      if (!hayClaude()) return json({ error: 'Falta cargar la clave de Anthropic.', falta: 'anthropic' }, 503)
      const visibles = typeof b.visibles === 'string' ? b.visibles.slice(0, 8000) : ''
      return json(await corregirPropuesta(ctx, b.id, typeof b.hoja === 'string' ? b.hoja : '', pedido, visibles))
    }

    // Sección Redes: estado de la conexión, publicar ya una publicación y escribir su texto con Claude
    if (body.accion === 'redes_estado') {
      if (!llamador.socio) return json({ error: 'Solo a pedido de un socio.' }, 403)
      return json(await estadoRedes())
    }
    if (body.accion === 'redes_publicar') {
      const b = body as { id?: string }
      if (!llamador.socio || !b.id) return json({ error: 'Pedido inválido.' }, 400)
      return json(await publicarUna(ctx, b.id, true))
    }
    if (body.accion === 'redes_texto') {
      const b = body as { idea?: string; imagen?: string }
      if (!llamador.socio) return json({ error: 'Solo a pedido de un socio.' }, 403)
      const idea = String(b.idea ?? '').trim()
      if (!idea) return json({ error: 'Contame de qué es la publicación.' }, 400)
      if (!hayClaude()) return json({ error: 'Falta cargar la clave de Anthropic.' }, 503)
      const imagen = typeof b.imagen === 'string' && /^pub\/[0-9a-z-]+\.(jpg|jpeg|png)$/.test(b.imagen) ? b.imagen : null
      return json({ caption: await textoPublicacion(ctx, idea, imagen) })
    }

    // Contenido de clientes: crear su panel, conectar su Instagram, publicar ya lo aprobado y escribir un texto
    if (body.accion === 'contenido_panel') {
      const b = body as { prospecto_id?: string }
      if (!llamador.socio || !b.prospecto_id) return json({ error: 'Falta el cliente.' }, 400)
      return json(await panelContenido(ctx, b.prospecto_id))
    }
    if (body.accion === 'contenido_conectar') {
      const b = body as { panel_id?: string }
      if (!llamador.socio || !b.panel_id) return json({ error: 'Pedido inválido.' }, 400)
      return json(await conectarPanel(ctx, b.panel_id))
    }
    if (body.accion === 'contenido_publicar') {
      const b = body as { id?: string }
      if (!llamador.socio || !b.id) return json({ error: 'Pedido inválido.' }, 400)
      return json(await publicarContenido(ctx, b.id, true))
    }
    if (body.accion === 'contenido_texto') {
      const b = body as { panel_id?: string; idea?: string; imagen?: string }
      const idea = String(b.idea ?? '').trim()
      if (!llamador.socio || !b.panel_id) return json({ error: 'Pedido inválido.' }, 400)
      if (!idea) return json({ error: 'Contame de qué es la publicación.' }, 400)
      if (!hayClaude()) return json({ error: 'Falta cargar la clave de Anthropic.' }, 503)
      const { data: p } = await ctx.db.from('paneles_redes').select('marca, prospectos(nombre, empresa, rubro, industria, descripcion)').eq('id', b.panel_id).maybeSingle()
      if (!p) return json({ error: 'No encontré ese panel.' }, 404)
      const c = p.prospectos as unknown as { nombre?: string; empresa?: string; rubro?: string; industria?: string; descripcion?: string } | null
      const imagen = typeof b.imagen === 'string' && /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/.test(b.imagen) ? b.imagen : null
      const cliente = { nombre: String(p.marca || c?.empresa || c?.nombre || 'la marca'), sobre: [c?.rubro, c?.industria, c?.descripcion].filter(Boolean).join('\n') }
      return json({ caption: await textoPublicacion(ctx, idea, imagen, cliente) })
    }

    if (body.accion === 'reel_voz' || body.accion === 'reel_palabras' || body.accion === 'reel_plan') {
      const b = body as PedidoPlan & { audio?: unknown; id?: unknown; panel_id?: string }
      if (!llamador.socio) return json({ error: 'Pedido inválido.' }, 400)
      if (body.accion === 'reel_voz') return json(await vozReel(b.audio))
      if (body.accion === 'reel_palabras') return json(await estadoVozReel(String(b.id ?? '')))
      if (!hayClaude()) return json({ error: 'Falta cargar la clave de Anthropic.' }, 503)
      if (!b.panel_id) return json({ error: 'Pedido inválido.' }, 400)
      const { data: p } = await ctx.db.from('paneles_redes').select('marca, prospectos(nombre, empresa, rubro, industria, descripcion)').eq('id', b.panel_id).maybeSingle()
      if (!p) return json({ error: 'No encontré ese panel.' }, 404)
      const c = p.prospectos as unknown as { nombre?: string; empresa?: string; rubro?: string; industria?: string; descripcion?: string } | null
      const marca = { nombre: String(p.marca || c?.empresa || c?.nombre || 'la marca'), sobre: [c?.rubro, c?.industria, c?.descripcion].filter(Boolean).join('\n') }
      return json(await planReel(ctx, marca, b))
    }

    // Panel de redes (Estudio de contenido con IA): el de un cliente, el de brixx o el de un link; lo arma en segundo plano
    if (body.accion === 'panel_redes') {
      const b = body as { prospecto_id?: string; propio?: boolean; token?: string; rehacer?: boolean }
      if (!llamador.socio) return json({ error: 'Pedido inválido.' }, 400)
      if (!b.prospecto_id && !b.propio && !b.token) return json({ error: 'Falta el cliente del panel.' }, 400)
      if (!hayClaude()) return json({ error: 'Falta cargar la clave de Anthropic.' }, 400)
      return json(
        await pedirPanel(ctx, { prospectoId: b.prospecto_id ?? null, propio: b.propio === true, token: b.token ?? null }, b.rehacer === true, enSegundoPlano),
      )
    }

    // Hoja de redes y competencia de la propuesta: copia el último informe de contenido del cliente o lo arranca
    if (body.accion === 'redes_propuesta') {
      const b = body as { id?: string; rehacer?: boolean }
      if (!llamador.socio || !b.id) return json({ error: 'Pedido inválido.' }, 400)
      const auth = req.headers.get('Authorization') ?? ''
      const continuar = async (id: string) => {
        const r = await fetch(`${URL_SUPABASE}/functions/v1/agentes`, {
          method: 'POST',
          headers: { Authorization: auth, apikey: ANON, 'content-type': 'application/json' },
          body: JSON.stringify({ accion: 'continuar_contenido', id }),
        })
        if (!r.ok) throw new Error(`No arrancó el segundo paso (${r.status}).`)
      }
      if (!hayClaude()) return json({ estado: 'sin_datos', motivo: 'Falta cargar la clave de Anthropic.' })
      return json(await redesPropuesta(ctx, b.id, continuar, enSegundoPlano, b.rehacer === true))
    }

    if (body.accion === 'restaurar_textos_propuesta') {
      const b = body as { id?: string; textos?: unknown }
      if (!llamador.socio || !b.id) return json({ error: 'Pedido inválido.' }, 400)
      await restaurarTextos(ctx, b.id, b.textos)
      return json({ ok: true })
    }

    // Media de la carpeta (carta, logo, fotos): la busca en Instagram, la web y Google Maps y la guarda.
    // Sin `forzar`, solo si la carpeta no tiene ninguna.
    // Descripción de la empresa y tipo de cliente para las carpetas que no los tienen (al abrir /clientes)
    if (body.accion === 'describir_clientes') {
      if (!llamador.socio) return json({ error: 'Pedido inválido.' }, 400)
      if (!hayClaude()) return json({ error: 'Falta cargar la clave de Anthropic.', falta: 'anthropic' }, 503)
      return json({ completadas: await describirClientes(ctx) })
    }

    if (body.accion === 'buscar_media') {
      const b = body as { prospecto_id?: string; forzar?: boolean }
      if (!llamador.socio || !b.prospecto_id) return json({ error: 'Pedido inválido.' }, 400)
      enSegundoPlano(buscarMedia(ctx, b.prospecto_id, { forzar: !!b.forzar }).catch((e) => console.error('Media del cliente:', e)))
      return json({ buscando: true })
    }

    if (body.accion === 'armar_demo') {
      if (!llamador.socio) return json({ error: 'Solo a pedido de un socio.' }, 403)
      const solucion = String(body.solucion ?? '')
        .trim()
        .slice(0, 600)
      if (!body.prospecto_id || !solucion) return json({ error: 'Falta el cliente o la solución.' }, 400)
      if (!hayClaude()) return json({ error: 'Falta cargar la clave de Anthropic.', falta: 'anthropic' }, 503)
      const { data: fila, error } = await admin
        .from('demos_armadas')
        .insert({
          prospecto_id: body.prospecto_id,
          solucion,
          servicio: body.servicio?.slice(0, 200) || null,
          pedido_por: llamador.socio,
          instrucciones: body.instrucciones?.trim().slice(0, 2000) || null,
        })
        .select('id, token_publico, token_revision')
        .single()
      if (error) return json({ error: error.message }, 400)
      enSegundoPlano(armarDemo(ctx, fila.id, { plantilla, drive }))
      return json({
        ok: true,
        id: fila.id,
        token_publico: fila.token_publico,
        token_revision: fila.token_revision,
        drive: drive.length ? driveConfigurado() : null,
      })
    }

    if (body.accion === 'demo_propiedad') {
      if (!llamador.socio || !body.busqueda_id || typeof body.indice !== 'number') return json({ error: 'Pedido inválido.' }, 400)
      if (!hayClaude()) return json({ error: 'Falta cargar la clave de Anthropic.', falta: 'anthropic' }, 503)
      const { data: b } = await admin.from('jarvis_busquedas').select('id, zona, lugares').eq('id', body.busqueda_id).maybeSingle()
      const lugares = ((b?.lugares ?? []) as Lugar[]).slice()
      const l = lugares[body.indice]
      if (!b || !l?.propiedad) return json({ error: 'No encontré esa propiedad en la búsqueda.' }, 404)
      // Ya armada: se devuelve la misma
      if (l.propiedad.demo_id) {
        const { data: ya } = await admin.from('demos_armadas').select('id, token_publico, prospecto_id').eq('id', l.propiedad.demo_id).maybeSingle()
        if (ya) return json({ ok: true, id: ya.id, token_publico: ya.token_publico, prospecto_id: ya.prospecto_id, ya: true })
      }
      const prospectoId = await carpetaInmobiliaria(admin, l, String(b.zona), llamador.socio)
      const { solucion, instrucciones } = pedidoPropiedad(l.propiedad)
      const { data: fila, error } = await admin
        .from('demos_armadas')
        .insert({ prospecto_id: prospectoId, solucion, servicio: 'Propiedad interactiva', pedido_por: llamador.socio, instrucciones })
        .select('id, token_publico')
        .single()
      if (error) return json({ error: error.message }, 400)
      // La búsqueda recuerda la carpeta (todas las propiedades de esa inmobiliaria) y la demo de esta
      const nuevos = lugares.map((x, i) =>
        x.propiedad?.inmobiliaria === l.propiedad!.inmobiliaria
          ? { ...x, prospecto_id: prospectoId, propiedad: { ...x.propiedad, ...(i === body.indice ? { demo_id: fila.id } : {}) } }
          : x,
      )
      await admin.from('jarvis_busquedas').update({ lugares: nuevos }).eq('id', b.id)
      const fotos = l.propiedad.fotos
      enSegundoPlano(
        (async () => {
          const material = await copiarFotos(admin, fila.id, fotos)
          if (material.length) await admin.from('demos_armadas').update({ material }).eq('id', fila.id)
          await armarDemo(ctx, fila.id, { plantilla: 'inmobiliaria' })
        })(),
      )
      return json({ ok: true, id: fila.id, token_publico: fila.token_publico, prospecto_id: prospectoId })
    }

    if (body.accion === 'rehacer_demo') {
      if (!llamador.socio || !body.id) return json({ error: 'Pedido inválido.' }, 400)
      if (!hayClaude()) return json({ error: 'Falta cargar la clave de Anthropic.', falta: 'anthropic' }, 503)
      const { data: d } = await admin.from('demos_armadas').select('contenido, material, revisiones, versiones').eq('id', body.id).maybeSingle()
      if (!d) return json({ error: 'No existe esa demo.' }, 404)
      // Solo rutas de esta demo (del socio, del cliente) o material de referencia del sitio
      const material = Array.isArray(body.material)
        ? limpiarMaterial(body.id, body.material, ['m-', 'c-', 'r-']).slice(0, MAX_MATERIAL)
        : ((d.material ?? []) as Material[])
      const antes = new Set(((d.material ?? []) as Material[]).map((m) => m.path))
      const { cambios } = nuevoCambio(d, {
        autor: 'socio',
        nombre: llamador.socio,
        notas: body.instrucciones ?? '',
        links: drive,
        material: material.filter((m) => !antes.has(m.path)),
      })
      const { error } = await admin
        .from('demos_armadas')
        .update({ ...cambios, material })
        .eq('id', body.id)
      if (error) return json({ error: error.message }, 400)
      enSegundoPlano(armarDemo(ctx, body.id, { plantilla, drive }))
      return json({ ok: true, drive: drive.length ? driveConfigurado() : null })
    }

    if (typeof body.accion === 'string' && /_render$|^renderizar$/.test(body.accion)) {
      if (!llamador.socio) return json({ error: 'Pedido inválido.' }, 400)
      const opciones = (): OpcionesRender => ({
        estilo: esEstilo(body.estilo) ? body.estilo : 'japandi',
        luz: esLuz(body.luz) ? body.luz : 'tarde',
        gente: body.gente === 'no' || body.gente === 'todas' ? body.gente : 'algunas',
        cambio: typeof body.cambio === 'string' ? body.cambio : '',
      })
      const ambientes = (Array.isArray(body.ambientes) ? body.ambientes : [])
        .map((a: { nombre?: unknown; vista?: unknown }) => ({
          nombre: String(a?.nombre ?? '')
            .trim()
            .slice(0, 60),
          vista: String(a?.vista ?? '')
            .trim()
            .slice(0, 140),
        }))
        .filter((a: { nombre: string }) => a.nombre)
        .slice(0, 8)
      if (body.accion === 'proveedores_render') return json({ proveedores: proveedoresRender() })
      if (body.accion === 'pedidos_render')
        return json({ pedidos: ambientes.map((a: { nombre: string; vista: string }, i: number) => pedidoRender(a.nombre, a.vista, opciones(), i > 0)) })
      if (!body.id) return json({ error: 'Pedido inválido.' }, 400)
      const { data: d } = await admin.from('demos_armadas').select('renders').eq('id', body.id).maybeSingle()
      if (!d) return json({ error: 'No existe esa demo.' }, 404)
      const renders = (d.renders ?? []) as Render[]
      const deLaDemo = (p: unknown): p is string => typeof p === 'string' && p.startsWith(`${body.id}/`) && !p.includes('..') && p.length < 300
      // El plano también puede ser material de referencia del sitio (public/material/…), como el de la demo de prueba
      const esBase = (p: unknown): p is string => deLaDemo(p) || (typeof p === 'string' && p.startsWith('/material/') && !p.includes('..') && p.length < 300)
      if (body.accion === 'borrar_render') {
        const r = renders.find((x) => x.id === body.render_id)
        if (!r) return json({ error: 'Ese render no existe.' }, 404)
        await admin.rpc('demo_render_quitar', { d: body.id, rid: r.id })
        // La foto se borra si no la usa la demo
        const { data: m } = await admin.from('demos_armadas').select('material').eq('id', body.id).maybeSingle()
        const enUso = ((m?.material ?? []) as Material[]).some((x) => x.path === r.path)
        if (r.path && !enUso && !r.path.startsWith('/')) await admin.storage.from('demos').remove([r.path])
        return json({ ok: true })
      }
      if (!esBase(body.base)) return json({ error: 'Subí primero el plano, boceto o foto de obra.' }, 400)
      const base = body.base
      if (body.accion === 'ambientes_render') {
        if (!hayClaude()) return json({ error: 'Falta cargar la clave de Anthropic.', falta: 'anthropic' }, 503)
        try {
          return json({ ambientes: await ambientesRender(ctx, base) })
        } catch (e) {
          return json({ error: textoError(e) }, 502)
        }
      }
      const creado = new Date().toISOString()
      if (body.accion === 'render_manual') {
        if (!deLaDemo(body.path) || !String(body.path).startsWith(`${body.id}/m-`)) return json({ error: 'Esa foto no es de esta demo.' }, 400)
        const r: Render = {
          id: crypto.randomUUID(),
          ambiente: String(body.ambiente ?? 'Ambiente').slice(0, 60),
          vista: String(body.vista ?? '').slice(0, 140),
          pedido: String(body.pedido ?? '').slice(0, 3000),
          base,
          estado: 'listo',
          proveedor: 'manual',
          path: body.path,
          creado,
        }
        await sumarRenders(admin, body.id, [r])
        return json({ render: r })
      }
      if (body.accion !== 'renderizar' || !ambientes.length) return json({ error: 'Elegí al menos un ambiente.' }, 400)
      let proveedor
      try {
        proveedor = elegirProveedor(body.proveedor)
      } catch (e) {
        return json({ error: textoError(e), falta: 'render' }, 503)
      }
      // Un render listo del mismo proyecto va de referencia: mismos materiales y luz en todas las fotos
      const hecho = renders.find((r) => r.estado === 'listo' && r.base === base && r.path)
      const referencias = [...(Array.isArray(body.referencias) ? body.referencias.filter(deLaDemo).slice(0, 2) : []), ...(hecho?.path ? [hecho.path] : [])]
      const nuevos: Render[] = ambientes.map((a: { nombre: string; vista: string }, i: number) => ({
        id: crypto.randomUUID(),
        ambiente: a.nombre,
        vista: a.vista,
        pedido: pedidoRender(a.nombre, a.vista, opciones(), !!hecho || i > 0),
        base,
        estado: 'generando',
        proveedor,
        creado,
      }))
      const { error } = await sumarRenders(admin, body.id, nuevos)
      if (error) return json({ error: error.message }, 400)
      enSegundoPlano(hacerRenders(admin, body.id, nuevos, proveedor, referencias))
      return json({ renders: nuevos, proveedor: nombreProveedorRender(proveedor) })
    }

    if (body.accion === 'importar_drive') {
      if (!llamador.socio || !body.id || !body.url) return json({ error: 'Pedido inválido.' }, 400)
      if (!esLinkDrive(body.url)) return json({ error: 'Ese link no es de Google Drive.' }, 400)
      if (!driveConfigurado())
        return json({ error: 'Falta la clave de Google para leer Drive (GOOGLE_DRIVE_API_KEY en los secrets de Supabase).', falta: 'drive' }, 503)
      const { data: d } = await admin.from('demos_armadas').select('material').eq('id', body.id).maybeSingle()
      if (!d) return json({ error: 'No existe esa demo.' }, 404)
      const ya = ((d.material ?? []) as Material[]).map((m) => m.path)
      const r = await importarDrive(admin, body.id, [body.url], { prefijo: 'm-', de: 'socio', yaEstan: ya, max: Math.max(0, MAX_MATERIAL - ya.length) })
      return json({ ok: true, ...r })
    }

    if (body.accion === 'restaurar_demo') {
      if (!llamador.socio || !body.id || !body.revision_id) return json({ error: 'Pedido inválido.' }, 400)
      const { data: d } = await admin.from('demos_armadas').select('contenido, estado, versiones').eq('id', body.id).maybeSingle()
      const v = ((d?.versiones ?? []) as { revision_id: string; contenido: unknown }[]).find((x) => x.revision_id === body.revision_id)
      if (!d || !v) return json({ error: 'Esa versión ya no está guardada.' }, 404)
      // La de ahora también se guarda, por si se quiere volver
      const versiones = [...(d.versiones as unknown[]), ...(d.contenido ? [{ revision_id: `restaurada-${Date.now()}`, contenido: d.contenido }] : [])].slice(-8)
      const { error } = await admin.from('demos_armadas').update({ contenido: v.contenido, estado: 'lista', error: null, versiones }).eq('id', body.id)
      if (error) return json({ error: error.message }, 400)
      return json({ ok: true })
    }

    if (typeof body.accion === 'string' && /_carta$|_plato$|_campana$|^carta_|^editar_platos$/.test(body.accion)) {
      if (!llamador.socio) return json({ error: 'Solo a pedido de un socio.' }, 403)
      const b = body as Record<string, unknown>
      const id = String(b.id ?? '')
      const plato = String(b.plato_id ?? '')
      try {
        switch (b.accion) {
          case 'proveedores_carta':
            return json({ proveedores: await proveedoresCarta() })
          case 'armar_carta': {
            const nombre = String(b.nombre ?? '')
              .trim()
              .slice(0, 80)
            const tipo = b.tipo === 'tienda' ? 'tienda' : 'bar'
            const diseno = tipo === 'tienda' && b.diseno === 'urbana' ? 'urbana' : 'running'
            if (!nombre) return json({ error: tipo === 'tienda' ? 'Poné el nombre de la tienda.' : 'Poné el nombre del bar o restaurante.' }, 400)
            if (!hayClaude()) return json({ error: 'Falta cargar la clave de Anthropic.', falta: 'anthropic' }, 503)
            const moneda = ['ARS', 'USD', 'EUR'].includes(String(b.moneda)) ? String(b.moneda) : 'ARS'
            // Plantilla general por rubro (sin cliente, no va a Demos web) o personalizada para una marca
            const esPlantilla = b.es_plantilla === true
            const rubro =
              String(b.rubro ?? '')
                .trim()
                .slice(0, 60) || null
            if (esPlantilla && !rubro) return json({ error: 'Poné el rubro de la plantilla.' }, 400)
            const plantillaId = !esPlantilla && typeof b.plantilla_id === 'string' && b.plantilla_id ? b.plantilla_id : null
            const { data: fila, error } = await admin
              .from('cartas')
              .insert({
                nombre,
                tipo,
                diseno,
                es_plantilla: esPlantilla,
                rubro,
                plantilla_id: plantillaId,
                pedido:
                  String(b.pedido ?? '')
                    .trim()
                    .slice(0, 4000) || null,
                prospecto_id: esPlantilla ? null : b.prospecto_id || null,
                // Personalizada para una marca (0099): su Instagram y su web actual, que los agentes leen
                instagram: esPlantilla
                  ? null
                  : String(b.instagram ?? '')
                      .trim()
                      .slice(0, 200) || null,
                web: esPlantilla
                  ? null
                  : String(b.web ?? '')
                      .trim()
                      .slice(0, 300) || null,
                moneda,
                whatsapp:
                  String(b.whatsapp ?? '')
                    .replace(/[^0-9]/g, '')
                    .slice(0, 20) || null,
                pedido_por: llamador.socio,
              })
              .select('id')
              .single()
            if (error) return json({ error: error.message }, 400)
            enSegundoPlano(armarCarta(ctx, fila.id, { fotos: b.fotos !== false }))
            return json({ ok: true, id: fila.id })
          }
          case 'carta_estado':
            return json({ platos: await actualizarCarta(admin, id), campana: await actualizarCampana(admin, id) })
          case 'campana_carta': {
            if (!hayClaude()) return json({ error: 'Falta cargar la clave de Anthropic.', falta: 'anthropic' }, 503)
            const { data: c } = await admin.from('cartas').select('tipo').eq('id', id).maybeSingle()
            if (!c) return json({ error: 'No encontré esa tienda.' }, 404)
            const clave = typeof b.clave === 'string' && b.clave.trim() ? b.clave.trim().slice(0, 40) : undefined
            enSegundoPlano(armarCampana(ctx, id, { clave, pedido: typeof b.pedido === 'string' ? b.pedido : undefined }))
            return json({ ok: true })
          }
          // Identidad de la tienda (0101): logo y foto del local desde su Instagram, logo o fondo subidos, prendas sin fondo
          case 'identidad_carta':
            return json(await identidadInstagram(ctx, id, { pisar: b.pisar === true }))
          case 'logo_carta':
          case 'fondo_carta': {
            const campo = b.accion === 'logo_carta' ? 'logo' : 'fondo'
            const path = typeof b.path === 'string' && b.path ? b.path : null
            if (path && !path.startsWith(`${id}/real-`)) return json({ error: 'Esa foto no es de esta tienda.' }, 400)
            const { data: c } = await admin.from('cartas').select(campo).eq('id', id).maybeSingle()
            const antes = (c as Record<string, string | null> | null)?.[campo]
            await admin.from('cartas').update({ [campo]: path }).eq('id', id)
            if (antes && antes !== path && antes.startsWith(`${id}/`)) await admin.storage.from('cartas').remove([antes])
            return json({ [campo]: path })
          }
          case 'fondos_carta': {
            const ids = Array.isArray(b.ids) ? (b.ids as unknown[]).map(String) : undefined
            const n = await pedirRecortes(admin, id, ids)
            enSegundoPlano(procesarRecortes(admin, id).catch((e) => console.error('sacar fondos', e)))
            return json({ en_cola: n })
          }
          case 'deshacer_fondo_plato':
            return json({ platos: await deshacerRecorte(admin, id, plato) })
          case 'looks_carta':
            return json({ looks: await guardarLooks(admin, id, b.looks) })
          case 'foto_real_campana':
            return json({ campana: await fotoRealCampana(admin, id, String(b.clave ?? '').slice(0, 80), String(b.formato ?? ''), String(b.path ?? '')) })
          case 'foto_plato':
            return json({ platos: await pedirFoto(admin, id, plato, typeof b.indicacion === 'string' ? b.indicacion : undefined) })
          case 'video_plato': {
            const pedido = ['runway', 'higgsfield', 'minimax'].includes(String(b.proveedor)) ? (b.proveedor as Proveedor) : undefined
            return json(await pedirVideoPlato(admin, id, plato, pedido))
          }
          case 'modelo_plato':
            return json({ platos: await pedirModeloPlato(admin, id, plato) })
          // todos los productos sin modelo 3D, en alta definición (lo pide el hub al abrir una tienda)
          case 'modelos_carta':
            return json(await pedirModelosCarta(admin, id))
          case 'foto_real_plato':
            return json({ platos: await fotoReal(admin, id, plato, String(b.path ?? '')) })
          case 'modelo_real_plato':
            return json({ platos: await modeloReal(admin, id, plato, String(b.path ?? ''), typeof b.path_ios === 'string' && b.path_ios ? b.path_ios : null) })
          case 'editar_platos':
            return json({ platos: await editarPlatos(admin, id, Array.isArray(b.platos) ? (b.platos as Partial<Plato>[]) : []) })
        }
      } catch (e) {
        return json({ error: textoError(e) }, 400)
      }
    }

    if (body.accion === 'proveedores_video') {
      if (!llamador.socio) return json({ error: 'Pedido inválido.' }, 400)
      return json({ proveedores: await proveedores() })
    }

    if (body.accion === 'video_demo') {
      if (!llamador.socio || !body.id || !body.path) return json({ error: 'Pedido inválido.' }, 400)
      const pedido = ['runway', 'higgsfield', 'minimax', 'ambos'].includes(String(body.proveedor)) ? (body.proveedor as Proveedor | 'ambos') : undefined
      const { data: d } = await admin.from('demos_armadas').select('material, videos').eq('id', body.id).maybeSingle()
      const m = ((d?.material ?? []) as Material[]).find((x) => x.path === body.path)
      if (!m) return json({ error: 'Esa imagen no es de esta demo.' }, 400)
      let r: Awaited<ReturnType<typeof pedirVideos>>
      try {
        r = await pedirVideos(pedido, { imagenUrl: urlDemos(m.path), indicacion: indicacionVideo(body.indicacion), ratio: proporcion(m.ancho, m.alto) })
      } catch (e) {
        return json({ error: textoError(e), falta: /Falta cargar la clave/.test(String(e)) ? 'video3d' : undefined }, 503)
      }
      // Dos a la vez = una comparación: comparten grupo y el socio elige con cuál quedarse
      const grupo = r.tareas.length > 1 ? crypto.randomUUID() : undefined
      const creado = new Date().toISOString()
      const nuevos = r.tareas.map((t) => ({
        id: crypto.randomUUID(),
        imagen: m.path,
        estado: 'generando',
        tarea: t.tarea,
        proveedor: t.proveedor,
        grupo,
        creado,
      }))
      const videos = [...((d?.videos ?? []) as Record<string, unknown>[]), ...nuevos]
      await admin.from('demos_armadas').update({ videos }).eq('id', body.id)
      return json({ ok: true, videos, avisos: r.avisos })
    }

    if (body.accion === 'elegir_video_demo') {
      if (!llamador.socio || !body.id || !body.video_id) return json({ error: 'Pedido inválido.' }, 400)
      const { data: d } = await admin.from('demos_armadas').select('videos').eq('id', body.id).maybeSingle()
      const lista = (d?.videos ?? []) as Record<string, unknown>[]
      const elegido = lista.find((v) => v.id === body.video_id)
      if (!elegido || elegido.estado !== 'listo') return json({ error: 'Ese video no está listo.' }, 400)
      const otros = elegido.grupo ? lista.filter((v) => v.grupo === elegido.grupo && v.id !== elegido.id) : []
      const borrar = otros.map((v) => v.path).filter((x): x is string => typeof x === 'string' && !x.startsWith('/'))
      if (borrar.length) await admin.storage.from('demos').remove(borrar)
      const videos = lista.filter((v) => !otros.includes(v)).map((v) => (v.id === elegido.id ? { ...v, elegido: true } : v))
      await admin.from('demos_armadas').update({ videos }).eq('id', body.id)
      return json({ videos })
    }

    if (body.accion === 'videos_demo') {
      if (!llamador.socio || !body.id) return json({ error: 'Pedido inválido.' }, 400)
      const { data: d } = await admin.from('demos_armadas').select('videos').eq('id', body.id).maybeSingle()
      const videos = ((d?.videos ?? []) as Record<string, unknown>[]).map((v) => ({ ...v }))
      let cambio = false
      for (const v of videos.filter((x) => x.estado === 'generando')) {
        // Los videos viejos no tienen proveedor: eran de Runway
        const proveedor = (PROVEEDORES.includes(v.proveedor as Proveedor) ? v.proveedor : 'runway') as Proveedor
        let r
        try {
          r = await consultarEn(proveedor, String(v.tarea))
        } catch {
          continue // la clave no está o el proveedor no respondió: se vuelve a consultar en la próxima vuelta
        }
        if (r.estado === 'generando') continue
        cambio = true
        if (r.estado === 'error') Object.assign(v, { estado: 'error', error: r.error })
        else {
          // Los links de los proveedores vencen: el video se copia al bucket de la demo
          const bajada = await fetch(r.url)
          if (!bajada.ok) Object.assign(v, { estado: 'error', error: `No se pudo bajar el video de ${NOMBRE[proveedor]} (${bajada.status}).` })
          else {
            const path = `${body.id}/v-${v.id}.mp4`
            const sube = await admin.storage.from('demos').upload(path, await bajada.blob(), { contentType: 'video/mp4', upsert: true })
            Object.assign(v, sube.error ? { estado: 'error', error: sube.error.message } : { estado: 'listo', path })
          }
        }
      }
      if (cambio) await admin.from('demos_armadas').update({ videos }).eq('id', body.id)
      return json({ videos })
    }

    if (body.accion === 'continuar_contenido') {
      if (!llamador.socio || !body.id) return json({ error: 'Pedido inválido.' }, 400)
      enSegundoPlano(armarContenido(ctx, body.id))
      return json({ ok: true })
    }

    if (body.accion === 'oportunidades') {
      if (!llamador.socio) return json({ error: 'Solo a pedido de un socio.' }, 403)
      if (!hayClaude()) return json({ error: 'Falta cargar la clave de Anthropic.', falta: 'anthropic' }, 503)
      const auth = req.headers.get('Authorization') ?? ''
      // El segundo paso va en otra llamada a la función (con la misma sesión del socio), por el tope de tiempo
      const continuar = async (id: string) => {
        const r = await fetch(`${URL_SUPABASE}/functions/v1/agentes`, {
          method: 'POST',
          headers: { Authorization: auth, apikey: ANON, 'content-type': 'application/json' },
          body: JSON.stringify({ accion: 'continuar_oportunidades', id }),
        })
        if (!r.ok) throw new Error(`No arrancó el segundo paso (${r.status}).`)
      }
      const p = await empezarOportunidades(
        ctx,
        {
          region:
            String(body.region ?? '')
              .trim()
              .slice(0, 80) || REGION_POR_DEFECTO,
          enfoque:
            String(body.enfoque ?? '')
              .trim()
              .slice(0, 300) || null,
        },
        continuar,
      )
      enSegundoPlano(p.trabajo)
      return json({ ok: true, id: p.id })
    }

    if (body.accion === 'continuar_oportunidades') {
      if (!llamador.socio || !body.id) return json({ error: 'Pedido inválido.' }, 400)
      enSegundoPlano(armarOportunidades(ctx, body.id))
      return json({ ok: true })
    }

    if (body.accion === 'continuar_meta') {
      if (!llamador.socio || !body.id) return json({ error: 'Pedido inválido.' }, 400)
      enSegundoPlano(ctx.hub.tipoCambio().then((tc) => armarMeta(ctx, body.id!, tc)))
      return json({ ok: true })
    }

    if (body.accion === 'correr') {
      if (!llamador.socio) return json({ error: 'Solo a pedido de un socio.' }, 403)
      const agente = body.agente as Agente
      if (!AGENTES.includes(agente)) return json({ error: 'Agente desconocido.' }, 400)
      if (CON_IA.includes(agente) && !hayClaude()) return json({ error: 'Falta cargar la clave de Anthropic.', falta: 'anthropic' }, 503)
      if (POR_CLIENTE.includes(agente)) {
        if (!body.prospecto_id) return json({ error: 'Falta el cliente.' }, 400)
        let p
        const auth = req.headers.get('Authorization') ?? ''
        if (agente === 'propuesta') {
          // Los textos de la propuesta van en otra llamada a la función (con la misma sesión), por el tope de tiempo
          const textos = async (id: string) => {
            const r = await fetch(`${URL_SUPABASE}/functions/v1/agentes`, {
              method: 'POST',
              headers: { Authorization: auth, apikey: ANON, 'content-type': 'application/json' },
              body: JSON.stringify({ accion: 'textos_propuesta', id, fondo: true }),
            })
            if (!r.ok) console.error(`No arrancaron los textos de la propuesta (${r.status}).`)
          }
          p = await armarPropuesta(ctx, body.prospecto_id, body.grabacion_id ?? null, textos)
        } else if (agente === 'auditor') p = await auditar(ctx, body.prospecto_id)
        else if (agente === 'contenido') {
          // El segundo paso (la estrategia) va en otra llamada a la función, por el tope de tiempo
          const continuar = async (id: string) => {
            const r = await fetch(`${URL_SUPABASE}/functions/v1/agentes`, {
              method: 'POST',
              headers: { Authorization: auth, apikey: ANON, 'content-type': 'application/json' },
              body: JSON.stringify({ accion: 'continuar_contenido', id }),
            })
            if (!r.ok) throw new Error(`No arrancó el segundo paso (${r.status}).`)
          }
          p = await empezarContenido(ctx, body.prospecto_id, leerParametrosContenido(body.parametros ?? {}), continuar)
        } else {
          // El segundo paso va en otra llamada a la función (con la misma sesión del socio), por el tope de tiempo
          const continuar = async (id: string) => {
            const r = await fetch(`${URL_SUPABASE}/functions/v1/agentes`, {
              method: 'POST',
              headers: { Authorization: auth, apikey: ANON, 'content-type': 'application/json' },
              body: JSON.stringify({ accion: 'continuar_meta', id }),
            })
            if (!r.ok) throw new Error(`No arrancó el segundo paso (${r.status}).`)
          }
          p = await empezarMeta(ctx, body.prospecto_id, leerParametros(body.parametros ?? {}), continuar)
        }
        enSegundoPlano(p.trabajo)
        return json({ ok: true, id: p.id })
      }

      if (agente === 'monitor') return json({ ok: true, resumen: await correrMonitor(ctx) })
      if (agente === 'preparador') {
        let reunion = null
        if (body.reunion_id) {
          const { data } = await admin.from('reuniones').select('id, titulo, inicio, prospecto_id, lugar_o_link, notas').eq('id', body.reunion_id).maybeSingle()
          reunion = data
        } else reunion = await proximaReunion(ctx)
        if (!reunion) return json({ error: 'No hay reuniones próximas para preparar.' }, 404)
        const p = await prepararReunion(ctx, reunion, true)
        if (!p) return json({ error: 'Ya se está preparando.' }, 409)
        enSegundoPlano(p.trabajo)
        return json({ ok: true, id: p.id })
      }
      // Cobranzas, postventa y analistas: en segundo plano (el informe aparece al terminar)
      const corredores = { cobranzas: correrCobranzas, postventa: correrPostventa, financiero: correrFinanciero, ventas: correrVentas } as const
      enSegundoPlano(corredores[agente as keyof typeof corredores](ctx, true))
      return json({ ok: true })
    }
    return json({ error: 'Acción desconocida' }, 400)
  } catch (e) {
    console.error(e)
    return json({ error: textoError(e) }, 500)
  }
})
