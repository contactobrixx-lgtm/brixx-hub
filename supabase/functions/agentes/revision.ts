// Cambios sobre una demo armada: los pide un socio desde el hub ("Mejorar la demo") o el CLIENTE desde su link de
// revisión (/r/<token_revision>, sin sesión). Cada cambio queda en `revisiones` (qué se pidió, quién, con qué
// material) y el contenido anterior en `versiones`, para poder volver atrás desde el hub.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { MAX_MATERIAL, type Material } from './demo.ts'
import { esLinkDrive } from './drive.ts'

const MAX_REVISIONES = 40
const MAX_VERSIONES = 8
/** Pedidos del cliente por día (cada uno rehace la demo con Claude) */
const PEDIDOS_POR_DIA = 8
/** Archivos que puede subir el cliente por demo */
const MAX_ARCHIVOS_CLIENTE = 60

const EXT_IMAGEN = ['jpg', 'jpeg', 'png', 'webp']
const EXT_VIDEO = ['mp4', 'mov', 'webm']

export interface Revision {
  id: string
  fecha: string
  autor: 'socio' | 'cliente'
  nombre: string | null
  notas: string
  links: string[]
  material: string[]
  restaurable: boolean
  /** Lo que no se pudo importar de Drive */
  avisos?: string[]
}

/** ¿Es una ruta de material válida para esta demo? (del socio, del cliente o de referencia en el sitio) */
export function rutaDeLaDemo(id: string, path: unknown, permitidas = ['m-', 'c-']): path is string {
  if (typeof path !== 'string' || path.length > 300 || path.includes('..')) return false
  if (path.startsWith('/material/')) return true
  return permitidas.some((p) => path.startsWith(`${id}/${p}`))
}

/** Limpia el material que manda el hub o el cliente */
export function limpiarMaterial(id: string, lista: unknown, permitidas?: string[]): Material[] {
  if (!Array.isArray(lista)) return []
  return lista
    .filter((m) => rutaDeLaDemo(id, m?.path, permitidas) && (m.video == null || rutaDeLaDemo(id, m.video, permitidas)))
    .map((m) => ({
      path: m.path,
      video: m.video ?? null,
      nombre: String(m.nombre ?? '').slice(0, 120),
      ancho: Number(m.ancho) || null,
      alto: Number(m.alto) || null,
      de: m.de === 'cliente' ? 'cliente' : 'socio',
    }))
}

const limpiarLinks = (links: unknown) =>
  (Array.isArray(links) ? links : [])
    .map((l) => String(l ?? '').trim())
    .filter((l) => /^https?:\/\/\S+$/i.test(l))
    .slice(0, 10)
    .map((l) => l.slice(0, 500))

/**
 * Lo que hay que guardar en la demo al empezar un cambio: la revisión nueva, la versión anterior y el pedido para
 * Claude (`instrucciones`). Deja la demo en "armando".
 */
export function nuevoCambio(
  d: { contenido: unknown; revisiones: unknown; versiones: unknown },
  o: { autor: 'socio' | 'cliente'; nombre: string | null; notas: string; links: unknown; material: Material[] },
) {
  const links = limpiarLinks(o.links)
  const rev: Revision = {
    id: crypto.randomUUID(),
    fecha: new Date().toISOString(),
    autor: o.autor,
    nombre: o.nombre?.slice(0, 80) || null,
    notas: o.notas.trim().slice(0, 2000),
    links,
    material: o.material.map((m) => m.path),
    restaurable: Boolean(d.contenido),
  }
  const quien = o.autor === 'cliente' ? `el cliente${rev.nombre ? ` (${rev.nombre})` : ''}` : `un socio de brixx${rev.nombre ? ` (${rev.nombre})` : ''}`
  const fecha = new Date().toLocaleDateString('es-AR', { day: 'numeric', month: 'long' })
  const instrucciones = [
    `Lo pide ${quien} el ${fecha}.`,
    rev.notas || (o.material.length ? 'Sin notas: mejorá la demo con el material nuevo.' : ''),
    o.material.length ? `Material nuevo: ${o.material.length} archivo(s) (están en <material>).` : '',
    links.length
      ? `Links que pasó: ${links.join(' · ')} (lo de Google Drive se importa al material si se puede; los demás no los podés abrir: tomalos como referencia por su nombre).`
      : '',
  ]
    .filter(Boolean)
    .join('\n')
  const versiones = [...((d.versiones ?? []) as unknown[]), ...(d.contenido ? [{ revision_id: rev.id, contenido: d.contenido }] : [])].slice(-MAX_VERSIONES)
  // Al quedar sin su versión guardada, las revisiones viejas ya no se pueden deshacer
  const guardadas = new Set(versiones.map((v) => (v as { revision_id: string }).revision_id))
  const revisiones = [...((d.revisiones ?? []) as Revision[]), rev].slice(-MAX_REVISIONES).map((r) => ({ ...r, restaurable: guardadas.has(r.id) }))
  return { revision: rev, cambios: { estado: 'armando', error: null, instrucciones, revisiones, versiones } }
}

