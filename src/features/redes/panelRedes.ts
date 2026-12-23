import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { llamar } from '../agentes/useAgentes'
import type { ConfigPanelRedes, PanelRedes } from '../../types/db'
import { PUENTE } from './puente'
import { PUENTE_CLIENTE } from './puenteCliente'

/**
 * Panel de redes (herramienta "Estudio de contenido con IA" = skill panel-redes). La función agentes arma el
 * config.json de la skill desde el Instagram de la marca; acá se llena la misma plantilla de la skill
 * (public/material/panel-redes/plantilla.html, copia de assets/panel_template.html) como hace build_panel.py, con las
 * imágenes como URLs del bucket en lugar de base64.
 */
const PLANTILLA = '/material/panel-redes/plantilla.html'
let plantilla: Promise<string> | null = null
const leerPlantilla = () =>
  (plantilla ??= fetch(PLANTILLA).then((r) => {
    if (!r.ok) throw new Error('No se encontró la plantilla del panel.')
    return r.text()
  }))

const html = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
/** JSON dentro de un <script>: que un "</script>" del texto no lo corte */
const json = (v: unknown) =>
  JSON.stringify(v)
    .replace(/</g, '\\u003c')
    .replace(/\u2028|\u2029/g, ' ')

/**
 * build_panel.py en el navegador: devuelve el HTML del panel. Con `hub` (el panel de brixx en /redes) suma el puente:
 * el calendario y las publicaciones pasan a ser la cola del hub, que publica sola (`puente.ts`). Con `cliente`, el del
 * link: aprueba, pide cambios y propone ideas (`puenteCliente.ts`).
 */
export async function armarHtmlPanel(c: ConfigPanelRedes, opciones: { hub?: boolean; cliente?: { demo?: boolean; ideas: string[] } } = {}): Promise<string> {
  const t = await leerPlantilla()
  const total = c.posts.length
  const posts = c.posts.map((p) => ({ ...p, seq: total + 1 - p.n, date: p.date || c.default_date }))
  const cfg = { EST: c.est, HK: c.hooks, SNAP: { at: c.snapshot?.at ?? '', d: c.snapshot?.likes_comments ?? {} }, nonService: c.nonService ?? [], COMP: c.competencia ?? null }
  const col = c.colors
  const rep: Record<string, string> = {
    __DATA__: json(posts),
    __CFG__: json(cfg),
    __LOGO__: html(c.logo),
    __PHOTO__: c.hero_photo.replace(/"/g, '%22'),
    __FONT__: `${window.location.origin}/material/panel-redes/dm-sans.woff2`,
    __BRAND__: html(c.brand),
    __HANDLE__: html(c.handle),
    __TAGLINE__: html(c.tagline),
    __KEY__: c.key.replace(/[^a-z0-9_]/gi, ''),
    __GOLD__: col.gold,
    __GOLD2__: col.gold2,
    __GOLDD__: col.goldd,
    __DARK__: col.dark,
    __INK__: col.ink,
    __CREAM__: col.cream,
  }
  let salida = t
  for (const [k, v] of Object.entries(rep)) salida = salida.split(k).join(v)
  // La firma de la herramienta, chica al pie de todos los paneles (fuera de la plantilla de la skill, que queda igual)
  const puente = opciones.hub ? PUENTE : opciones.cliente ? `<script>window.__CONTENIDO=${json(opciones.cliente)}</script>${PUENTE_CLIENTE}` : ''
  return salida.replace(/<\/body>(?![\s\S]*<\/body>)/, () => `${FIRMA}${puente}</body>`)
}

const FIRMA =
  '<footer style="text-align:center;padding:22px 16px 28px;font-size:11.5px;font-weight:400;letter-spacing:.02em;color:var(--mut)">' +
  'Tecnología de <b style="font-weight:600">brixx</b></footer>'

/** Pide (o rehace) el panel a la función; responde enseguida y se arma en segundo plano */
export const pedirPanel = (d: { prospecto_id?: string; propio?: boolean; token?: string }, rehacer = false) =>
  llamar({ accion: 'panel_redes', ...d, rehacer }) as Promise<{ estado: PanelRedes['estado']; token: string }>

/** El panel de un cliente (bloque Instagram de la carpeta): se relee cada 6 s mientras se arma */
export function usePanelCliente(prospectoId: string) {
  const [panel, setPanel] = useState<PanelRedes | null>(null)
  const [error, setError] = useState<string | null>(null)
  const leer = useCallback(async () => {
    const { data } = await supabase
      .from('paneles_redes')
      .select('id, prospecto_id, propio, token, estado, error, updated_at')
      .eq('prospecto_id', prospectoId)
      .maybeSingle()
    setPanel((data as PanelRedes | null) ?? null)
  }, [prospectoId])
  useEffect(() => {
    void leer()
  }, [leer])
  const trabajando = panel?.estado === 'trabajando' && Date.now() - new Date(panel.updated_at).getTime() < 6 * 60_000
  useEffect(() => {
    if (!trabajando) return
    const t = setInterval(() => void leer(), 6000)
    return () => clearInterval(t)
  }, [trabajando, leer])
  const armar = async (rehacer = false) => {
    setError(null)
    try {
      await pedirPanel({ prospecto_id: prospectoId }, rehacer)
      await leer()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo armar el panel.')
    }
  }
  return { panel, trabajando, error: error ?? (panel?.estado === 'error' ? panel.error : null), armar }
}

/** El panel de un link /redes/:token (sin sesión): si no está y entra un socio, lo arma y espera */
export function usePanelPublico(token: string | undefined, conSesion: boolean) {
  const [datos, setDatos] = useState<{ estado: PanelRedes['estado']; config: ConfigPanelRedes | null; actualizado: string } | null>(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const pedido = useRef(false)
  const leer = useCallback(async () => {
    if (!token || !/^[0-9a-f-]{36}$/i.test(token)) return setCargando(false)
    const { data } = await supabase.rpc('panel_redes_publico', { t: token })
    setDatos((data as typeof datos) ?? null)
    setCargando(false)
  }, [token])
  useEffect(() => {
    void leer()
  }, [leer])
  const falta = !!datos && datos.estado !== 'listo'
  const trabajando = datos?.estado === 'trabajando' && Date.now() - new Date(datos.actualizado).getTime() < 6 * 60_000
  useEffect(() => {
    if (!falta || !conSesion || !token) return
    if (!trabajando && !pedido.current && datos?.estado !== 'error') {
      pedido.current = true
      pedirPanel({ token })
        .then(() => leer())
        .catch((e) => setError(e instanceof Error ? e.message : 'No se pudo armar el panel.'))
    }
    const t = setInterval(() => void leer(), 6000)
    return () => clearInterval(t)
  }, [falta, trabajando, conSesion, token, datos?.estado, leer])
  const rehacer = async () => {
    if (!token) return
    setError(null)
    try {
      await pedirPanel({ token }, true)
      await leer()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo rehacer el panel.')
    }
  }
  return { datos, cargando, error, rehacer }
}
