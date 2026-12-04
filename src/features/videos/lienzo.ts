// Dibuja un cuadro del video explicativo en un lienzo de 1920×1080. Es una función pura del tiempo:
// la usa el reproductor y la descarga (que graba el lienzo), así lo que se ve es lo que se baja.
// Estética del video de Alcione Deco: fondo carbón, acento azul de brixx, charla de WhatsApp, subtítulos
// con la palabra que se está diciendo resaltada. Los colores salen de los tokens de index.css.
import type { EscenaVideo, GuionVideo } from '../../types/db'
import { escenaEn, type Linea } from './linea'

export const ANCHO = 1920
export const ALTO = 1080

const FUENTE = 'Figtree, system-ui, sans-serif'
const TITULOS = '"Bricolage Grotesque", Figtree, system-ui, sans-serif'

type Paleta = Record<
  | 'fondo'
  | 'superficie'
  | 'elevada'
  | 'borde'
  | 'texto'
  | 'suave'
  | 'tenue'
  | 'acento'
  | 'acentoTexto'
  | 'acentoClaro'
  | 'acentoTenue'
  | 'ok'
  | 'okTenue'
  | 'aviso'
  | 'avisoTenue'
  | 'violeta'
  | 'violetaTenue'
  | 'naranja'
  | 'turquesa',
  string
>

let paleta: Paleta | null = null
function colores(): Paleta {
  if (paleta) return paleta
  const css = getComputedStyle(document.documentElement)
  const t = (n: string, r: string) => css.getPropertyValue(`--color-${n}`).trim() || r
  paleta = {
    fondo: t('fondo', '#121316'),
    superficie: t('superficie', '#1b1d22'),
    elevada: t('elevada', '#24262c'),
    borde: t('borde', '#33363e'),
    texto: t('texto', '#edebe5'),
    suave: t('suave', '#c4c7ce'),
    tenue: t('tenue', '#a2a6af'),
    acento: t('acento', '#2d61fe'),
    acentoTexto: t('acento-texto', '#9db2ff'),
    acentoClaro: t('acento-claro', '#c4cffe'),
    acentoTenue: t('acento-tenue', '#1a2547'),
    ok: t('ok', '#5bc48d'),
    okTenue: t('ok-tenue', '#173326'),
    aviso: t('aviso', '#e8b44f'),
    avisoTenue: t('aviso-tenue', '#352812'),
    violeta: t('violeta', '#a68bff'),
    violetaTenue: t('violeta-tenue', '#2b2347'),
    naranja: t('naranja', '#f07a45'),
    turquesa: t('turquesa', '#4fc9a6'),
  }
  return paleta
}

/** Que las fuentes del hub estén cargadas antes de dibujar (si no, el lienzo usa la del sistema) */
export async function cargarFuentes() {
  await Promise.all(
    ['700 40px "Bricolage Grotesque"', '400 30px Figtree', '600 30px Figtree', '700 30px Figtree'].map((f) => document.fonts.load(f).catch(() => null)),
  )
}

// ---------------------------------------------------------------------------
// Ayudas
// ---------------------------------------------------------------------------
const lim = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const suave = (x: number) => {
  const u = lim(x)
  return 1 - Math.pow(1 - u, 3)
}
/** Aparece en `dur` segundos desde `desde` (0 → 1) */
const entrada = (t: number, desde: number, dur = 0.45) => suave((t - desde) / dur)

function caja(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, relleno?: string | CanvasGradient, borde?: string | CanvasGradient, grosor = 2) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
  if (relleno) {
    ctx.fillStyle = relleno
    ctx.fill()
  }
  if (borde) {
    ctx.strokeStyle = borde
    ctx.lineWidth = grosor
    ctx.stroke()
  }
}

/** Corta un texto en renglones que entran en `ancho` */
function renglones(ctx: CanvasRenderingContext2D, texto: string, ancho: number): string[] {
  const out: string[] = []
  for (const parrafo of texto.split('\n')) {
    let linea = ''
    for (const palabra of parrafo.split(/\s+/).filter(Boolean)) {
      const prueba = linea ? `${linea} ${palabra}` : palabra
      if (ctx.measureText(prueba).width > ancho && linea) {
        out.push(linea)
        linea = palabra
      } else linea = prueba
    }
    if (linea) out.push(linea)
  }
  return out
}

function textoEn(ctx: CanvasRenderingContext2D, texto: string, x: number, y: number, ancho: number, alto: number, max = 99): number {
  const ls = renglones(ctx, texto, ancho).slice(0, max)
  ls.forEach((l, i) => ctx.fillText(l, x, y + i * alto))
  return ls.length * alto
}

const fuente = (peso: number, tam: number, familia = FUENTE) => `${peso} ${tam}px ${familia}`

function etiquetaSeccion(ctx: CanvasRenderingContext2D, texto: string, x: number, y: number) {
  const c = colores()
  ctx.fillStyle = c.acento
  ctx.beginPath()
  ctx.arc(x + 7, y - 8, 7, 0, Math.PI * 2)
  ctx.fill()
  ctx.font = fuente(700, 22)
  ctx.fillStyle = c.acentoTexto
  ctx.letterSpacing = '4px'
  ctx.fillText(texto.toUpperCase(), x + 26, y)
  ctx.letterSpacing = '0px'
}

function logo(ctx: CanvasRenderingContext2D, x: number, y: number, tam: number) {
  const c = colores()
  caja(ctx, x, y, tam, tam, tam * 0.26, '#000', c.borde, 1.5)
  const m = tam * 0.24
  const s = (tam - 2 * m) / 176
  const r = (rx: number, ry: number, w: number, h: number, color: string) => caja(ctx, x + m + rx * s, y + m + ry * s * 0.95 + tam * 0.02, w * s, h * s * 0.95, 17 * s, color)
  r(97, 0, 79, 74, '#fff')
  r(0, 90, 79, 78, c.acento)
  r(97, 90, 79, 78, c.acentoClaro)
}

// ---------------------------------------------------------------------------
// Fondo y cabecera (todas las escenas)
// ---------------------------------------------------------------------------
let fondoCache: HTMLCanvasElement | null = null
function fondo(ctx: CanvasRenderingContext2D) {
  if (!fondoCache) {
    const c = colores()
    const f = document.createElement('canvas')
    f.width = ANCHO
    f.height = ALTO
    const g = f.getContext('2d')!
    g.fillStyle = c.fondo
    g.fillRect(0, 0, ANCHO, ALTO)
    const azul = g.createRadialGradient(0, ALTO, 0, 0, ALTO, 1100)
    azul.addColorStop(0, `${c.acento}38`)
    azul.addColorStop(1, `${c.acento}00`)
    g.fillStyle = azul
    g.fillRect(0, 0, ANCHO, ALTO)
    const naranja = g.createRadialGradient(ANCHO, ALTO, 0, ANCHO, ALTO, 900)
    naranja.addColorStop(0, `${c.naranja}22`)
    naranja.addColorStop(1, `${c.naranja}00`)
    g.fillStyle = naranja
    g.fillRect(0, 0, ANCHO, ALTO)
    fondoCache = f
  }
  ctx.drawImage(fondoCache, 0, 0)
}

function cabecera(ctx: CanvasRenderingContext2D, guion: GuionVideo) {
  const c = colores()
  logo(ctx, 56, 34, 50)
  ctx.textBaseline = 'middle'
  ctx.font = fuente(700, 32)
  ctx.fillStyle = c.texto
  ctx.fillText('brixx', 122, 60)
  const wb = ctx.measureText('brixx').width
  ctx.font = fuente(600, 32)
  ctx.fillStyle = c.suave
  ctx.fillText(` × ${guion.cliente}`, 122 + wb, 60)
  ctx.font = fuente(600, 24)
  const w = ctx.measureText(guion.etiqueta).width + 44
  caja(ctx, ANCHO - 56 - w, 36, w, 48, 24, c.acentoTenue, `${c.acento}aa`)
  ctx.fillStyle = c.acentoClaro
  ctx.fillText(guion.etiqueta, ANCHO - 56 - w + 22, 61)
  ctx.textBaseline = 'alphabetic'
}

// ---------------------------------------------------------------------------
// Subtítulos: el renglón que se está diciendo, con la palabra actual resaltada
// ---------------------------------------------------------------------------
function subtitulos(ctx: CanvasRenderingContext2D, linea: Linea, t: number) {
  const c = colores()
  const i = escenaEn(linea, t)
  const ps = linea.palabras.filter((p) => p.escena === i)
  if (!ps.length || t < ps[0].s - 0.1 || t > ps[ps.length - 1].e + 0.6) return
  // Renglones de hasta ~40 letras, cortando en puntos y comas cuando se puede
  const grupos: (typeof ps)[] = []
  let actual: typeof ps = []
  let largo = 0
  for (const p of ps) {
    if (actual.length && largo + p.w.length > 40) {
      grupos.push(actual)
      actual = []
      largo = 0
    }
    actual.push(p)
    largo += p.w.length + 1
    if (/[.!?]$/.test(p.w) && largo > 16) {
      grupos.push(actual)
      actual = []
      largo = 0
    }
  }
  if (actual.length) grupos.push(actual)
  const g = grupos.find((gr) => t <= gr[gr.length - 1].e + 0.15) ?? grupos[grupos.length - 1]
  ctx.font = fuente(700, 50)
  ctx.textBaseline = 'middle'
  const esp = ctx.measureText(' ').width
  const anchos = g.map((p) => ctx.measureText(p.w).width)
  const total = anchos.reduce((a, b) => a + b, 0) + esp * (g.length - 1)
  let x = (ANCHO - total) / 2
  const y = 985
  g.forEach((p, k) => {
    const dicha = t >= p.s
    const ahora = t >= p.s && t < (g[k + 1]?.s ?? p.e + 0.25)
    if (ahora) caja(ctx, x - 10, y - 34, anchos[k] + 20, 68, 12, c.acento)
    ctx.fillStyle = dicha ? '#fff' : `${c.texto}66`
    ctx.fillText(p.w, x, y + 2)
    x += anchos[k] + esp
  })
  ctx.textBaseline = 'alphabetic'
}

// ---------------------------------------------------------------------------
// Un celular de verdad con WhatsApp adentro (lo que el cliente ya conoce: modo claro, burbujas verdes y
// blancas, tildes azules, "escribiendo…"). Los colores de WhatsApp son de la app que imitamos, no del hub.
// ---------------------------------------------------------------------------
const WA = {
  fondo: '#efeae2',
  dibujo: '#d6cdbf',
  cabecera: '#f6f6f6',
  linea: '#dedfe2',
  texto: '#111b21',
  gris: '#667781',
  saliente: '#d9fdd3',
  entrante: '#ffffff',
  verde: '#25d366',
  verdeTexto: '#00a884',
  tilde: '#53bdeb',
  azulIos: '#007aff',
  aviso: '#ffeecd',
  avisoTexto: '#54656f',
  barra: '#f0f2f5',
  cuerpo: '#141518',
}