type Responder = (body: unknown, status?: number) => Response

/**
 * Acciones del link de revisión del cliente (sin sesión: las valida el token de revisión).
 *   { accion: "revision_subida", clave, tipo: "imagen" | "video", ext } → { path, token } para subir el archivo
 *   { accion: "revision_enviar", clave, notas, nombre?, links?, material? } → { ok } y Claude rehace la demo
 */
export async function accionRevision(
  admin: SupabaseClient,
  body: Record<string, unknown>,
  json: Responder,
  rehacer: (id: string, drive: string[]) => void,
  hayClaude: boolean,
): Promise<Response> {
  const clave = String(body.clave ?? '')
  if (!/^[0-9a-f-]{36}$/i.test(clave)) return json({ error: 'Link de revisión inválido.' }, 400)
  const { data: d } = await admin
    .from('demos_armadas')
    .select('id, estado, contenido, material, revisiones, versiones, updated_at')
    .eq('token_revision', clave)
    .maybeSingle()
  if (!d) return json({ error: 'Link de revisión inválido.' }, 404)

  if (body.accion === 'revision_subida') {
    const ext = String(body.ext ?? '').toLowerCase().replace(/^\./, '')
    const tipo = body.tipo === 'video' ? 'video' : 'imagen'
    if (!(tipo === 'video' ? EXT_VIDEO : EXT_IMAGEN).includes(ext)) return json({ error: 'Tipo de archivo no permitido.' }, 400)
    const { data: hay } = await admin.storage.from('demos').list(d.id, { limit: MAX_ARCHIVOS_CLIENTE + 1, search: 'c-' })
    if ((hay?.length ?? 0) >= MAX_ARCHIVOS_CLIENTE) return json({ error: 'Se llegó al máximo de archivos para esta demo.' }, 429)
    const path = `${d.id}/c-${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 6)}.${ext}`
    const { data, error } = await admin.storage.from('demos').createSignedUploadUrl(path)
    if (error || !data) return json({ error: error?.message ?? 'No se pudo preparar la subida.' }, 500)
    return json({ path: data.path, token: data.token })
  }

  if (body.accion === 'revision_enviar') {
    if (!hayClaude) return json({ error: 'La revisión no está disponible en este momento.' }, 503)
    const enCurso = d.estado === 'armando' && Date.now() - new Date(d.updated_at).getTime() < 6 * 60_000
    if (enCurso) return json({ error: 'Todavía se está aplicando el pedido anterior.', ocupado: true }, 409)
    const hace24 = Date.now() - 864e5
    const hoy = ((d.revisiones ?? []) as Revision[]).filter((r) => r.autor === 'cliente' && new Date(r.fecha).getTime() > hace24)
    if (hoy.length >= PEDIDOS_POR_DIA) return json({ error: 'Se llegó al máximo de pedidos por hoy.' }, 429)

    const nuevo = limpiarMaterial(d.id, body.material, ['c-']).map((m) => ({ ...m, de: 'cliente' as const }))
    const notas = String(body.notas ?? '')
    const previo = (d.material ?? []) as Material[]
    // Lo nuevo del cliente va primero (es lo real); si se pasa del tope, se cae lo más viejo
    const material = [...nuevo, ...previo.filter((m) => !nuevo.some((x) => x.path === m.path))].slice(0, MAX_MATERIAL)
    const { revision, cambios } = nuevoCambio(d, { autor: 'cliente', nombre: String(body.nombre ?? '') || null, notas, links: body.links, material: nuevo })
    const drive = revision.links.filter(esLinkDrive)
    if (!notas.trim() && !nuevo.length && !drive.length) return json({ error: 'Escribí qué cambiar o sumá material.' }, 400)
    const { error } = await admin.from('demos_armadas').update({ ...cambios, material }).eq('id', d.id)
    if (error) return json({ error: error.message }, 400)
    rehacer(d.id, drive)
    return json({ ok: true })
  }

  return json({ error: 'Acción desconocida.' }, 400)
}
