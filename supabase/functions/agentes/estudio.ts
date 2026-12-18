// Portal de prueba del panel de redes (herramienta "Estudio de contenido con IA"): un creador de contenido entra con
// su link secreto (/estudio/<clave>), sin sesión y sin ver nada del hub, y arma sub-paneles para él y sus clientes,
// cada uno con su marca: pega el Instagram y la web y, si quiere, suma fotos (un link de Drive o subidas desde la
// compu o el celular). El panel se arma solo (panel.ts) y cada uno tiene su link público /redes/<token>.
//
//   { accion: "estudio_estado", clave } → { cuenta: {nombre, tope, usados}, paneles: [...] }
//   { accion: "estudio_subida", clave, ext } → { path, token } para subir una foto al bucket "paneles"
//   { accion: "estudio_guardar", clave, id?, marca, instagram?, web?, drive?, media? } → crea o cambia un sub-panel y lo arma
//   { accion: "estudio_rehacer", clave, id } → lo vuelve a armar (lee Instagram de nuevo)
//   { accion: "estudio_borrar", clave, id } → lo borra con sus fotos (libera el lugar)
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { nuevoContexto, type Fila } from './comun.ts'
import { pedirPanel, type MediaPanel } from './panel.ts'
import { usuarioInstagram } from '../asistente/meta.ts'
import { esLinkDrive } from './drive.ts'

type Responder = (cuerpo: unknown, status?: number) => Response

const BUCKET = 'paneles'
const EXT = ['jpg', 'jpeg', 'png', 'webp']
/** Fotos por sub-panel (las que entran al panel son hasta 12; el resto queda de reserva) */
const MAX_MEDIA = 40
/** Entre dos rearmados del mismo panel */
const ESPERA_REHACER_MS = 5 * 60_000

const texto = (v: unknown, max: number) =>
  String(v ?? '')
    .trim()
    .slice(0, max)