let dibujoWa: CanvasPattern | null = null
/** El fondo de WhatsApp con sus dibujitos (tenues) */
function fondoWhatsApp(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  if (!dibujoWa) {
    const t = document.createElement('canvas')
    t.width = 220
    t.height = 220
    const g = t.getContext('2d')!
    g.fillStyle = WA.fondo
    g.fillRect(0, 0, 220, 220)
    g.strokeStyle = WA.dibujo
    g.lineWidth = 2
    g.globalAlpha = 0.55
    const formas: [number, number, number][] = [
      [30, 30, 0], [110, 20, 1], [180, 60, 2], [60, 100, 3], [150, 120, 0], [30, 170, 1], [110, 180, 2], [190, 190, 3],
    ]
    for (const [fx, fy, tipo] of formas) {
      g.beginPath()
      if (tipo === 0) g.arc(fx, fy, 9, 0, Math.PI * 2)
      else if (tipo === 1) g.roundRect(fx - 10, fy - 7, 20, 14, 4)
      else if (tipo === 2) {
        g.moveTo(fx - 10, fy + 6)
        g.quadraticCurveTo(fx, fy - 14, fx + 10, fy + 6)
      } else {
        g.moveTo(fx - 8, fy)
        g.lineTo(fx + 8, fy)
        g.moveTo(fx, fy - 8)
        g.lineTo(fx, fy + 8)
      }
      g.stroke()
    }
    dibujoWa = ctx.createPattern(t, 'repeat')
  }
  ctx.save()
  ctx.translate(x, y)
  ctx.fillStyle = dibujoWa ?? WA.fondo
  ctx.fillRect(0, 0, w, h)
  ctx.restore()
}

/** Dos tildes (azules = leído) */
function tildes(ctx: CanvasRenderingContext2D, x: number, y: number, k: number) {
  ctx.save()
  ctx.strokeStyle = WA.tilde
  ctx.lineWidth = 1.8 * k
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const dx of [0, 5 * k]) {
    ctx.beginPath()
    ctx.moveTo(x + dx, y)
    ctx.lineTo(x + dx + 3.5 * k, y + 3.5 * k)
    ctx.lineTo(x + dx + 10 * k, y - 4 * k)
    ctx.stroke()
  }
  ctx.restore()
}

/** El micrófono del campo de escribir, en un círculo verde */
function microfono(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.save()
  ctx.fillStyle = WA.verdeTexto
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#fff'
  ctx.strokeStyle = '#fff'
  ctx.lineWidth = r * 0.12
  caja(ctx, x - r * 0.18, y - r * 0.5, r * 0.36, r * 0.62, r * 0.18, '#fff')
  ctx.beginPath()
  ctx.arc(x, y - r * 0.05, r * 0.32, 0.1 * Math.PI, 0.9 * Math.PI)
  ctx.moveTo(x, y + r * 0.27)
  ctx.lineTo(x, y + r * 0.45)
  ctx.stroke()
  ctx.restore()
}

/**
 * Un iPhone (marco, botones, isla, barra de estado y la rayita de abajo). `pantalla` dibuja lo de adentro entre la
 * barra de estado y la rayita; `abajo` es el color de la franja de la rayita (el de la última barra de la app).
 */
function celular(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  pantalla: (sx: number, sy: number, sw: number, sh: number, k: number) => void,
  arriba: string = WA.cabecera,
  abajo: string = WA.barra,
) {
  const k = w / 400
  const r = 62 * k
  ctx.save()
  // sombra en el piso y del cuerpo
  ctx.shadowColor = '#000000c0'
  ctx.shadowBlur = 80 * k
  ctx.shadowOffsetY = 34 * k
  caja(ctx, x, y, w, h, r, WA.cuerpo)
  ctx.restore()
  // botones del costado
  ctx.fillStyle = '#3b3e45'
  ;[
    [x - 4 * k, y + h * 0.17, h * 0.045],
    [x - 4 * k, y + h * 0.25, h * 0.08],
    [x - 4 * k, y + h * 0.35, h * 0.08],
    [x + w, y + h * 0.27, h * 0.12],
  ].forEach(([bx, by, bh]) => caja(ctx, bx, by, 5 * k, bh, 2 * k, '#3b3e45'))
  // borde de metal
  const metal = ctx.createLinearGradient(x, y, x + w, y + h)
  metal.addColorStop(0, '#8b8f98')
  metal.addColorStop(0.35, '#3a3d44')
  metal.addColorStop(0.7, '#6d717a')
  metal.addColorStop(1, '#2e3036')
  caja(ctx, x, y, w, h, r, undefined, metal, 5 * k)
  // pantalla
  const b = 15 * k
  const sx = x + b
  const sy = y + b
  const sw = w - 2 * b
  const sh = h - 2 * b
  const barra = 50 * k
  const raya = 30 * k
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(sx, sy, sw, sh, r - b)
  ctx.clip()
  ctx.fillStyle = arriba
  ctx.fillRect(sx, sy, sw, barra)
  ctx.fillStyle = abajo
  ctx.fillRect(sx, sy + sh - raya, sw, raya)
  ctx.save()
  ctx.beginPath()
  ctx.rect(sx, sy + barra, sw, sh - barra - raya)
  ctx.clip()
  pantalla(sx, sy + barra, sw, sh - barra - raya, k)
  ctx.restore()
  // barra de estado: hora, isla, señal, wifi y batería
  ctx.fillStyle = WA.texto
  ctx.font = fuente(700, 17 * k)
  ctx.textBaseline = 'middle'
  ctx.fillText('10:24', sx + 34 * k, sy + 27 * k)
  ctx.textBaseline = 'alphabetic'
  caja(ctx, sx + sw / 2 - 52 * k, sy + 11 * k, 104 * k, 30 * k, 15 * k, '#000')
  const dx = sx + sw - 34 * k
  for (let i = 0; i < 4; i++) caja(ctx, dx - 82 * k + i * 6 * k, sy + 32 * k - (4 + i * 3) * k, 4 * k, (4 + i * 3) * k, 1 * k, WA.texto)
  ctx.strokeStyle = WA.texto
  ctx.lineWidth = 2 * k
  for (let i = 0; i < 3; i++) {
    ctx.beginPath()
    ctx.arc(dx - 44 * k, sy + 33 * k, (3 + i * 4) * k, 1.25 * Math.PI, 1.75 * Math.PI)
    ctx.stroke()
  }
  caja(ctx, dx - 27 * k, sy + 20 * k, 25 * k, 13 * k, 4 * k, undefined, `${WA.texto}88`, 1.5 * k)
  caja(ctx, dx - 25 * k, sy + 22 * k, 17 * k, 9 * k, 2 * k, WA.texto)
  // la rayita
  caja(ctx, sx + sw / 2 - 66 * k, sy + sh - 14 * k, 132 * k, 5 * k, 3 * k, WA.texto)
  // un reflejo muy suave sobre el vidrio
  const brillo = ctx.createLinearGradient(sx, sy, sx + sw, sy + sh * 0.6)
  brillo.addColorStop(0, '#ffffff14')
  brillo.addColorStop(0.4, '#ffffff00')
  ctx.fillStyle = brillo
  ctx.fillRect(sx, sy, sw, sh)
  ctx.restore()
}

type MensajeWa = { texto: string; sale: boolean; nombre?: string; aviso?: boolean; desde: number; hora: string }

/**
 * Una charla de WhatsApp dentro del celular. Los mensajes que salen (los del dueño del teléfono) van a la derecha en
 * verde, los que entran en blanco a la izquierda. Aparecen de a uno (`desde`) y la charla sube como en el teléfono.
 */
