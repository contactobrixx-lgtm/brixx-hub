// Panel de redes (herramienta "Estudio de contenido con IA" = skill panel-redes-brixx), armado solo desde el hub:
// lee las últimas 12 publicaciones de Instagram de la marca con la API de Meta (imagen, caption, me gusta y
// comentarios), copia las imágenes al bucket público "paneles" (las URLs de Meta vencen), toma el último análisis de
// "Competencia y contenido" si existe y Claude escribe lo que la skill pide por publicación: nombre corto, gancho,
// potencial [gancho, demanda, replicabilidad, público, idea de réplica], 3 hooks de réplica, la paleta y la bajada.
// Guarda el mismo config.json de la skill en paneles_redes.config; el hub lo dibuja con la plantilla de la skill en
// /redes/:token. Para un cliente (su carpeta) o para brixx (propio: la demo de la herramienta).

import type Anthropic from 'npm:@anthropic-ai/sdk@1.8.0'
import { MODELO_RAPIDO, nombreCliente, pensarJSON, type Contexto, type Fila } from './comun.ts'
import { metaConfigurado, publicacionesInstagram, usuarioInstagram, usuarioPropio, type PublicacionPanel } from '../asistente/meta.ts'
import { textoError } from '../asistente/errores.ts'

const BUCKET = 'paneles'
const TIPOS: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }
const HEX = /^#[0-9a-f]{6}$/i

export interface Destino {
  prospectoId?: string | null
  propio?: boolean
  token?: string | null
}

/** La fila del panel (la crea si no existe), según cliente, brixx o token */
async function filaPanel(ctx: Contexto, d: Destino): Promise<Fila> {
  let q = ctx.db.from('paneles_redes').select('*')
  if (d.token) q = q.eq('token', d.token)
  else if (d.propio) q = q.eq('propio', true)
  else if (d.prospectoId) q = q.eq('prospecto_id', d.prospectoId)
  else throw new Error('Falta el cliente del panel.')
  const { data, error } = await q.maybeSingle()
  if (error) throw new Error(error.message)
  if (data) return data as Fila
  if (d.token) throw new Error('No encontré ese panel.')
  const { data: nueva, error: e2 } = await ctx.db
    .from('paneles_redes')
    .insert({ prospecto_id: d.propio ? null : d.prospectoId, propio: !!d.propio, pedido_por: ctx.socio })
    .select('*')
    .single()
  if (e2) throw new Error(e2.message)
  return nueva as Fila
}

/** Pide el panel: si ya está armado, avisa; si no (o con rehacer), lo arma en segundo plano */
export async function pedirPanel(ctx: Contexto, d: Destino, rehacer: boolean, enSegundoPlano: (p: Promise<unknown>) => void) {
  const fila = await filaPanel(ctx, d)
  const trabajando = fila.estado === 'trabajando' && Date.now() - new Date(String(fila.updated_at)).getTime() < 6 * 60_000
  if (trabajando) return { estado: 'trabajando', token: fila.token }
  if (fila.estado === 'listo' && !rehacer) return { estado: 'listo', token: fila.token }
  if (!metaConfigurado()) throw new Error('Falta conectar la API de Meta para leer el Instagram.')
  await ctx.db.from('paneles_redes').update({ estado: 'trabajando', error: null, pedido_por: ctx.socio }).eq('id', fila.id)
  enSegundoPlano(
    armarPanel(ctx, fila).catch(async (e) => {
      console.error('panel de redes', e)
      await ctx.db.from('paneles_redes').update({ estado: 'error', error: textoError(e) }).eq('id', fila.id)
    }),
  )
  return { estado: 'trabajando', token: fila.token }
}

