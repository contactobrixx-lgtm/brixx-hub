import type { Subtitulo } from './linea'

/** El estilo de los reels de cada cliente (paneles_redes.estilo_reel) y cómo se dibuja encima del video */
export interface EstiloReel {
  letra: 'moderna' | 'fuerte' | 'elegante'
  subtitulos: 'color' | 'caja' | 'limpio'
  mayusculas: boolean
  color: string
  fondo: string
  logo: boolean
  /** Con qué termina siempre ("Escribinos por mensaje"); vacío = lo decide Claude */
  cierre: string
  /** Cómo habla y qué evitar: va en el pedido a Claude */
  tono: string
}
export const ANCHO = 1080
export const ALTO = 1920

export const LETRAS: Record<EstiloReel['letra'], { nombre: string; familia: string; peso: number; css: string; escala: number }> = {
  moderna: { nombre: 'Moderna', familia: 'Outfit', peso: 700, css: 'Outfit:wght@700', escala: 1 },
  fuerte: { nombre: 'Fuerte', familia: 'Anton', peso: 400, css: 'Anton', escala: 1.12 },
  elegante: { nombre: 'Elegante', familia: 'Cormorant Garamond', peso: 700, css: 'Cormorant+Garamond:wght@700', escala: 1.14 },
}

const hex = (c: unknown, otro: string) => (typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c : otro)
export function estiloDe(guardado: Partial<EstiloReel> | null, colores: { gold?: string; ink?: string } | null): EstiloReel {
  const g = guardado ?? {}
  return {
    letra: g.letra && g.letra in LETRAS ? g.letra : 'moderna',
    subtitulos: g.subtitulos === 'caja' || g.subtitulos === 'limpio' ? g.subtitulos : 'color',
    mayusculas: g.mayusculas === true,
    color: hex(g.color, hex(colores?.gold, '#7da2ff')),
    fondo: hex(g.fondo, hex(colores?.ink, '#0a0a0b')),
    logo: g.logo !== false,
    cierre: typeof g.cierre === 'string' ? g.cierre : '',
    tono: typeof g.tono === 'string' ? g.tono : '',
  }
}

export async function cargarLetra(e: EstiloReel) {
  const l = LETRAS[e.letra]
  const id = `letra-reel-${e.letra}`
  if (!document.getElementById(id)) {
    const link = document.createElement('link')
    link.id = id
    link.rel = 'stylesheet'
    link.href = `https://fonts.googleapis.com/css2?family=${l.css}&display=swap`
    const lista = new Promise<void>((ok) => {
      link.onload = link.onerror = () => ok()
    })
    document.head.append(link)
    await lista
  }
  await document.fonts.load(`${l.peso} 60px "${l.familia}"`, 'áñ¿Aa').catch(() => {})
}