function pantallaChat(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  k: number,
  o: { nombre: string; estado: string; color: string; mensajes: MensajeWa[]; escribiendo: boolean; u: number },
) {
  const cab = 64 * k
  const pie = 58 * k
  // cabecera: volver, foto, nombre, estado, videollamada y llamada
  ctx.fillStyle = WA.cabecera
  ctx.fillRect(sx, sy, sw, cab)
  ctx.fillStyle = WA.linea
  ctx.fillRect(sx, sy + cab - 1, sw, 1)
  ctx.strokeStyle = WA.azulIos
  ctx.lineWidth = 3 * k
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(sx + 26 * k, sy + 20 * k)
  ctx.lineTo(sx + 15 * k, sy + 32 * k)
  ctx.lineTo(sx + 26 * k, sy + 44 * k)
  ctx.stroke()
  const av = sx + 58 * k
  ctx.fillStyle = o.color
  ctx.beginPath()
  ctx.arc(av, sy + 32 * k, 20 * k, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#fff'
  ctx.font = fuente(700, 19 * k)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText((o.nombre.trim()[0] ?? '·').toUpperCase(), av, sy + 33 * k)
  ctx.textAlign = 'left'
  ctx.fillStyle = WA.texto
  ctx.font = fuente(700, 18 * k)
  ctx.fillText(o.nombre, av + 30 * k, sy + 23 * k, sw - 150 * k)
  ctx.fillStyle = o.escribiendo ? WA.verdeTexto : WA.gris
  ctx.font = fuente(500, 14 * k)
  ctx.fillText(o.escribiendo ? 'escribiendo…' : o.estado, av + 30 * k, sy + 44 * k, sw - 150 * k)
  ctx.textBaseline = 'alphabetic'
  // videollamada y teléfono
  ctx.strokeStyle = WA.azulIos
  ctx.lineWidth = 2.2 * k
  const ix = sx + sw - 50 * k
  ctx.beginPath()
  ctx.roundRect(ix, sy + 24 * k, 22 * k, 16 * k, 4 * k)
  ctx.moveTo(ix + 22 * k, sy + 30 * k)
  ctx.lineTo(ix + 30 * k, sy + 25 * k)
  ctx.lineTo(ix + 30 * k, sy + 39 * k)
  ctx.lineTo(ix + 22 * k, sy + 34 * k)
  ctx.stroke()

  // fondo con dibujitos y los mensajes
  const top = sy + cab
  const bot = sy + sh - pie
  fondoWhatsApp(ctx, sx, top, sw, bot - top)
  const maxW = sw * 0.78
  const pad = 12 * k
  const tam = 19 * k
  const lh = 25 * k
  type Medida = MensajeWa & { ls: string[]; w: number; h: number; enLinea: boolean }
  const medidas: Medida[] = o.mensajes.map((m) => {
    if (m.aviso) {
      ctx.font = fuente(500, 14 * k)
      const ls = renglones(ctx, m.texto, sw * 0.76)
      return { ...m, ls, w: Math.max(...ls.map((l) => ctx.measureText(l).width)) + 24 * k, h: ls.length * 19 * k + 14 * k, enLinea: true }
    }
    ctx.font = fuente(400, tam)
    const ls = renglones(ctx, m.texto, maxW - pad * 2)
    const anchoLs = Math.max(...ls.map((l) => ctx.measureText(l).width))
    ctx.font = fuente(400, 12 * k)
    const hw = ctx.measureText(m.hora).width + (m.sale ? 22 * k : 0) + 10 * k
    ctx.font = fuente(400, tam)
    const ultima = ctx.measureText(ls[ls.length - 1]).width
    const enLinea = ultima + hw < maxW - pad * 2
    const nombreH = m.nombre ? 20 * k : 0
    ctx.font = fuente(700, 14 * k)
    const nombreW = m.nombre ? ctx.measureText(m.nombre).width : 0
    const w = Math.max(anchoLs + (enLinea && ls.length === 1 ? hw : 0), enLinea ? 0 : hw, nombreW) + pad * 2
    const h = nombreH + ls.length * lh + (enLinea ? 0 : 18 * k) + 16 * k
    return { ...m, ls, w: Math.min(maxW, Math.max(w, 70 * k)), h, enLinea }
  })
  let y = bot - 10 * k
  if (o.escribiendo) y -= 48 * k
  const dibujar: { m: Medida; y: number }[] = []
  for (let i = medidas.length - 1; i >= 0; i--) {
    y -= medidas[i].h
    dibujar.unshift({ m: medidas[i], y })
    y -= 8 * k
    if (y < top) break
  }
  if (y > top + 46 * k) {
    // la fecha arriba, como en WhatsApp
    ctx.font = fuente(600, 13 * k)
    const tw = ctx.measureText('Hoy').width + 24 * k
    caja(ctx, sx + (sw - tw) / 2, y - 34 * k, tw, 26 * k, 8 * k, '#ffffffe6')
    ctx.fillStyle = WA.avisoTexto
    ctx.textAlign = 'center'
    ctx.fillText('Hoy', sx + sw / 2, y - 16 * k)
    ctx.textAlign = 'left'
  }
  for (const { m, y: by } of dibujar) {
    const ap = entrada(o.u, m.desde, 0.28)
    if (ap <= 0) continue
    ctx.save()
    ctx.globalAlpha *= ap
    const dy = (1 - ap) * 18 * k
    if (m.aviso) {
      const bx = sx + (sw - m.w) / 2
      caja(ctx, bx, by + dy, m.w, m.h, 8 * k, WA.aviso)
      ctx.fillStyle = WA.avisoTexto
      ctx.font = fuente(500, 14 * k)
      ctx.textAlign = 'center'
      m.ls.forEach((l, i) => ctx.fillText(l, sx + sw / 2, by + dy + 21 * k + i * 19 * k))
      ctx.textAlign = 'left'
      ctx.restore()
      continue
    }
    const bx = m.sale ? sx + sw - 10 * k - m.w : sx + 10 * k
    ctx.shadowColor = '#0000001f'
    ctx.shadowBlur = 2 * k
    ctx.shadowOffsetY = 1 * k
    caja(ctx, bx, by + dy, m.w, m.h, 10 * k, m.sale ? WA.saliente : WA.entrante)
    ctx.shadowColor = 'transparent'
    // la colita de la burbuja
    ctx.fillStyle = m.sale ? WA.saliente : WA.entrante
    ctx.beginPath()
    if (m.sale) {
      ctx.moveTo(bx + m.w - 8 * k, by + dy)
      ctx.lineTo(bx + m.w + 8 * k, by + dy)
      ctx.lineTo(bx + m.w, by + dy + 12 * k)
    } else {
      ctx.moveTo(bx + 8 * k, by + dy)
      ctx.lineTo(bx - 8 * k, by + dy)
      ctx.lineTo(bx, by + dy + 12 * k)
    }
    ctx.fill()
    let ty = by + dy + 8 * k + 18 * k
    if (m.nombre) {
      ctx.fillStyle = WA.verdeTexto
      ctx.font = fuente(700, 14 * k)
      ctx.fillText(m.nombre, bx + pad, by + dy + 22 * k)
      ty += 20 * k
    }
    ctx.fillStyle = WA.texto
    ctx.font = fuente(400, tam)
    m.ls.forEach((l, i) => ctx.fillText(l, bx + pad, ty + i * lh))
    // hora y tildes abajo a la derecha
    const hy = by + dy + m.h - 9 * k
    ctx.font = fuente(400, 12 * k)
    ctx.fillStyle = WA.gris
    ctx.textAlign = 'right'
    const hx = bx + m.w - pad - (m.sale ? 20 * k : 0)
    ctx.fillText(m.hora, hx, hy)
    ctx.textAlign = 'left'
    if (m.sale) tildes(ctx, hx + 5 * k, hy - 4 * k, k)
    ctx.restore()
  }
  if (o.escribiendo) {
    const bx = sx + 10 * k
    const by = bot - 10 * k - 40 * k
    caja(ctx, bx, by, 70 * k, 40 * k, 10 * k, WA.entrante)
    for (let i = 0; i < 3; i++) {
      const fase = (o.u * 2.6 + i * 0.3) % 1
      ctx.fillStyle = WA.gris
      ctx.save()
      ctx.globalAlpha *= 0.35 + 0.65 * Math.sin(fase * Math.PI)
      ctx.beginPath()
      ctx.arc(bx + 20 * k + i * 15 * k, by + 20 * k, 4.5 * k, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
  }
  // campo de escribir
  ctx.fillStyle = WA.barra
  ctx.fillRect(sx, bot, sw, pie)
  ctx.strokeStyle = WA.azulIos
  ctx.lineWidth = 2.4 * k
  ctx.beginPath()
  ctx.moveTo(sx + 22 * k, bot + 29 * k)
  ctx.lineTo(sx + 38 * k, bot + 29 * k)
  ctx.moveTo(sx + 30 * k, bot + 21 * k)
  ctx.lineTo(sx + 30 * k, bot + 37 * k)
  ctx.stroke()
  caja(ctx, sx + 50 * k, bot + 12 * k, sw - 110 * k, 34 * k, 17 * k, '#fff', WA.linea, 1)
  ctx.fillStyle = WA.gris
  ctx.font = fuente(400, 15 * k)
  ctx.fillText('Mensaje', sx + 66 * k, bot + 34 * k)
  microfono(ctx, sx + sw - 30 * k, bot + 29 * k, 18 * k)
}

/** La lista de chats de WhatsApp: los que van llegando arriba, con el globito verde de no leídos */
function pantallaChats(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  k: number,
  filas: { de: string; texto: string; desde: number; color: string }[],
  u: number,
) {
  ctx.fillStyle = '#fff'
  ctx.fillRect(sx, sy, sw, sh)
  ctx.fillStyle = WA.texto
  ctx.font = fuente(800, 34 * k)
  ctx.fillText('Chats', sx + 20 * k, sy + 48 * k)
  caja(ctx, sx + 18 * k, sy + 64 * k, sw - 36 * k, 36 * k, 11 * k, WA.barra)
  ctx.fillStyle = WA.gris
  ctx.font = fuente(400, 16 * k)
  ctx.fillText('Buscar', sx + 46 * k, sy + 88 * k)
  ctx.strokeStyle = WA.gris
  ctx.lineWidth = 1.8 * k
  ctx.beginPath()
  ctx.arc(sx + 33 * k, sy + 81 * k, 5.5 * k, 0, Math.PI * 2)
  ctx.stroke()
  const fh = 88 * k
  const y0 = sy + 116 * k
  // la más nueva arriba; las de antes bajan una fila cuando entra otra
  const llegadas = filas.filter((f) => u >= f.desde)
  llegadas.forEach((f, i) => {
    const orden = llegadas.length - 1 - i
    const entra = entrada(u, f.desde, 0.35)
    const baja = llegadas[i + 1] ? entrada(u, llegadas[llegadas.length - 1].desde, 0.35) : 1
    const pos = orden === 0 ? 0 : orden - 1 + baja
    const y = y0 + pos * fh - (orden === 0 ? (1 - entra) * fh * 0.6 : 0)
    if (y > sy + sh) return
    ctx.save()
    ctx.globalAlpha *= orden === 0 ? entra : 1
    if (orden === 0 && u - f.desde < 1.4) {
      ctx.fillStyle = '#e7fce3'
      ctx.fillRect(sx, y, sw, fh)
    }
    ctx.fillStyle = f.color
    ctx.beginPath()
    ctx.arc(sx + 46 * k, y + fh / 2, 29 * k, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#fff'
    ctx.font = fuente(700, 22 * k)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText((f.de.trim()[0] ?? '·').toUpperCase(), sx + 46 * k, y + fh / 2 + 1)
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    ctx.fillStyle = WA.texto
    ctx.font = fuente(700, 21 * k)
    ctx.fillText(f.de, sx + 84 * k, y + 36 * k, sw - 170 * k)
    ctx.fillStyle = WA.gris
    ctx.font = fuente(400, 18 * k)
    ctx.fillText(f.texto, sx + 84 * k, y + 64 * k, sw - 140 * k)
    ctx.fillStyle = WA.verdeTexto
    ctx.font = fuente(600, 15 * k)
    ctx.textAlign = 'right'
    ctx.fillText('ahora', sx + sw - 18 * k, y + 34 * k)
    ctx.textAlign = 'left'
    ctx.fillStyle = WA.verde
    ctx.beginPath()
    ctx.arc(sx + sw - 30 * k, y + 60 * k, 13 * k, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#fff'
    ctx.font = fuente(700, 15 * k)
    ctx.textAlign = 'center'
    ctx.fillText('1', sx + sw - 30 * k, y + 65 * k)
    ctx.textAlign = 'left'
    ctx.fillStyle = WA.linea
    ctx.fillRect(sx + 84 * k, y + fh - 1, sw - 84 * k, 1)
    ctx.restore()
  })
}

// ---------------------------------------------------------------------------
// Escenas
// ---------------------------------------------------------------------------
function apertura(ctx: CanvasRenderingContext2D, e: EscenaVideo, guion: GuionVideo, u: number) {
  const c = colores()
  const a = entrada(u, 0.1, 0.7)
  ctx.save()
  ctx.globalAlpha = a
  ctx.translate(0, (1 - a) * 40)
  ctx.textAlign = 'center'
  ctx.font = fuente(700, 24)
  ctx.fillStyle = c.acentoTexto
  ctx.letterSpacing = '5px'
  ctx.fillText(`PARA ${guion.cliente.toUpperCase()}`, ANCHO / 2, 330)
  ctx.letterSpacing = '0px'
  ctx.font = fuente(700, 96, TITULOS)
  ctx.fillStyle = c.texto
  const alto = textoEn(ctx, e.titulo ?? guion.titulo, ANCHO / 2, 450, 1500, 108, 3)
  if (e.subtitulo) {
    const b = entrada(u, 0.6, 0.6)
    ctx.globalAlpha = a * b
    ctx.font = fuente(500, 42)
    ctx.fillStyle = c.suave
    textoEn(ctx, e.subtitulo, ANCHO / 2, 450 + alto + 40, 1400, 54, 2)
  }
  ctx.restore()
}

/** Mensajes de las escenas chat seguidas con el mismo contacto (la charla continúa) */
function historial(guion: GuionVideo, i: number): EscenaVideo['mensajes'] {
  const out: EscenaVideo['mensajes'] = []
  const e = guion.escenas[i]
  for (let k = i - 1; k >= 0; k--) {
    const p = guion.escenas[k]
    if (p.tipo !== 'chat' || (p.contacto ?? '') !== (e.contacto ?? '')) break
    out.unshift(...p.mensajes)
  }
  return out
}

function chat(ctx: CanvasRenderingContext2D, e: EscenaVideo, guion: GuionVideo, i: number, u: number, dur: number) {
  const c = colores()
  const interno = e.vista === 'equipo'
  const contacto = e.contacto?.trim() || (interno ? 'El dueño' : 'Tu cliente')
  // A la izquierda, el celular de quien escribe: el cliente del negocio (le contesta el negocio) o el dueño / un
  // profesional (le contesta su asistente). Lo que manda el dueño del teléfono va en verde a la derecha.
  const sale = (de: EscenaVideo['mensajes'][number]['de']) => (interno ? de === 'persona' : de === 'cliente')
  const previos = historial(guion, i)
  const nuevos = e.mensajes
  const tramo = Math.max(1, dur * 0.82 - 0.5)
  const aparece = nuevos.map((_, k) => 0.5 + (k * tramo) / Math.max(1, nuevos.length))
  const escribiendo = nuevos.some((m, k) => !sale(m.de) && m.de !== 'aviso' && u >= aparece[k] - 0.8 && u < aparece[k])
  const hora = (n: number) => `10:${String(14 + Math.min(45, n)).padStart(2, '0')}`
  const todos = [...previos.map((m) => ({ m, desde: -9 })), ...nuevos.map((m, k) => ({ m, desde: aparece[k] }))]
  const mensajes: MensajeWa[] = todos
    .filter((x) => u >= x.desde)
    .map((x, n) => ({
      texto: x.m.texto,
      sale: sale(x.m.de),
      aviso: x.m.de === 'aviso',
      nombre: !interno && x.m.de === 'persona' ? `Equipo de ${guion.cliente}` : interno && x.m.de === 'cliente' ? contacto : undefined,
      desde: x.desde,
      hora: hora(Math.floor(n / 2)),
    }))

  const aTel = entrada(u, 0, 0.55)
  ctx.save()
  ctx.globalAlpha = aTel
  ctx.translate(0, (1 - aTel) * 40)
  // un halo detrás del celular
  const halo = ctx.createRadialGradient(390, 560, 0, 390, 560, 420)
  halo.addColorStop(0, `${interno ? c.turquesa : c.acento}33`)
  halo.addColorStop(1, `${c.acento}00`)
  ctx.fillStyle = halo
  ctx.fillRect(0, 140, 800, 840)
  celular(ctx, 200, 112, 400, 826, (sx, sy, sw, sh, k) =>
    pantallaChat(ctx, sx, sy, sw, sh, k, {
      nombre: interno ? `Asistente de ${guion.cliente}` : guion.cliente,
      estado: interno ? 'asistente · en línea' : 'cuenta de empresa · en línea',
      color: interno ? c.turquesa : c.acento,
      mensajes,
      escribiendo,
      u,
    }),
  )
  ctx.restore()

  // A la derecha: quién es y lo que hace el sistema mientras tanto, en tarjetas como las notificaciones
  const X = 700
  const W = 1160
  const etiqueta = e.seccion ?? (interno ? `Así lo usa ${contacto}` : `Así lo vive ${contacto}`)
  const a = entrada(u, 0.15, 0.5)
  ctx.save()
  ctx.globalAlpha = a
  etiquetaSeccion(ctx, etiqueta, X, 190)
  let y = 230
  if (e.titulo) {
    ctx.font = fuente(700, 62, TITULOS)
    ctx.fillStyle = c.texto
    const ls = renglones(ctx, e.titulo, W).slice(0, 2)
    ls.forEach((l, k) => ctx.fillText(l, X, 262 + k * 70))
    y = 262 + ls.length * 70 - 10
  }
  ctx.restore()
  const pasos = e.por_dentro.slice(0, 5)
  if (!pasos.length) return
  ctx.save()
  ctx.globalAlpha = entrada(u, 0.3, 0.5)
  ctx.fillStyle = c.tenue
  ctx.font = fuente(700, 22)
  ctx.fillText('MIENTRAS TANTO, POR DENTRO', X, y + 16)
  ctx.restore()
  const alto = Math.min(110, (930 - (y + 44)) / pasos.length - 14)
  const prendido = (k: number) => 0.6 + (k * Math.max(1, dur * 0.8 - 0.6)) / Math.max(1, pasos.length)
  pasos.forEach((p, k) => {
    const on = entrada(u, prendido(k), 0.45)
    if (on <= 0) return
    const ultimo = k === pasos.length - 1 || u < prendido(k + 1)
    const py = y + 44 + k * (alto + 14) + (1 - on) * 26
    ctx.save()
    ctx.globalAlpha = on
    caja(ctx, X, py, W, alto, 22, ultimo ? `${c.acento}26` : '#ffffff12', ultimo ? `${c.acento}cc` : '#ffffff2e', ultimo ? 2.5 : 1.5)
    ctx.fillStyle = ultimo ? c.acento : c.okTenue
    ctx.beginPath()
    ctx.arc(X + 50, py + alto / 2, 24, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = ultimo ? '#fff' : c.ok
    ctx.lineWidth = 4
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()
    ctx.moveTo(X + 39, py + alto / 2)
    ctx.lineTo(X + 47, py + alto / 2 + 8)
    ctx.lineTo(X + 62, py + alto / 2 - 8)
    ctx.stroke()
    ctx.fillStyle = c.texto
    ctx.font = fuente(700, 28)
    ctx.fillText(p.titulo, X + 96, py + alto / 2 - 6, W - 130)
    ctx.fillStyle = c.suave
    ctx.font = fuente(400, 22)
    ctx.fillText(p.detalle, X + 96, py + alto / 2 + 26, W - 130)
    ctx.restore()
  })
}

// Agenda del dueño o de cada profesional: los turnos cambian de estado y le llega un aviso por cada cambio
const ESTADO_TURNO = {
  confirmado: { etiqueta: 'Confirmado' },
  pendiente: { etiqueta: 'Sin confirmar' },
  libre: { etiqueta: 'Libre' },
  reprogramado: { etiqueta: 'Reprogramado' },
  bloqueado: { etiqueta: 'Bloqueado' },
} as const
type EstadoTurno = keyof typeof ESTADO_TURNO

function coloresTurno(estado: EstadoTurno) {
  const c = colores()
  if (estado === 'confirmado') return { fondo: c.okTenue, texto: c.ok, borde: `${c.ok}66` }
  if (estado === 'pendiente') return { fondo: c.avisoTenue, texto: c.aviso, borde: `${c.aviso}66` }
  if (estado === 'reprogramado') return { fondo: c.violetaTenue, texto: c.violeta, borde: `${c.violeta}66` }
  if (estado === 'bloqueado') return { fondo: c.elevada, texto: c.tenue, borde: c.borde }
  return { fondo: 'transparent', texto: c.tenue, borde: c.borde }
}

const horaComparable = (h: string) => {
  const m = /(\d{1,2})[:.h]?(\d{2})?/.exec(h)
  return m ? Number(m[1]) * 60 + Number(m[2] ?? 0) : 9999
}

function agenda(ctx: CanvasRenderingContext2D, e: EscenaVideo, guion: GuionVideo, u: number, dur: number) {
  const c = colores()
  encabezado(ctx, e.seccion ?? `Del lado de ${guion.cliente}`, e.titulo, u)
  const columnas = (e.columnas ?? []).slice(0, 3)
  if (!columnas.length) return
  const cambios = (e.cambios ?? []).slice(0, 5)
  const pasa = (k: number) => 1.2 + (k * Math.max(1, dur * 0.8 - 1.2)) / Math.max(1, cambios.length)
  // Estado de cada turno ahora: el original + los cambios que ya pasaron
  type Celda = { paciente: string | null; estado: EstadoTurno; cambio: number | null }
  const celdas = new Map<string, Celda>()
  const clave = (col: string, hora: string) => `${col.toLowerCase()}|${horaComparable(hora)}`
  const horas = new Set<number>()
  const textoHora = new Map<number, string>()
  for (const col of columnas)
    for (const t of col.turnos.slice(0, 7)) {
      const h = horaComparable(t.hora)
      horas.add(h)
      textoHora.set(h, t.hora)
      celdas.set(clave(col.nombre, t.hora), { paciente: t.paciente, estado: (t.estado as EstadoTurno) in ESTADO_TURNO ? (t.estado as EstadoTurno) : 'pendiente', cambio: null })
    }
  cambios.forEach((ch, k) => {
    const h = horaComparable(ch.hora)
    if (!horas.has(h) && horas.size < 8) {
      horas.add(h)
      textoHora.set(h, ch.hora)
    }
    if (u >= pasa(k)) {
      const est = (ch.estado as EstadoTurno) in ESTADO_TURNO ? (ch.estado as EstadoTurno) : 'confirmado'
      celdas.set(clave(ch.columna, ch.hora), { paciente: ch.paciente, estado: est, cambio: k })
    }
  })
  const filas = [...horas].sort((a, b) => a - b).slice(0, 8)

  const X = 60
  const Y = 310
  const W = 1220
  const H = 600
  const a = entrada(u, 0.2, 0.5)
  ctx.save()
  ctx.globalAlpha = a
  caja(ctx, X, Y, W, H, 24, c.superficie, c.borde)
  const colHora = 130
  const anchoCol = (W - colHora - 30) / columnas.length
  const altoFila = Math.min(78, (H - 100) / Math.max(1, filas.length))
  // Encabezado de columnas
  columnas.forEach((col, k) => {
    const cx = X + colHora + k * anchoCol
    ctx.fillStyle = [c.acento, c.turquesa, c.violeta][k % 3]
    ctx.beginPath()
    ctx.arc(cx + 22, Y + 46, 17, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = c.fondo
    ctx.font = fuente(700, 18)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(col.nombre.replace(/^(dra?\.?|lic\.?)\s*/i, '').charAt(0).toUpperCase(), cx + 22, Y + 47)
    ctx.textAlign = 'left'
    ctx.fillStyle = c.texto
    ctx.font = fuente(700, 26)
    ctx.fillText(col.nombre, cx + 50, Y + 47, anchoCol - 70)
    ctx.textBaseline = 'alphabetic'
  })
  ctx.fillStyle = c.borde
  ctx.fillRect(X + 20, Y + 84, W - 40, 1.5)
  // Turnos
  filas.forEach((h, f) => {
    const fy = Y + 100 + f * altoFila
    ctx.fillStyle = c.tenue
    ctx.font = fuente(600, 22)
    ctx.textBaseline = 'middle'
    ctx.fillText(textoHora.get(h) ?? '', X + 34, fy + altoFila / 2 - 4)
    columnas.forEach((col, k) => {
      const cel = celdas.get(clave(col.nombre, textoHora.get(h) ?? ''))
      const cx = X + colHora + k * anchoCol
      const w = anchoCol - 16
      const hh = altoFila - 12
      if (!cel) return
      const col2 = coloresTurno(cel.estado)
      const recien = cel.cambio != null ? entrada(u, pasa(cel.cambio), 0.5) : 1
      ctx.save()
      if (cel.estado === 'libre') ctx.setLineDash([8, 6])
      caja(ctx, cx, fy - 2, w, hh, 12, col2.fondo, col2.borde, 2)
      ctx.setLineDash([])
      if (cel.cambio != null && recien < 1) {
        // Destello del turno que recién cambió
        ctx.globalAlpha = a * (1 - recien)
        caja(ctx, cx - 6, fy - 8, w + 12, hh + 12, 16, undefined, c.acentoClaro, 4)
        ctx.globalAlpha = a
      }
      ctx.fillStyle = cel.paciente ? c.texto : c.tenue
      ctx.font = fuente(cel.paciente ? 600 : 500, 22)
      ctx.fillText(cel.paciente ?? '—', cx + 16, fy + hh / 2 - 12, w - 32)
      ctx.fillStyle = col2.texto
      ctx.font = fuente(600, 17)
      ctx.fillText(ESTADO_TURNO[cel.estado].etiqueta, cx + 16, fy + hh / 2 + 13, w - 32)
      ctx.restore()
    })
    ctx.textBaseline = 'alphabetic'
  })
  ctx.restore()

  // Avisos que le llegan al dueño
  const PX = 1310
  const PW = 550
  ctx.save()
  ctx.globalAlpha = entrada(u, 0.3, 0.5)
  caja(ctx, PX, Y, PW, H, 24, c.superficie, c.borde)
  etiquetaSeccion(ctx, 'Avisos', PX + 32, Y + 54)
  ctx.font = fuente(700, 30, TITULOS)
  ctx.fillStyle = c.texto
  ctx.fillText('Lo que te llega', PX + 32, Y + 102)
  cambios.forEach((ch, k) => {
    const on = entrada(u, pasa(k), 0.4)
    if (on <= 0) return
    ctx.save()
    ctx.globalAlpha = on
    const py = Y + 136 + k * 90 + (1 - on) * 16
    const ultimo = k === cambios.length - 1 || u < pasa(k + 1)
    caja(ctx, PX + 22, py, PW - 44, 78, 14, ultimo ? c.acentoTenue : c.elevada, ultimo ? `${c.acento}99` : undefined)
    const est = (ch.estado as EstadoTurno) in ESTADO_TURNO ? (ch.estado as EstadoTurno) : 'confirmado'
    ctx.fillStyle = coloresTurno(est).texto
    ctx.beginPath()
    ctx.arc(PX + 50, py + 39, 8, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = c.texto
    ctx.font = fuente(600, 21)
    textoEn(ctx, ch.nota, PX + 72, py + 33, PW - 120, 26, 2)
    ctx.restore()
  })
  ctx.restore()
}

// Paso a paso (video interno): una línea de tiempo con los pasos numerados, que aparecen de a uno
function pasos(ctx: CanvasRenderingContext2D, e: EscenaVideo, u: number, dur: number) {
  const c = colores()
  encabezado(ctx, e.seccion ?? 'Paso a paso', e.titulo, u)
  const items = e.items.slice(0, 8)
  const dosColumnas = items.length > 4
  const porColumna = dosColumnas ? Math.ceil(items.length / 2) : items.length
  const ancho = dosColumnas ? (ANCHO - 120 - 40) / 2 : ANCHO - 120
  const paso = Math.min(140, (900 - 320) / Math.max(1, porColumna))
  items.forEach((it, k) => {
    const on = entrada(u, 0.6 + (k * Math.max(1, dur * 0.8 - 0.6)) / Math.max(1, items.length), 0.45)
    const col = dosColumnas && k >= porColumna ? 1 : 0
    const fila = col ? k - porColumna : k
    const x = 60 + col * (ancho + 40)
    const y = 330 + fila * paso
    // Línea que une los pasos de la columna
    if (fila < porColumna - 1 && k < items.length - 1) {
      ctx.save()
      ctx.globalAlpha = 0.25 + 0.75 * entrada(u, 0.6 + ((k + 1) * Math.max(1, dur * 0.8 - 0.6)) / Math.max(1, items.length), 0.45)
      ctx.fillStyle = c.borde
      ctx.fillRect(x + 35, y + 64, 3, paso - 64)
      ctx.restore()
    }
    ctx.save()
    ctx.globalAlpha = 0.25 + 0.75 * on
    const actual = on > 0 && (k === items.length - 1 || u < 0.6 + ((k + 1) * Math.max(1, dur * 0.8 - 0.6)) / Math.max(1, items.length))
    caja(ctx, x + 6, y, 62, 62, 31, on > 0 ? c.acento : c.elevada, actual ? c.acentoClaro : undefined, 3)
    ctx.fillStyle = '#fff'
    ctx.font = fuente(700, 28)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(String(k + 1), x + 37, y + 32)
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    ctx.translate((1 - on) * 20, 0)
    ctx.fillStyle = c.texto
    ctx.font = fuente(700, 32)
    ctx.fillText(it.titulo, x + 96, y + 30, ancho - 110)
    ctx.fillStyle = c.suave
    ctx.font = fuente(400, 24)
    textoEn(ctx, it.detalle, x + 96, y + 64, ancho - 110, 30, paso > 120 ? 2 : 1)
    ctx.restore()
  })
}

function encabezado(ctx: CanvasRenderingContext2D, etiqueta: string, titulo: string | null, u: number) {
  const c = colores()
  const a = entrada(u, 0, 0.5)
  ctx.save()
  ctx.globalAlpha = a
  etiquetaSeccion(ctx, etiqueta, 60, 180)
  if (titulo) {
    ctx.font = fuente(700, 72, TITULOS)
    ctx.fillStyle = c.texto
    ctx.fillText(titulo, 60, 268, ANCHO - 120)
  }
  ctx.restore()
}

function flujo(ctx: CanvasRenderingContext2D, e: EscenaVideo, u: number, dur: number) {
  const c = colores()
  encabezado(ctx, e.seccion ?? 'Cómo funciona', e.titulo, u)
  const cx = ANCHO / 2
  const cy = 600
  const items = e.items.slice(0, 6)
  const n = items.length
  // Tarjetas alrededor del centro: mitad a la izquierda, mitad a la derecha
  const izq = Math.ceil(n / 2)
  const pos = items.map((_, k) => {
    const lado = k < izq ? -1 : 1
    const j = k < izq ? k : k - izq
    const cuantos = k < izq ? izq : n - izq
    const yy = cy + (j - (cuantos - 1) / 2) * 190
    return { x: cx + lado * 560, y: yy }
  })
  const aparece = (k: number) => 0.6 + (k * Math.max(1, dur * 0.75 - 0.6)) / Math.max(1, n)
  // Líneas
  items.forEach((_, k) => {
    const p = pos[k]
    const on = entrada(u, aparece(k), 0.6)
    if (on <= 0) return
    ctx.save()
    ctx.globalAlpha = on
    ctx.strokeStyle = `${c.acento}aa`
    ctx.lineWidth = 3
    const ex = p.x + (p.x < cx ? 180 : -180)
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.quadraticCurveTo((cx + ex) / 2, p.y, ex, p.y)
    ctx.stroke()
    // Un pulso que viaja por la línea
    const f = ((u - aparece(k)) * 0.5) % 1
    const qx = (1 - f) * (1 - f) * cx + 2 * (1 - f) * f * ((cx + ex) / 2) + f * f * ex
    const qy = (1 - f) * (1 - f) * cy + 2 * (1 - f) * f * p.y + f * f * p.y
    ctx.fillStyle = c.acentoClaro
    ctx.beginPath()
    ctx.arc(qx, qy, 7, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  })
  // Centro
  const ac = entrada(u, 0.2, 0.6)
  ctx.save()
  ctx.globalAlpha = ac
  const brillo = ctx.createRadialGradient(cx, cy, 60, cx, cy, 230)
  brillo.addColorStop(0, `${c.acento}66`)
  brillo.addColorStop(1, `${c.acento}00`)
  ctx.fillStyle = brillo
  ctx.fillRect(cx - 240, cy - 240, 480, 480)
  ctx.fillStyle = c.acento
  ctx.beginPath()
  ctx.arc(cx, cy, 118, 0, Math.PI * 2)
  ctx.fill()
  logo(ctx, cx - 46, cy - 46, 92)
  ctx.restore()
  // Tarjetas
  items.forEach((it, k) => {
    const p = pos[k]
    const on = entrada(u, aparece(k), 0.45)
    if (on <= 0) return
    ctx.save()
    ctx.globalAlpha = on
    const w = 360
    const h = 140
    const x = p.x - w / 2
    const y = p.y - h / 2 + (1 - on) * 20
    caja(ctx, x, y, w, h, 20, c.superficie, c.borde)
    caja(ctx, x + 24, y + 24, 44, 44, 12, c.acentoTenue)
    ctx.fillStyle = c.acentoClaro
    ctx.font = fuente(700, 22)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(String(k + 1), x + 46, y + 47)
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    ctx.fillStyle = c.texto
    ctx.font = fuente(700, 30)
    ctx.fillText(it.titulo, x + 84, y + 56, w - 104)
    ctx.fillStyle = c.tenue
    ctx.font = fuente(400, 22)
    textoEn(ctx, it.detalle, x + 24, y + 104, w - 48, 28, 2)
    ctx.restore()
  })
}

function panel(ctx: CanvasRenderingContext2D, e: EscenaVideo, guion: GuionVideo, u: number, dur: number) {
  const c = colores()
  encabezado(ctx, e.seccion ?? `Lo que ve ${guion.cliente}`, e.titulo, u)
  const X = 160
  const Y = 330
  const W = ANCHO - 320
  const items = e.items.slice(0, 5)
  // Filas que entran entre el título y los subtítulos (el panel termina antes de y = 915)
  const paso = Math.min(104, (915 - Y - 110) / Math.max(1, items.length))
  const alto = paso - 16
  const H = 110 + items.length * paso
  const a = entrada(u, 0.3, 0.5)
  ctx.save()
  ctx.globalAlpha = a
  caja(ctx, X, Y, W, H, 24, c.superficie, c.borde)
  ;[c.naranja, c.turquesa, c.ok].forEach((col, k) => {
    ctx.fillStyle = col
    ctx.beginPath()
    ctx.arc(X + 40 + k * 28, Y + 44, 9, 0, Math.PI * 2)
    ctx.fill()
  })
  ctx.fillStyle = c.tenue
  ctx.font = fuente(600, 22)
  ctx.fillText(guion.etiqueta === 'Plan de implementación' ? `Plan de brixx para ${guion.cliente}` : `Panel de ${guion.cliente}`, X + 140, Y + 52)
  const colorFila = [c.acento, c.turquesa, c.violeta, c.naranja, c.ok]
  items.forEach((it, k) => {
    const on = entrada(u, 0.7 + (k * Math.max(1, dur * 0.7 - 0.7)) / Math.max(1, items.length), 0.4)
    if (on <= 0) return
    ctx.save()
    ctx.globalAlpha = a * on
    const fy = Y + 96 + k * paso + (1 - on) * 16
    caja(ctx, X + 30, fy, W - 60, alto, 16, c.elevada)
    caja(ctx, X + 30, fy, 8, alto, 4, colorFila[k % colorFila.length])
    ctx.fillStyle = c.texto
    ctx.font = fuente(700, 30)
    ctx.fillText(it.titulo, X + 64, fy + alto / 2 - 4, 640)
    ctx.fillStyle = c.tenue
    ctx.font = fuente(400, 24)
    ctx.fillText(it.detalle, X + 64, fy + alto / 2 + 28, W - 200)
    ctx.restore()
  })
  ctx.restore()
}

function beneficios(ctx: CanvasRenderingContext2D, e: EscenaVideo, u: number, dur: number) {
  const c = colores()
  encabezado(ctx, e.seccion ?? 'Beneficios', e.titulo, u)
  const items = e.items.slice(0, 6)
  const cols = items.length <= 4 ? 2 : 3
  const gap = 30
  const W = (ANCHO - 120 - gap * (cols - 1)) / cols
  const H = items.length <= 4 ? 230 : 210
  const iconos = [c.acento, c.turquesa, c.violeta, c.naranja, c.ok, c.acentoClaro]
  items.forEach((it, k) => {
    const on = entrada(u, 0.6 + (k * Math.max(1, dur * 0.75 - 0.6)) / Math.max(1, items.length), 0.45)
    if (on <= 0) return
    const x = 60 + (k % cols) * (W + gap)
    const y = 330 + Math.floor(k / cols) * (H + gap) + (1 - on) * 24
    ctx.save()
    ctx.globalAlpha = on
    caja(ctx, x, y, W, H, 22, c.superficie, c.borde)
    caja(ctx, x + 30, y + 30, 56, 56, 16, `${iconos[k % iconos.length]}33`)
    ctx.fillStyle = iconos[k % iconos.length]
    ctx.font = fuente(700, 28)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('✓', x + 58, y + 59)
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    ctx.fillStyle = c.texto
    ctx.font = fuente(700, 34)
    ctx.fillText(it.titulo, x + 30, y + 132, W - 60)
    ctx.fillStyle = c.tenue
    ctx.font = fuente(400, 25)
    textoEn(ctx, it.detalle, x + 30, y + 174, W - 60, 32, 2)
    ctx.restore()
  })
}

function cierre(ctx: CanvasRenderingContext2D, e: EscenaVideo, guion: GuionVideo, u: number) {
  const c = colores()
  const a = entrada(u, 0.1, 0.7)
  ctx.save()
  ctx.globalAlpha = a
  ctx.translate(0, (1 - a) * 30)
  logo(ctx, ANCHO / 2 - 60, 250, 120)
  ctx.textAlign = 'center'
  ctx.font = fuente(700, 80, TITULOS)
  ctx.fillStyle = c.texto
  const alto = textoEn(ctx, e.titulo ?? `Así podría funcionar ${guion.cliente}`, ANCHO / 2, 520, 1500, 92, 2)
  ctx.font = fuente(600, 40)
  ctx.fillStyle = c.acentoTexto
  ctx.fillText(e.subtitulo ?? 'Lo armamos en brixx.', ANCHO / 2, 520 + alto + 40)
  ctx.restore()
}

// ---------------------------------------------------------------------------
// Escenas "migracion" y "dashboard": el paso de WhatsApp a un panel real, con movimiento continuo
// (inspirado en los videos de referencia: notificaciones que salen del celular, líneas que las llevan
// a un tablero inclinado que se va llenando, y un sistema de verdad con indicadores, gráfico y lista).
// ---------------------------------------------------------------------------

/** "42", "12 min", "98%", "USD 1.200" → anima el primer número de 0 a su valor (el resto del texto queda igual) */
function contar(valor: string, f: number): string {
  const m = /(\d{1,3}(?:\.\d{3})+|\d+)(,\d+)?/.exec(valor)
  if (!m || m[2]) return valor
  const n = Number(m[1].replace(/\./g, ''))
  const actual = Math.round(n * suave(f))
  return valor.replace(m[0], actual.toLocaleString('es-AR'))
}

function avatar(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, nombre: string, color: string) {
  const c = colores()
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = c.fondo
  ctx.font = fuente(700, r)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText((nombre.trim()[0] ?? '·').toUpperCase(), x, y + 1)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
}

/** Punto sobre una curva de Bézier cúbica */
function bezier(p0: number[], p1: number[], p2: number[], p3: number[], f: number): [number, number] {
  const m = 1 - f
  return [
    m * m * m * p0[0] + 3 * m * m * f * p1[0] + 3 * m * f * f * p2[0] + f * f * f * p3[0],
    m * m * m * p0[1] + 3 * m * m * f * p1[1] + 3 * m * f * f * p2[1] + f * f * f * p3[1],
  ]
}

// El tablero de la escena migracion: inclinado hacia la izquierda (como en una perspectiva)
const TAB = { x: 860, y: 360, w: 960, h: 540, b: -0.07 }
/** De coordenadas del tablero a la pantalla (misma transformación que se usa para dibujarlo) */
const enPantalla = (x: number, y: number): [number, number] => [TAB.x + x * 0.97, TAB.y + TAB.b * x + y]

function migracion(ctx: CanvasRenderingContext2D, e: EscenaVideo, guion: GuionVideo, u: number, dur: number) {
  const c = colores()
  encabezado(ctx, e.seccion ?? 'De WhatsApp a tu panel', e.titulo, u)
  const notis = (e.notificaciones ?? []).slice(0, 6)
  const columnas = (e.tablero?.columnas?.length ? e.tablero.columnas : [...new Set(notis.map((n) => n.columna))]).slice(0, 4)
  const colDe = (n: { columna: string }) => Math.max(0, columnas.findIndex((x) => x.toLowerCase() === n.columna.toLowerCase()))
  const kpis = (e.tablero?.kpis ?? []).slice(0, 3)
  const colores4 = [c.acento, c.turquesa, c.violeta, c.naranja]
  const n = Math.max(1, notis.length)
  // Se apilan 2 o 3 sobre el celular antes de salir volando (cada una espera ~2,4 turnos en la pila)
  const gap = Math.max(0.9, (dur * 0.85 - 1.8) / (n + 1.4))
  const aparece = (k: number) => 0.8 + k * gap
  const sale = (k: number) => aparece(k) + Math.min(3.4, gap * 2.4)
  const llega = (k: number) => sale(k) + 0.95
  const flota = Math.sin(u * 1.6) * 6

  // --- El celular, de frente, con la lista de chats de WhatsApp: cada mensaje entra arriba y sale como notificación ---
  const PX = 80
  const PY = 318
  const PW = 300
  const PH = 616
  const aTel = entrada(u, 0.1, 0.6)
  ctx.save()
  ctx.globalAlpha = aTel
  ctx.translate(0, (1 - aTel) * 40)
  ctx.save()
  ctx.globalAlpha = aTel * (0.4 + 0.15 * Math.sin(u * 3))
  const halo = ctx.createRadialGradient(PX + PW / 2, PY + 220, 0, PX + PW / 2, PY + 220, 320)
  halo.addColorStop(0, `${c.turquesa}55`)
  halo.addColorStop(1, `${c.turquesa}00`)
  ctx.fillStyle = halo
  ctx.fillRect(PX - 200, PY - 120, PW + 400, 640)
  ctx.restore()
  celular(
    ctx,
    PX,
    PY,
    PW,
    PH,
    (sx, sy, sw, sh, k) =>
      pantallaChats(ctx, sx, sy, sw, sh, k, notis.map((nn, j) => ({ de: nn.de, texto: nn.texto, desde: aparece(j), color: colores4[colDe(nn) % 4] })), u),
    '#ffffff',
    '#ffffff',
  )
  ctx.restore()

  // --- El tablero (dibujado con la misma inclinación que enPantalla) ---
  const aTab = entrada(u, 0.35, 0.7)
  ctx.save()
  ctx.globalAlpha = aTab
  ctx.translate(0, (1 - aTab) * 30)
  ctx.save()
  ctx.transform(0.97, TAB.b, 0, 1, TAB.x, TAB.y)
  ctx.shadowColor = '#000000aa'
  ctx.shadowBlur = 60
  ctx.shadowOffsetY = 30
  caja(ctx, 0, 0, TAB.w, TAB.h, 26, c.superficie)
  ctx.shadowColor = 'transparent'
  caja(ctx, 0, 0, TAB.w, TAB.h, 26, undefined, c.borde)
  // barra superior
  ;[c.naranja, c.aviso, c.ok].forEach((col, k) => {
    ctx.fillStyle = col
    ctx.beginPath()
    ctx.arc(30 + k * 24, 32, 7, 0, Math.PI * 2)
    ctx.fill()
  })
  ctx.fillStyle = c.suave
  ctx.font = fuente(700, 24)
  ctx.fillText(e.tablero?.nombre || `Panel de ${guion.cliente}`, 120, 40)
  // indicadores
  const kw = (TAB.w - 40 - (Math.max(1, kpis.length) - 1) * 16) / Math.max(1, kpis.length)
  const avanceKpi = lim((u - 0.8) / Math.max(1, llega(notis.length - 1) - 0.8))
  kpis.forEach((k, j) => {
    const x = 20 + j * (kw + 16)
    caja(ctx, x, 66, kw, 92, 16, c.elevada)
    ctx.fillStyle = c.tenue
    ctx.font = fuente(600, 19)
    ctx.fillText(k.label, x + 18, 98, kw - 36)
    ctx.fillStyle = c.texto
    ctx.font = fuente(700, 36, TITULOS)
    ctx.fillText(contar(k.valor, avanceKpi), x + 18, 142, kw - 36)
  })
  // columnas
  const cy0 = kpis.length ? 176 : 80
  const cg = 14
  const cw = (TAB.w - 40 - (columnas.length - 1) * cg) / Math.max(1, columnas.length)
  columnas.forEach((nom, j) => {
    const x = 20 + j * (cw + cg)
    caja(ctx, x, cy0, cw, TAB.h - cy0 - 20, 16, c.fondo)
    caja(ctx, x, cy0, cw, 6, 3, colores4[j % 4])
    ctx.fillStyle = c.texto
    ctx.font = fuente(700, 21)
    ctx.fillText(nom, x + 16, cy0 + 38, cw - 70)
    const cuantas = notis.filter((nn, k) => colDe(nn) === j && u >= llega(k)).length
    caja(ctx, x + cw - 50, cy0 + 18, 36, 28, 14, `${colores4[j % 4]}33`)
    ctx.fillStyle = colores4[j % 4]
    ctx.font = fuente(700, 18)
    ctx.textAlign = 'center'
    ctx.fillText(String(cuantas), x + cw - 32, cy0 + 38)
    ctx.textAlign = 'left'
  })
  // tarjetas que ya llegaron
  const enCol: number[] = columnas.map(() => 0)
  notis.forEach((nn, k) => {
    if (u < llega(k)) return
    const j = colDe(nn)
    const slot = enCol[j]++
    const x = 20 + j * (cw + cg) + 10
    const y = cy0 + 58 + slot * 84
    if (y + 74 > TAB.h - 24) return
    const on = entrada(u, llega(k), 0.35)
    ctx.save()
    ctx.globalAlpha = on
    caja(ctx, x, y, cw - 20, 74, 12, c.elevada, u - llega(k) < 1.2 ? colores4[j % 4] : c.borde, 2)
    avatar(ctx, x + 26, y + 37, 15, nn.de, colores4[j % 4])
    ctx.fillStyle = c.texto
    ctx.font = fuente(700, 18)
    ctx.fillText(nn.de, x + 50, y + 30, cw - 90)
    ctx.fillStyle = c.tenue
    ctx.font = fuente(400, 16)
    ctx.fillText(nn.texto, x + 50, y + 54, cw - 90)
    ctx.restore()
  })
  ctx.restore()
  ctx.restore()

  // --- Notificaciones: salen del celular, se apilan y viajan al tablero ---
  const NX = 420
  const NW = 410
  const NH = 92
  const BASE = 760
  const enPila = notis.map((_, k) => k).filter((k) => u >= aparece(k) && u < sale(k))
  enPila.forEach((k, pos) => {
    const nn = notis[k]
    const desde = enPila.length - 1 - pos // la más nueva abajo, las anteriores suben
    const on = entrada(u, aparece(k), 0.7)
    // sale del celular (desde la fila de arriba de la lista) y se acomoda en la pila
    const y = (BASE - desde * (NH + 14) + flota * (desde % 2 ? -1 : 1) * 0.5) * on + (PY + 150) * (1 - on)
    const x = NX * on + (PX + 10) * (1 - on)
    ctx.save()
    ctx.globalAlpha = Math.min(1, on * 1.6) * (desde > 3 ? 0.4 : 1)
    ctx.translate(x - NX, 0)
    caja(ctx, NX, y, NW, NH, 22, '#25292fee', '#ffffff2e', 1.5)
    avatar(ctx, NX + 46, y + NH / 2, 24, nn.de, '#25d366')
    ctx.fillStyle = c.texto
    ctx.font = fuente(700, 22)
    ctx.fillText(nn.de, NX + 84, y + 38, NW - 170)
    ctx.fillStyle = c.suave
    ctx.font = fuente(400, 20)
    ctx.fillText(nn.texto, NX + 84, y + 68, NW - 110)
    ctx.fillStyle = c.tenue
    ctx.font = fuente(600, 16)
    ctx.textAlign = 'right'
    ctx.fillText('ahora', NX + NW - 18, y + 36)
    ctx.textAlign = 'left'
    ctx.restore()
  })
  // en vuelo: una línea que brilla y la tarjeta que se achica camino al tablero
  notis.forEach((nn, k) => {
    if (u < sale(k) || u > llega(k) + 0.6) return
    const f = lim((u - sale(k)) / (llega(k) - sale(k)))
    const j = colDe(nn)
    const cw = (TAB.w - 40 - (columnas.length - 1) * 14) / Math.max(1, columnas.length)
    const slot = notis.slice(0, k).filter((x) => colDe(x) === j).length
    const cy0 = kpis.length ? 176 : 80
    const fin = enPantalla(20 + j * (cw + 14) + cw / 2, cy0 + 58 + slot * 84 + 37)
    // sale desde donde estaba en la pila (era la más vieja: la de más arriba)
    const altura = notis.filter((_, j) => j >= k && aparece(j) <= sale(k)).length - 1
    const ini: [number, number] = [NX + NW, BASE - altura * (NH + 14) + NH / 2]
    const p1 = [ini[0] + 180, ini[1] - 40]
    const p2 = [fin[0] - 220, fin[1] + 160]
    const col = colores4[j % 4]
    // la estela
    ctx.save()
    ctx.globalAlpha = f < 1 ? 0.9 : 1 - lim((u - llega(k)) / 0.6)
    ctx.strokeStyle = `${col}99`
    ctx.lineWidth = 4
    ctx.shadowColor = col
    ctx.shadowBlur = 18
    ctx.beginPath()
    const pasos = 40
    for (let s = 0; s <= pasos * Math.min(1, f + 0.02); s++) {
      const [x, y] = bezier(ini, p1, p2, fin, s / pasos)
      if (s === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.stroke()
    ctx.restore()
    if (f < 1) {
      const [x, y] = bezier(ini, p1, p2, fin, suave(f))
      const esc = 1 - 0.55 * suave(f)
      ctx.save()
      ctx.globalAlpha = 1
      ctx.translate(x, y)
      ctx.scale(esc, esc)
      caja(ctx, -170, -36, 340, 72, 18, c.elevada, col, 2)
      avatar(ctx, -130, 0, 20, nn.de, '#25d366')
      ctx.fillStyle = c.texto
      ctx.font = fuente(700, 20)
      ctx.fillText(nn.de, -100, -4, 250)
      ctx.fillStyle = c.tenue
      ctx.font = fuente(400, 17)
      ctx.fillText(nn.texto, -100, 20, 250)
      ctx.restore()
      // la chispa que guía
      ctx.save()
      ctx.fillStyle = col
      ctx.shadowColor = col
      ctx.shadowBlur = 24
      const [sx, sy] = bezier(ini, p1, p2, fin, Math.min(1, suave(f) + 0.06))
      ctx.beginPath()
      ctx.arc(sx, sy, 8, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
  })
}

function dashboard(ctx: CanvasRenderingContext2D, e: EscenaVideo, guion: GuionVideo, u: number, dur: number) {
  const c = colores()
  encabezado(ctx, e.seccion ?? `Lo que ve ${guion.cliente}`, e.titulo, u)
  const kpis = (e.tablero?.kpis ?? []).slice(0, e.equipo?.length ? 3 : 4)
  const serie = (e.serie ?? []).slice(0, 8)
  const filas = e.items.slice(0, 5)
  const nav = ['Inicio', ...(e.tablero?.columnas ?? []).slice(0, 3), ...(e.equipo?.length ? [] : ['Reportes'])]
  const colores4 = [c.acento, c.turquesa, c.violeta, c.naranja]
  // la ventana entra con un leve zoom y queda respirando
  const a = entrada(u, 0.25, 0.7)
  const X = 130
  const Y = 312
  const W = ANCHO - 260
  const H = 600
  ctx.save()
  ctx.globalAlpha = a
  const z = 0.94 + 0.06 * a + 0.004 * Math.sin(u * 0.8)
  ctx.translate(ANCHO / 2, Y + H / 2)
  ctx.scale(z, z)
  ctx.translate(-ANCHO / 2, -(Y + H / 2))
  ctx.shadowColor = '#000000aa'
  ctx.shadowBlur = 70
  ctx.shadowOffsetY = 30
  caja(ctx, X, Y, W, H, 26, c.superficie)
  ctx.shadowColor = 'transparent'
  caja(ctx, X, Y, W, H, 26, undefined, c.borde)
  // menú lateral
  const SW = 250
  caja(ctx, X, Y, SW, H, 26, c.fondo)
  logo(ctx, X + 28, Y + 30, 40)
  ctx.fillStyle = c.texto
  ctx.font = fuente(700, 22)
  ctx.fillText(e.tablero?.nombre || guion.cliente, X + 82, Y + 58, SW - 100)
  nav.forEach((it, k) => {
    const y = Y + 120 + k * 62
    if (k === 0) caja(ctx, X + 16, y - 30, SW - 32, 50, 12, c.acentoTenue)
    ctx.fillStyle = k === 0 ? c.acentoClaro : c.tenue
    ctx.font = fuente(k === 0 ? 700 : 600, 21)
    ctx.fillText(it, X + 40, y + 2, SW - 70)
  })
  const MX = X + SW + 28
  const MW = W - SW - 56
  // indicadores
  const kw = (MW - (Math.max(1, kpis.length) - 1) * 18) / Math.max(1, kpis.length)
  kpis.forEach((k, j) => {
    const on = entrada(u, 0.6 + j * 0.25, 0.4)
    const x = MX + j * (kw + 18)
    const y = Y + 28 + (1 - on) * 14
    ctx.save()
    ctx.globalAlpha = a * on
    caja(ctx, x, y, kw, 128, 18, c.elevada)
    caja(ctx, x, y + 20, 6, 40, 3, colores4[j % 4])
    ctx.fillStyle = c.tenue
    ctx.font = fuente(600, 20)
    ctx.fillText(k.label, x + 24, y + 46, kw - 40)
    ctx.fillStyle = c.texto
    ctx.font = fuente(700, 44, TITULOS)
    ctx.fillText(contar(k.valor, lim((u - 0.6 - j * 0.25) / 1.6)), x + 24, y + 104, kw - 40)
    ctx.restore()
  })
  const equipo = (e.equipo ?? []).slice(0, 3)
  let alerta: [number, number] | null = null
  if (equipo.length) {
    // Las personas del negocio y sus pacientes o clientes de hoy: lo que le importa al dueño, sin gráficos
    const GY = Y + 186
    const GH = H - 214
    const pw = (MW - (equipo.length - 1) * 18) / equipo.length
    const total = equipo.reduce((n, p) => n + Math.min(4, p.casos.length), 0)
    const tPaso = Math.max(0.3, (dur * 0.5 - 1.3) / Math.max(1, total))
    const ESTADO = {
      listo: { txt: 'Listo', fg: c.ok, bg: c.okTenue },
      pendiente: { txt: 'En curso', fg: c.aviso, bg: c.avisoTenue },
      urgente: { txt: 'Te necesita', fg: c.naranja, bg: `${c.naranja}2e` },
    }
    let idx = 0
    equipo.forEach((p, j) => {
      const x = MX + j * (pw + 18)
      const onP = entrada(u, 0.9 + j * 0.2, 0.45)
      ctx.save()
      ctx.globalAlpha = a * onP
      const gy = GY + (1 - onP) * 14
      caja(ctx, x, gy, pw, GH, 18, c.elevada)
      avatar(ctx, x + 50, gy + 52, 30, p.nombre.replace(/^(dra?|lic|sr|sra)\.?\s+/i, ''), colores4[j % 4])
      ctx.fillStyle = c.texto
      ctx.font = fuente(700, 25)
      ctx.fillText(p.nombre, x + 94, gy + 46, pw - 112)
      ctx.fillStyle = c.tenue
      ctx.font = fuente(500, 18)
      ctx.fillText([p.rol, p.resumen].filter(Boolean).join(' · '), x + 94, gy + 74, pw - 112)
      ctx.fillStyle = c.borde
      ctx.fillRect(x + 18, gy + 100, pw - 36, 1)
      p.casos.slice(0, 4).forEach((cs, k) => {
        const on = entrada(u, 1.3 + idx++ * tPaso, 0.35)
        if (on <= 0) return
        const ry = gy + 114 + k * 66 + (1 - on) * 10
        const est = ESTADO[cs.estado] ?? ESTADO.pendiente
        const urg = cs.estado === 'urgente'
        ctx.save()
        ctx.globalAlpha = a * onP * on
        caja(ctx, x + 14, ry, pw - 28, 58, 12, urg ? `${c.naranja}1c` : c.superficie, urg ? c.naranja : undefined, 2)
        avatar(ctx, x + 44, ry + 29, 17, cs.quien, c.tenue)
        ctx.font = fuente(700, 16)
        const pillW = ctx.measureText(est.txt).width + 28
        ctx.fillStyle = c.texto
        ctx.font = fuente(700, 19)
        ctx.fillText(cs.quien, x + 72, ry + 25, pw - 72 - pillW - 34)
        ctx.fillStyle = c.tenue
        ctx.font = fuente(400, 16)
        ctx.fillText(cs.que, x + 72, ry + 47, pw - 72 - pillW - 34)
        const px = x + pw - 26 - pillW
        caja(ctx, px, ry + 15, pillW, 28, 14, est.bg)
        if (urg) {
          ctx.fillStyle = est.fg
          ctx.globalAlpha = a * onP * on * (0.5 + 0.5 * Math.sin(u * 5))
          caja(ctx, px - 2, ry + 13, pillW + 4, 32, 16, undefined, est.fg, 2)
          ctx.globalAlpha = a * onP * on
          alerta = [px + pillW - 8, ry + 40]
        }
        ctx.fillStyle = est.fg
        ctx.font = fuente(700, 16)
        ctx.textAlign = 'center'
        ctx.fillText(est.txt, px + pillW / 2, ry + 34)
        ctx.textAlign = 'left'
        ctx.restore()
      })
      ctx.restore()
    })
  } else {
    // gráfico de barras
    const GY = Y + 186
    const GH = H - 214
    const GW = serie.length ? MW * 0.46 : 0
    if (serie.length) {
      caja(ctx, MX, GY, GW, GH, 18, c.elevada)
      ctx.fillStyle = c.texto
      ctx.font = fuente(700, 22)
      ctx.fillText(e.subtitulo || 'Últimos días', MX + 24, GY + 42, GW - 48)
      const max = Math.max(...serie.map((s) => s.valor), 1)
      const bw = (GW - 48) / serie.length
      const base = GY + GH - 46
      const alto = GH - 120
      serie.forEach((s, k) => {
        const crece = suave(lim((u - 0.9 - k * 0.12) / 0.8))
        const h = (s.valor / max) * alto * crece
        const x = MX + 24 + k * bw + bw * 0.18
        caja(ctx, x, base - h, bw * 0.64, Math.max(2, h), 8, k === serie.length - 1 ? c.acento : `${c.acento}66`)
        ctx.fillStyle = c.tenue
        ctx.font = fuente(600, 16)
        ctx.textAlign = 'center'
        ctx.fillText(s.label, x + bw * 0.32, base + 26, bw)
        if (crece > 0.95) {
          ctx.fillStyle = c.suave
          ctx.fillText(String(s.valor), x + bw * 0.32, base - h - 10)
        }
        ctx.textAlign = 'left'
      })
    }
    // lista de casos (la primera con alerta que late)
    const LX = MX + (GW ? GW + 18 : 0)
    const LW = MW - (GW ? GW + 18 : 0)
    caja(ctx, LX, GY, LW, GH, 18, c.elevada)
    ctx.fillStyle = c.texto
    ctx.font = fuente(700, 22)
    ctx.fillText('Para hoy', LX + 24, GY + 42)
    const paso = Math.min(74, (GH - 70) / Math.max(1, filas.length))
    filas.forEach((it, k) => {
      const on = entrada(u, 1.1 + (k * Math.max(0.5, dur * 0.5 - 1.1)) / Math.max(1, filas.length), 0.4)
      if (on <= 0) return
      const y = GY + 62 + k * paso + (1 - on) * 14
      ctx.save()
      ctx.globalAlpha = a * on
      caja(ctx, LX + 16, y, LW - 32, paso - 10, 12, c.superficie)
      const col = k === 0 ? c.aviso : colores4[(k + 1) % 4]
      ctx.fillStyle = col
      ctx.beginPath()
      ctx.arc(LX + 40, y + (paso - 10) / 2, k === 0 ? 8 + 3 * Math.sin(u * 5) : 7, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = c.texto
      ctx.font = fuente(700, 20)
      ctx.fillText(it.titulo, LX + 62, y + (paso - 10) / 2 - 4, LW - 100)
      ctx.fillStyle = c.tenue
      ctx.font = fuente(400, 17)
      ctx.fillText(it.detalle, LX + 62, y + (paso - 10) / 2 + 20, LW - 100)
      ctx.restore()
      if (k === 0) alerta = [LX + LW - 90, y + (paso - 10) / 2]
    })
  }
  // el cursor va hasta la alerta y hace clic
  const target = alerta as [number, number] | null
  if (target) {
    const tc = Math.max(2.2, dur * 0.55)
    const f = suave(lim((u - tc) / 0.9))
    const x = ANCHO / 2 + (target[0] - ANCHO / 2) * f
    const y = Y + H - 60 + (target[1] - (Y + H - 60)) * f
    if (u > tc - 0.3) {
      const clic = u - tc - 0.95
      if (clic > 0 && clic < 0.6) {
        ctx.strokeStyle = c.acentoClaro
        ctx.lineWidth = 3
        ctx.globalAlpha = a * (1 - clic / 0.6)
        ctx.beginPath()
        ctx.arc(target[0], target[1], 10 + clic * 50, 0, Math.PI * 2)
        ctx.stroke()
        ctx.globalAlpha = a
      }
      ctx.fillStyle = '#ffffff'
      ctx.strokeStyle = '#000000'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x, y + 34)
      ctx.lineTo(x + 9, y + 25)
      ctx.lineTo(x + 16, y + 40)
      ctx.lineTo(x + 22, y + 37)
      ctx.lineTo(x + 15, y + 23)
      ctx.lineTo(x + 27, y + 23)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
    }
  }
  ctx.restore()
}

// ---------------------------------------------------------------------------

/** Dibuja el cuadro del segundo `t` */
export function dibujarCuadro(ctx: CanvasRenderingContext2D, guion: GuionVideo, linea: Linea, t: number) {
  ctx.save()
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.globalAlpha = 1
  fondo(ctx)
  cabecera(ctx, guion)
  const i = escenaEn(linea, t)
  const e = guion.escenas[i]
  const tr = linea.escenas[i]
  if (e && tr) {
    const u = t - tr.inicio
    const dur = tr.fin - tr.inicio
    // Al final de cada escena (menos la última) se desvanece un poco
    const salida = i < guion.escenas.length - 1 ? 1 - lim((t - (tr.fin + 0.1)) / 0.3) : 1
    ctx.save()
    ctx.globalAlpha = salida
    if (e.tipo === 'apertura') apertura(ctx, e, guion, u)
    else if (e.tipo === 'chat') chat(ctx, e, guion, i, u, dur)
    else if (e.tipo === 'agenda') agenda(ctx, e, guion, u, dur)
    else if (e.tipo === 'migracion') migracion(ctx, e, guion, u, dur)
    else if (e.tipo === 'dashboard') dashboard(ctx, e, guion, u, dur)
    else if (e.tipo === 'pasos') pasos(ctx, e, u, dur)
    else if (e.tipo === 'flujo') flujo(ctx, e, u, dur)
    else if (e.tipo === 'panel') panel(ctx, e, guion, u, dur)
    else if (e.tipo === 'beneficios') beneficios(ctx, e, u, dur)
    else cierre(ctx, e, guion, u)
    ctx.restore()
  }
  subtitulos(ctx, linea, t)
  ctx.restore()
}