/** Baja una imagen de Meta y la deja en el bucket público */
async function copiar(ctx: Contexto, url: string, path: string): Promise<string | null> {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(15_000) })
    const tipo = (r.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase()
    if (!r.ok || !TIPOS[tipo]) return null
    const datos = new Uint8Array(await r.arrayBuffer())
    if (datos.byteLength > 9_000_000) return null
    const completo = `${path}.${TIPOS[tipo]}`
    const { error } = await ctx.db.storage.from(BUCKET).upload(completo, datos, { contentType: tipo, upsert: true })
    if (error) return null
    return ctx.db.storage.from(BUCKET).getPublicUrl(completo).data.publicUrl
  } catch {
    return null
  }
}

interface Escrito {
  tagline: string
  colores: { ink: string; cream: string; gold: string; gold2: string; goldd: string; dark: string }
  posts: { n: number; nombre: string; hook: string; servicio: boolean; gancho: number; demanda: number; replicabilidad: number; publico: string; idea: string; hooks: string[] }[]
}

const ESQUEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['tagline', 'colores', 'posts'],
  properties: {
    tagline: { type: 'string', description: 'Subtítulo del perfil, "Marca | Rubro"' },
    colores: {
      type: 'object',
      additionalProperties: false,
      required: ['ink', 'cream', 'gold', 'gold2', 'goldd', 'dark'],
      properties: {
        ink: { type: 'string', description: 'Texto, casi negro (#rrggbb)' },
        cream: { type: 'string', description: 'Fondo claro (#rrggbb)' },
        gold: { type: 'string', description: 'Acento principal de la marca (#rrggbb)' },
        gold2: { type: 'string', description: 'Acento claro (#rrggbb)' },
        goldd: { type: 'string', description: 'Acento oscuro (#rrggbb)' },
        dark: { type: 'string', description: 'Tarjeta oscura (#rrggbb)' },
      },
    },
    posts: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['n', 'nombre', 'hook', 'servicio', 'gancho', 'demanda', 'replicabilidad', 'publico', 'idea', 'hooks'],
        properties: {
          n: { type: 'integer' },
          nombre: { type: 'string', description: 'Nombre corto de la publicación (1 a 3 palabras)' },
          hook: { type: 'string', description: 'El gancho de la publicación: la primera frase que engancha (de la caption o de la imagen)' },
          servicio: { type: 'boolean', description: 'false si es portada, presentación o contacto (no muestra un servicio o producto)' },
          gancho: { type: 'integer', description: '0 a 100' },
          demanda: { type: 'integer', description: '0 a 100' },
          replicabilidad: { type: 'integer', description: '0 a 100' },
          publico: { type: 'string', description: 'A quién le habla (2 a 5 palabras)' },
          idea: { type: 'string', description: 'Idea de réplica en una oración' },
          hooks: { type: 'array', items: { type: 'string' }, description: '3 hooks de réplica para públicos vecinos' },
        },
      },
    },
  },
}

const SISTEMA = `Armás el panel de redes de una marca para brixx (skill panel-redes-brixx). Te paso sus últimas publicaciones de \
Instagram (caption, me gusta y comentarios reales) y, si hay, el último análisis de su competencia. Por cada publicación:
- nombre: corto (1 a 3 palabras), como la llamaría el dueño ("Reel del local", "Fundas iPhone").
- hook: el gancho que usa (la primera frase de la caption o lo que dice la imagen), en una línea.
- servicio: false para portadas, presentaciones o contacto.
- Potencial (0-100 cada uno): gancho (pregunta concreta a un público definido = alto; frase genérica = bajo), demanda (cuánta \
gente del nicho busca y paga eso), replicabilidad (cuántas variantes cercanas se pueden armar). Portadas y cierres con CTA: 50-60.
- publico e idea de réplica.
- 3 hooks de réplica para públicos vecinos del mismo nicho (otro rubro, otro formato u otra etapa), con el molde \
"¿Sos/Hacés X y necesitás Y?", en voseo y en el tono de la marca.
Si hay análisis de la competencia, usá sus brechas e ideas para los hooks. La paleta sale de la marca (mirá las imágenes): \
gold = su color de acento, cream = un fondo claro que combine, dark e ink oscuros. No inventes números: el puntaje real lo \
calcula el panel con los me gusta y comentarios.`