type Ctx = CanvasRenderingContext2D
const fuente = (e: EstiloReel, px: number) => {
  const l = LETRAS[e.letra]
  return `${l.peso} ${Math.round(px * l.escala)}px "${l.familia}", "Helvetica Neue", Arial, sans-serif`
}
const como = (e: EstiloReel, t: string) => (e.mayusculas ? t.toLocaleUpperCase('es') : t)
const luz = (h: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(h.slice(i, i + 2), 16) / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const mezcla = (h: string, con: string, n: number) =>
  `#${[1, 3, 5].map((i) => Math.round(parseInt(h.slice(i, i + 2), 16) * (1 - n) + parseInt(con.slice(i, i + 2), 16) * n).toString(16).padStart(2, '0')).join('')}`
/** Blanco o negro, lo que se lea sobre ese color */
const sobre = (h: string) => (luz(h) > 0.36 ? '#0a0a0b' : '#ffffff')
/** El color de la marca, aclarado lo justo para leerse como letra encima de un video */
const legible = (h: string) => {
  let c = h
  for (let i = 0; i < 12 && luz(c) < 0.32; i++) c = mezcla(c, '#ffffff', 0.14)
  return c
}
const suave = (x: number) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3

function renglones(c: Ctx, palabras: string[], ancho: number) {
  const r: number[][] = []
  let fila: number[] = []
  palabras.forEach((_, i) => {
    if (fila.length && c.measureText([...fila, i].map((k) => palabras[k]).join(' ')).width > ancho) {
      r.push(fila)
      fila = []
    }
    fila.push(i)
  })
  if (fila.length) r.push(fila)
  return r
}
const caja = (c: Ctx, x: number, y: number, w: number, h: number, r: number) => {
  c.beginPath()
  c.roundRect(x, y, w, h, r)
  c.fill()
}
const sombra = (c: Ctx, n: number) => {
  c.shadowColor = 'rgba(0,0,0,.55)'
  c.shadowBlur = n
  c.shadowOffsetY = 3
}
const sinSombra = (c: Ctx) => {
  c.shadowColor = 'transparent'
  c.shadowBlur = 0
  c.shadowOffsetY = 0
}

/** Un cartel centrado (el gancho o la frase de un tramo sin voz), en cajas del color de fondo de la marca */
function cartel(c: Ctx, e: EstiloReel, texto: string, centro: number, px: number, entra: number, max = 4) {
  if (!texto) return
  const palabras = como(e, texto).split(/\s+/)
  let tam = px
  let filas: number[][] = []
  for (; tam > 40; tam -= 4) {
    c.font = fuente(e, tam)
    filas = renglones(c, palabras, 840)
    if (filas.length <= max && palabras.every((p) => c.measureText(p).width <= 860)) break
  }
  const alto = tam * 1.3
  const k = suave(entra)
  c.save()
  c.globalAlpha = k
  c.translate(ANCHO / 2, centro + (1 - k) * 36)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  const arriba = (-alto * filas.length) / 2
  c.fillStyle = e.fondo
  filas.forEach((f, i) => {
    const w = c.measureText(f.map((x) => palabras[x]).join(' ')).width + 64
    caja(c, -w / 2, arriba + i * alto - 3, w, alto + 6, 22)
  })
  c.fillStyle = sobre(e.fondo)
  filas.forEach((f, i) => c.fillText(f.map((x) => palabras[x]).join(' '), 0, arriba + (i + 0.53) * alto))
  c.restore()
}

/** Tres palabras por vez; la que se dice y las importantes, en el color de la marca */
function subtitulo(c: Ctx, e: EstiloReel, s: Subtitulo, t: number) {
  const palabras = s.palabras.map((p) => como(e, p.t))
  let tam = 84
  let filas: number[][] = []
  for (; tam > 48; tam -= 4) {
    c.font = fuente(e, tam)
    filas = renglones(c, palabras, 860)
    if (filas.length <= 2 && palabras.every((p) => c.measureText(p).width <= 900)) break
  }
  const alto = tam * 1.28
  const k = suave((t - s.desde) / 0.14)
  c.save()
  c.translate(ANCHO / 2, 1400)
  c.scale(0.94 + 0.06 * k, 0.94 + 0.06 * k)
  c.textBaseline = 'middle'
  c.textAlign = 'left'
  const hueco = c.measureText(' ').width * 1.15
  const color = legible(e.color)
  filas.forEach((f, n) => {
    const anchos = f.map((i) => c.measureText(palabras[i]).width)
    let x = -(anchos.reduce((a, w) => a + w, 0) + hueco * (f.length - 1)) / 2
    const y = (n - (filas.length - 1) / 2) * alto
    f.forEach((i, j) => {
      const p = s.palabras[i]
      const activa = t >= p.desde && t < (s.palabras[i + 1]?.desde ?? s.hasta)
      if (e.subtitulos === 'caja' && activa) {
        sinSombra(c)
        c.fillStyle = e.color
        caja(c, x - 14, y - tam * 0.62, anchos[j] + 28, tam * 1.24, 18)
        c.fillStyle = sobre(e.color)
      } else {
        sombra(c, 22)
        c.fillStyle = e.subtitulos === 'limpio' ? (p.fuerte ? color : '#ffffff') : activa || p.fuerte ? color : '#ffffff'
      }
      c.fillText(palabras[i], x, y + tam * 0.03)
      x += anchos[j] + hueco
    })
  })
  c.restore()
}

export interface Capa {
  titulo: string
  handle: string
  logo: ImageBitmap | null
  estilo: EstiloReel
}

function marca(c: Ctx, capa: Capa, y: number, lado: number, centrada: boolean) {
  const { logo, handle } = capa
  c.save()
  c.textBaseline = 'middle'
  c.font = `600 ${Math.round(lado * 0.5)}px Outfit, Figtree, Arial, sans-serif`
  const w = handle ? c.measureText(handle).width : 0
  const l = logo ? lado : 0
  const x = centrada ? (ANCHO - (l + (l && w ? 18 : 0) + w)) / 2 : 64
  if (logo) {
    c.save()
    c.beginPath()
    c.arc(x + lado / 2, y, lado / 2, 0, Math.PI * 2)
    c.clip()
    const k = Math.max(lado / logo.width, lado / logo.height)
    c.drawImage(logo, x + (lado - logo.width * k) / 2, y - (logo.height * k) / 2, logo.width * k, logo.height * k)
    c.restore()
  }
  if (handle) {
    sombra(c, 14)
    c.fillStyle = '#ffffff'
    c.fillText(handle, x + l + (l ? 18 : 0), y + 2)
  }
  c.restore()
}

/** Lo que va encima de un cuadro del video en el segundo `t` del reel */
export function dibujarCapa(c: Ctx, capa: Capa, t: number, subtitulos: Subtitulo[], frase: { texto: string; desde: number } | null) {
  const abajo = c.createLinearGradient(0, 1080, 0, ALTO)
  abajo.addColorStop(0, 'rgba(0,0,0,0)')
  abajo.addColorStop(1, 'rgba(0,0,0,.5)')
  c.fillStyle = abajo
  c.fillRect(0, 1080, ANCHO, ALTO - 1080)
  if (capa.estilo.logo) marca(c, capa, 250, 64, false)
  // El gancho está desde el primer cuadro: es lo que se ve si el reel queda quieto
  const gancho = t < 2.8
  if (gancho) {
    c.save()
    c.globalAlpha = 1 - suave((t - 2.5) / 0.3)
    if (c.globalAlpha > 0.01) cartel(c, capa.estilo, capa.titulo, 560, 92, 0.6 + t / 0.5)
    c.restore()
  }
  const s = subtitulos.find((x) => t >= x.desde && t < x.hasta)
  if (s) subtitulo(c, capa.estilo, s, t)
  else if (frase?.texto && !(gancho && frase.desde < 0.1)) cartel(c, capa.estilo, frase.texto, 1380, 76, (t - frase.desde) / 0.3, 3)
}

/** La portada: el gancho grande en el centro, dentro del recorte de la grilla */
export function dibujarPortada(c: Ctx, capa: Capa) {
  const g = c.createLinearGradient(0, 700, 0, ALTO)
  g.addColorStop(0, 'rgba(0,0,0,0)')
  g.addColorStop(1, 'rgba(0,0,0,.6)')
  c.fillStyle = g
  c.fillRect(0, 700, ANCHO, ALTO - 700)
  cartel(c, capa.estilo, capa.titulo, 1240, 118, 1, 5)
  if (capa.estilo.logo) marca(c, capa, 330, 72, true)
}

/** El cierre: fondo de la marca, logo, @ y qué hacer */
export function dibujarCierre(c: Ctx, capa: Capa, texto: string, t: number) {
  const { estilo: e, logo, handle } = capa
  c.fillStyle = e.fondo
  c.fillRect(0, 0, ANCHO, ALTO)
  const luzFondo = c.createRadialGradient(ANCHO / 2, 820, 40, ANCHO / 2, 820, 900)
  luzFondo.addColorStop(0, `${e.color}55`)
  luzFondo.addColorStop(1, `${e.color}00`)
  c.fillStyle = luzFondo
  c.fillRect(0, 0, ANCHO, ALTO)
  const k = suave(t / 0.45)
  const lado = 260
  c.save()
  c.globalAlpha = k
  c.translate(ANCHO / 2, 760)
  c.scale(0.9 + 0.1 * k, 0.9 + 0.1 * k)
  if (logo) {
    c.save()
    c.beginPath()
    c.arc(0, 0, lado / 2, 0, Math.PI * 2)
    c.clip()
    const z = Math.max(lado / logo.width, lado / logo.height)
    c.drawImage(logo, (-logo.width * z) / 2, (-logo.height * z) / 2, logo.width * z, logo.height * z)
    c.restore()
  }
  c.restore()
  c.save()
  c.globalAlpha = suave((t - 0.12) / 0.45)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillStyle = sobre(e.fondo)
  const palabras = como(e, texto).split(/\s+/).filter(Boolean)
  c.font = fuente(e, 92)
  const filas = renglones(c, palabras, 860)
  const arriba = logo ? 1010 : 860
  filas.forEach((f, i) => c.fillText(f.map((x) => palabras[x]).join(' '), ANCHO / 2, arriba + i * 118))
  if (handle) {
    c.font = '600 44px Outfit, Figtree, Arial, sans-serif'
    c.fillStyle = luz(e.fondo) > 0.36 ? '#0a0a0b' : legible(e.color)
    c.fillText(handle, ANCHO / 2, arriba + filas.length * 118 + 24)
  }
  c.restore()
}