function urlWeb(v: unknown): string | null {
  const t = texto(v, 300)
  if (!t) return null
  try {
    const u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`)
    return /^https?:$/.test(u.protocol) && u.hostname.includes('.') ? u.toString() : null
  } catch {
    return null
  }
}

/** Lo que ve el portal de cada sub-panel */
function resumen(p: Fila) {
  const c = (p.config ?? null) as Fila | null
  const trabajando = p.estado === 'trabajando' && Date.now() - new Date(String(p.updated_at)).getTime() < 6 * 60_000
  return {
    id: p.id,
    token: p.token,
    marca: p.marca,
    instagram: p.instagram,
    web: p.web,
    drive: p.drive,
    media: (p.media ?? []) as MediaPanel[],
    estado: p.estado === 'trabajando' && !trabajando ? 'error' : p.estado,
    error: p.estado === 'trabajando' && !trabajando ? 'Se cortó: volvé a armarlo.' : p.error,
    logo: c?.logo ?? null,
    handle: c?.handle ?? null,
    seguidores: c?.seguidores ?? null,
    avisos: (c?.avisos ?? []) as string[],
    actualizado: p.updated_at,
  }
}

export async function accionEstudio(
  admin: SupabaseClient,
  body: Record<string, unknown>,
  json: Responder,
  enSegundoPlano: (p: Promise<unknown>) => void,
  hayClaude: boolean,
): Promise<Response> {
  const clave = String(body.clave ?? '')
  if (!/^[0-9a-f-]{36}$/i.test(clave)) return json({ error: 'Link inválido.' }, 400)
  const { data: cuenta } = await admin.from('estudio_cuentas').select('id, nombre, tope, activa').eq('clave', clave).maybeSingle()
  if (!cuenta) return json({ error: 'Link inválido.' }, 404)
  if (!cuenta.activa) return json({ error: 'Esta cuenta está pausada. Escribinos para reactivarla.', pausada: true }, 403)

  const paneles = async () => {
    const { data } = await admin.from('paneles_redes').select('*').eq('cuenta_id', cuenta.id).order('created_at', { ascending: true })
    return (data ?? []) as Fila[]
  }
  const delaCuenta = async (id: unknown) => {
    if (typeof id !== 'string') return null
    const { data } = await admin.from('paneles_redes').select('*').eq('id', id).eq('cuenta_id', cuenta.id).maybeSingle()
    return (data as Fila | null) ?? null
  }
  const ctx = nuevoContexto(admin, null)

  if (body.accion === 'estudio_estado') {
    const lista = await paneles()
    return json({ cuenta: { nombre: cuenta.nombre, tope: cuenta.tope, usados: lista.length }, paneles: lista.map(resumen) })
  }

  if (body.accion === 'estudio_subida') {
    const ext = texto(body.ext, 5).toLowerCase().replace(/^\./, '')
    if (!EXT.includes(ext)) return json({ error: 'Solo fotos (JPG, PNG o WebP).' }, 400)
    const { data: hay } = await admin.storage.from(BUCKET).list(`cuentas/${cuenta.id}`, { limit: 1000 })
    if ((hay?.length ?? 0) >= cuenta.tope * MAX_MEDIA) return json({ error: 'Se llegó al máximo de fotos de la cuenta.' }, 429)
    const path = `cuentas/${cuenta.id}/m-${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 6)}.${ext === 'jpeg' ? 'jpg' : ext}`
    const { data, error } = await admin.storage.from(BUCKET).createSignedUploadUrl(path)
    if (error || !data) return json({ error: error?.message ?? 'No se pudo preparar la subida.' }, 500)
    return json({ path: data.path, token: data.token })
  }

  if (body.accion === 'estudio_guardar') {
    if (!hayClaude) return json({ error: 'El armado no está disponible en este momento. Probá en un rato.' }, 503)
    const marca = texto(body.marca, 80)
    const instagramTexto = texto(body.instagram, 200)
    const instagram = instagramTexto ? usuarioInstagram(instagramTexto) : null
    if (instagramTexto && !instagram) return json({ error: 'No entiendo ese Instagram: pegá el link del perfil o el @usuario.' }, 400)
    const web = urlWeb(body.web)
    if (texto(body.web, 300) && !web) return json({ error: 'No entiendo ese link de la web.' }, 400)
    const drive = texto(body.drive, 500) || null
    if (drive && !esLinkDrive(drive)) return json({ error: 'El link de Drive tiene que ser de drive.google.com.' }, 400)
    // Fotos: solo las subidas por esta cuenta (o las que ya eran del panel)
    const previo = typeof body.id === 'string' ? await delaCuenta(body.id) : null
    if (body.id && !previo) return json({ error: 'No encontré ese panel.' }, 404)
    const propias = new Set(((previo?.media ?? []) as MediaPanel[]).map((m) => m.path))
    const media: MediaPanel[] = (Array.isArray(body.media) ? body.media : [])
      .map((m) => (typeof m === 'string' ? { path: m } : (m as MediaPanel)))
      .filter((m) => typeof m?.path === 'string' && (m.path.startsWith(`cuentas/${cuenta.id}/m-`) || propias.has(m.path)))
      .slice(0, MAX_MEDIA)
      .map((m) => ({ path: m.path, ...(m.nombre ? { nombre: texto(m.nombre, 80) } : {}) }))
    if (!marca) return json({ error: 'Poné el nombre de la marca.' }, 400)
    if (!instagram && !media.length && !drive) return json({ error: 'Pegá el Instagram de la marca o sumá fotos.' }, 400)

    let fila: Fila
    if (previo) {
      if (previo.estado === 'trabajando' && Date.now() - new Date(String(previo.updated_at)).getTime() < 6 * 60_000)
        return json({ error: 'Se está armando: esperá a que termine.' }, 409)
      // Las fotos que se sacaron se borran (las de Drive viven en la carpeta del panel)
      const quitadas = [...propias].filter((p) => !media.some((m) => m.path === p))
      if (quitadas.length) await admin.storage.from(BUCKET).remove(quitadas)
      const { data, error } = await admin.from('paneles_redes').update({ marca, instagram, web, drive, media }).eq('id', previo.id).select('*').single()
      if (error) return json({ error: error.message }, 400)
      fila = data as Fila
    } else {
      const { count } = await admin.from('paneles_redes').select('id', { count: 'exact', head: true }).eq('cuenta_id', cuenta.id)
      if ((count ?? 0) >= cuenta.tope) return json({ error: `Llegaste a los ${cuenta.tope} paneles de la prueba. Borrá uno para armar otro.` }, 429)
      const { data, error } = await admin
        .from('paneles_redes')
        .insert({ cuenta_id: cuenta.id, marca, instagram, web, drive, media, pedido_por: `portal: ${cuenta.nombre}` })
        .select('*')
        .single()
      if (error) return json({ error: error.message }, 400)
      fila = data as Fila
    }
    await pedirPanel(ctx, { panelId: String(fila.id) }, true, enSegundoPlano)
    return json({ ok: true, id: fila.id, token: fila.token })
  }

  if (body.accion === 'estudio_rehacer') {
    if (!hayClaude) return json({ error: 'El armado no está disponible en este momento. Probá en un rato.' }, 503)
    const p = await delaCuenta(body.id)
    if (!p) return json({ error: 'No encontré ese panel.' }, 404)
    if (p.estado === 'listo' && Date.now() - new Date(String(p.updated_at)).getTime() < ESPERA_REHACER_MS)
      return json({ error: 'Se actualizó hace un momento: probá en unos minutos.' }, 429)
    return json(await pedirPanel(ctx, { panelId: String(p.id) }, true, enSegundoPlano))
  }

  if (body.accion === 'estudio_borrar') {
    const p = await delaCuenta(body.id)
    if (!p) return json({ error: 'No encontré ese panel.' }, 404)
    const subidas = ((p.media ?? []) as MediaPanel[]).map((m) => m.path).filter((x) => x.startsWith('cuentas/'))
    const { data: suyas } = await admin.storage.from(BUCKET).list(String(p.id), { limit: 200 })
    const borrar = [...subidas, ...(suyas ?? []).map((f) => `${p.id}/${f.name}`)]
    if (borrar.length) await admin.storage.from(BUCKET).remove(borrar)
    const { error } = await admin.from('paneles_redes').delete().eq('id', p.id)
    if (error) return json({ error: error.message }, 400)
    return json({ ok: true })
  }

  return json({ error: 'Pedido inválido.' }, 400)
}