/** El último análisis de Competencia y contenido del cliente, en pocas líneas */
async function contextoContenido(ctx: Contexto, prospectoId: string | null): Promise<string> {
  if (!prospectoId) return ''
  const { data } = await ctx.db
    .from('agentes_informes')
    .select('datos, created_at')
    .eq('agente', 'contenido')
    .eq('prospecto_id', prospectoId)
    .eq('estado', 'lista')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  const e = ((data?.datos as Fila | undefined)?.estrategia ?? null) as Fila | null
  if (!e) return ''
  const brechas = ((e.brechas ?? []) as Fila[]).slice(0, 4).map((b) => `- Ellos: ${b.que_hacen_ellos} · Hoy: ${b.que_hace_el_cliente} · ${b.oportunidad}`)
  const ideas = ((e.ideas ?? []) as Fila[]).slice(0, 6).map((x) => `- ${x.formato}: ${x.titulo} — "${x.gancho}"`)
  return `<analisis_competencia>\nBrechas:\n${brechas.join('\n')}\nIdeas:\n${ideas.join('\n')}\n</analisis_competencia>`
}

async function armarPanel(ctx: Contexto, fila: Fila) {
  const propio = fila.propio === true
  let p: Fila | null = null
  if (!propio) {
    const { data } = await ctx.db.from('prospectos').select('id, nombre, empresa, instagram, rubro, industria, descripcion').eq('id', fila.prospecto_id).maybeSingle()
    p = data as Fila | null
    if (!p) throw new Error('No encontré la carpeta del cliente.')
  }
  const usuario = propio ? await usuarioPropio() : p?.instagram ? usuarioInstagram(String(p.instagram)) : null
  if (!usuario) throw new Error('Cargá el Instagram del cliente en su carpeta.')
  const ig = await publicacionesInstagram(usuario, 12)
  if (!ig.publicaciones.length) throw new Error(`@${usuario} no tiene publicaciones con imagen para armar el panel.`)

  // Imágenes al bucket (en paralelo); las que no bajan se descartan
  const id = String(fila.id)
  const marca = Date.now()
  const copias = await Promise.all(ig.publicaciones.map((x, i) => copiar(ctx, x.imagen!, `${id}/${marca}-post-${i + 1}`)))
  const posts = ig.publicaciones.map((x, i) => ({ ...x, img: copias[i] })).filter((x): x is PublicacionPanel & { img: string } => !!x.img)
  if (!posts.length) throw new Error('No pude bajar las imágenes de Instagram.')
  const logo = ig.perfil ? await copiar(ctx, ig.perfil, `${id}/${marca}-perfil`) : null

  const brand = propio ? 'brixx' : nombreCliente(p)
  const material = [
    `<marca>${brand} (@${ig.usuario}) · ${ig.seguidores.toLocaleString('es-AR')} seguidores${propio ? ' · es la agencia brixx: el acento es su azul #2D61FE' : ''}`,
    p?.rubro ? `Rubro: ${p.rubro}${p.industria ? ` (${p.industria})` : ''}` : '',
    p?.descripcion ? `Qué hace: ${p.descripcion}` : '',
    ig.bio ? `Bio: ${ig.bio}` : '',
    '</marca>',
    await contextoContenido(ctx, propio ? null : String(fila.prospecto_id)),
    '<publicaciones> (n = 1 es la más nueva)',
    ...posts.map((x, i) => `n=${i + 1} · ${x.fecha} · ${x.formato} · ${x.likes} me gusta, ${x.comentarios} comentarios\n${x.caption.slice(0, 700) || '(sin caption)'}`),
    '</publicaciones>',
  ]
    .filter(Boolean)
    .join('\n\n')
  // Con algunas imágenes, para la paleta y lo que dice cada publicación
  const imagenes: Anthropic.Beta.BetaContentBlockParam[] = [
    ...(logo ? [{ type: 'image' as const, source: { type: 'url' as const, url: logo } }] : []),
    ...posts.slice(0, 6).map((x) => ({ type: 'image' as const, source: { type: 'url' as const, url: x.img } })),
  ]
  const r = await pensarJSON<Escrito>(ctx, {
    modelo: MODELO_RAPIDO,
    sistema: SISTEMA,
    pedido: [...imagenes, { type: 'text', text: material }],
    esquema: ESQUEMA,
    maxTokens: 8000,
    timeoutMs: 120_000,
  })

  // El config.json de la skill (assets/example_config.json), con las imágenes como URLs
  const porN = new Map(r.posts.map((x) => [x.n, x]))
  const acotar = (v: number) => Math.max(0, Math.min(100, Math.round(Number(v) || 0)))
  const col = r.colores
  const def = { ink: '#16171a', cream: '#f6f5f1', gold: '#2D61FE', gold2: '#C4CFFE', goldd: '#1e46c4', dark: '#121316' }
  const colores = Object.fromEntries(Object.entries(def).map(([k, v]) => [k, HEX.test(String((col as Fila)?.[k] ?? '')) ? (col as Fila)[k] : v]))
  if (propio) Object.assign(colores, { gold: '#2D61FE', gold2: '#C4CFFE', goldd: '#1e46c4' })
  const config = {
    brand,
    handle: ig.usuario,
    tagline: r.tagline || brand,
    key: ig.usuario.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'panel',
    colors: colores,
    logo: logo ?? posts[0].img,
    hero_photo: posts.find((x, i) => porN.get(i + 1)?.servicio !== false)?.img ?? posts[0].img,
    nonService: posts.map((_, i) => porN.get(i + 1)).filter((x) => x && x.servicio === false).map((x) => x!.nombre),
    snapshot: {
      at: new Date().toLocaleString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }),
      likes_comments: Object.fromEntries(posts.map((x, i) => [String(i + 1), [x.likes, x.comentarios]])),
    },
    posts: posts.map((x, i) => {
      const e = porN.get(i + 1)
      const caption = x.caption.replace(/(\s#[\p{L}\p{N}_]+)+\s*$/u, '').trim()
      const tags = (x.caption.match(/#[\p{L}\p{N}_]+/gu) ?? []).join(' ')
      return {
        n: i + 1,
        name: e?.nombre || `Post ${i + 1}`,
        file: `Post ${String(i + 1).padStart(2, '0')}.jpg`,
        hook: e?.hook || caption.split('\n')[0].slice(0, 120),
        caption,
        tags,
        img: x.img,
        date: x.fecha,
        link: x.link,
      }
    }),
    est: Object.fromEntries(
      posts.map((_, i) => {
        const e = porN.get(i + 1)
        return [String(i + 1), [acotar(e?.gancho ?? 55), acotar(e?.demanda ?? 55), acotar(e?.replicabilidad ?? 55), e?.publico || 'General', e?.idea || '']]
      }),
    ),
    hooks: Object.fromEntries(
      posts.map((_, i) => {
        const h = (porN.get(i + 1)?.hooks ?? []).filter(Boolean).slice(0, 3)
        while (h.length < 3) h.push(h[0] ?? '¿Querés ver más de esto?')
        return [String(i + 1), h]
      }),
    ),
    seguidores: ig.seguidores,
  }

  // Las imágenes de la versión anterior se borran (las nuevas tienen otro prefijo)
  const { data: viejas } = await ctx.db.storage.from(BUCKET).list(id, { limit: 100 })
  const borrar = (viejas ?? []).map((f) => `${id}/${f.name}`).filter((n) => !n.includes(`/${marca}-`))
  if (borrar.length) await ctx.db.storage.from(BUCKET).remove(borrar)

  const { error } = await ctx.db.from('paneles_redes').update({ estado: 'listo', error: null, config }).eq('id', id)
  if (error) throw new Error(error.message)
}
