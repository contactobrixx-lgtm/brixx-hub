/**
 * Reels editados solos (0107): de las decisiones de Claude (`PlanReel`, agentes/reel.ts) a los cortes exactos y los
 * subtítulos. Cálculo puro, sin navegador. "Línea" = los clips crudos uno atrás del otro, en segundos.
 */
export interface Palabra {
  t: string
  i: number
  f: number
}
export interface Tramo {
  primera: number
  ultima: number
  desde: number
  hasta: number
  texto: string
  /** El socio lo sacó del reel */
  fuera?: boolean
}
export interface PlanReel {
  titulo: string
  tramos: Tramo[]
  destacadas: number[]
  correcciones: { palabra: number; texto: string }[]
  encuadres: number[]
  tapa: number
  cierre: string
  caption: string
}

/** Un pedazo seguido de un clip, con el momento del reel en que arranca */
export interface Corte {
  clip: number
  desde: number
  hasta: number
  inicio: number
  texto: string
  tramo: number
}
export interface Subtitulo {
  desde: number
  hasta: number
  palabras: { t: string; desde: number; hasta: number; fuerte: boolean }[]
}

const ANTES = 0.1
const DESPUES = 0.2
/** Una pausa más larga que esto se corta */
const PAUSA = 0.55
export const TOPE_REEL = 88
export const CIERRE = 2

export function armarLinea(plan: PlanReel, palabras: Palabra[], clips: number[]) {
  const inicios = clips.map((_, i) => clips.slice(0, i).reduce((a, c) => a + c, 0))
  const clipDe = (s: number) => {
    for (let i = clips.length - 1; i > 0; i--) if (s >= inicios[i] - 0.001) return i
    return 0
  }
  const textos = new Map(plan.correcciones.map((c) => [c.palabra, c.texto]))
  const fuertes = new Set(plan.destacadas)
  const cortes: Corte[] = []
  const sueltas: { t: string; desde: number; hasta: number; fuerte: boolean; corte: number }[] = []
  let t = 0
  let cortado = false

  const sumar = (desde: number, hasta: number, texto: string, tramo: number, suyas: number[]) => {
    const clip = clipDe((desde + hasta) / 2)
    const a = Math.max(desde, inicios[clip])
    const z = Math.min(hasta, inicios[clip] + clips[clip])
    if (z - a < 0.12) return
    if (cortes.length && t + (z - a) > TOPE_REEL) {
      cortado = true
      return
    }
    for (const i of suyas) {
      const w = palabras[i]
      const texto = textos.get(i) ?? w.t
      if (!texto) continue
      sueltas.push({ t: texto, desde: t + Math.max(0, w.i - a), hasta: t + Math.min(z - a, Math.max(w.f - a, w.i - a + 0.08)), fuerte: fuertes.has(i), corte: cortes.length })
    }
    cortes.push({ clip, desde: a - inicios[clip], hasta: z - inicios[clip], inicio: t, texto, tramo })
    t += z - a
  }

  plan.tramos.forEach((tr, n) => {
    if (tr.fuera || cortado) return
    if (tr.primera < 0 || !palabras[tr.primera]) {
      // Sin voz: si cruza de un clip a otro, son dos cortes
      let a = tr.desde
      while (a < tr.hasta - 0.05) {
        const c = clipDe(a)
        const z = Math.min(tr.hasta, inicios[c] + clips[c])
        if (z <= a) break
        sumar(a, z, tr.texto, n, [])
        a = z + 0.002
      }
      return
    }
    const ultima = Math.min(tr.ultima, palabras.length - 1)
    let grupo: number[] = []
    const cerrar = () => {
      if (!grupo.length) return
      const p = grupo[0]
      const u = grupo[grupo.length - 1]
      // El aire de los costados no llega a tocar la palabra de al lado
      const previa = palabras[p - 1]?.f ?? 0
      const sigue = palabras[u + 1]?.i ?? Infinity
      sumar(Math.max(Math.min(previa, palabras[p].i), palabras[p].i - ANTES), Math.min(Math.max(sigue, palabras[u].f), palabras[u].f + DESPUES), '', n, grupo)
      grupo = []
    }
    for (let i = tr.primera; i <= ultima; i++) {
      const ant = grupo[grupo.length - 1]
      if (ant != null && (palabras[i].i - palabras[ant].f > PAUSA || clipDe(palabras[i].i) !== clipDe(palabras[ant].i))) cerrar()
      grupo.push(i)
    }
    cerrar()
  })

  // Subtítulos de hasta 3 palabras: cambian en el punto, la coma, la pausa o el corte
  const subtitulos: Subtitulo[] = []
  let g: typeof sueltas = []
  const cerrarSub = (hasta: number) => {
    if (g.length) subtitulos.push({ desde: g[0].desde, hasta, palabras: g.map(({ t, desde, hasta, fuerte }) => ({ t, desde, hasta, fuerte })) })
    g = []
  }
  sueltas.forEach((w, i) => {
    const ant = g[g.length - 1]
    if (ant && (g.length >= 3 || g.reduce((a, x) => a + x.t.length + 1, 0) + w.t.length > 20 || /[.,;:!?…]$/.test(ant.t) || w.corte !== ant.corte)) cerrarSub(Math.max(ant.hasta, Math.min(w.desde, ant.hasta + 0.4)))
    g.push(w)
    if (i === sueltas.length - 1) cerrarSub(w.hasta + 0.25)
  })
  return { cortes, subtitulos, dura: t, cortado }
}

/** Lo que se dice en un tramo, para mostrarlo y corregirlo */
export function textoTramo(tr: Tramo, plan: PlanReel, palabras: Palabra[]) {
  if (tr.primera < 0) return tr.texto
  const textos = new Map(plan.correcciones.map((c) => [c.palabra, c.texto]))
  return palabras
    .slice(tr.primera, tr.ultima + 1)
    .map((p, i) => textos.get(tr.primera + i) ?? p.t)
    .filter(Boolean)
    .join(' ')
}

/**
 * El socio corrigió lo que dice un tramo: cada palabra nueva se queda con el tiempo de la que reemplaza. Lo que sobra va
 * pegado a la última que cambió; lo que falta queda en blanco (no se muestra, pero el video no cambia).
 */
export function corregirTramo(tr: Tramo, texto: string, plan: PlanReel, palabras: Palabra[]): PlanReel['correcciones'] {
  const antes = Array.from({ length: tr.ultima - tr.primera + 1 }, (_, i) => plan.correcciones.find((c) => c.palabra === tr.primera + i)?.texto ?? palabras[tr.primera + i].t)
  const nuevas = texto.split(/\s+/).filter(Boolean)
  let a = 0
  while (a < antes.length && a < nuevas.length && antes[a] === nuevas[a]) a++
  let z = 0
  while (z < antes.length - a && z < nuevas.length - a && antes[antes.length - 1 - z] === nuevas[nuevas.length - 1 - z]) z++
  let medio = nuevas.slice(a, nuevas.length - z)
  let largo = antes.length - a - z
  // Solo se agregaron palabras: se pegan a la de al lado
  if (!largo && medio.length) {
    if (a) {
      a--
      medio = [antes[a], ...medio]
    } else medio = [...medio, antes[0]]
    largo = 1
  }
  const suyas = Array.from({ length: largo }, (_, i) => ({ palabra: tr.primera + a + i, texto: i === largo - 1 ? medio.slice(i).join(' ') : (medio[i] ?? '') }))
  const cambian = new Set(suyas.map((c) => c.palabra))
  return [...plan.correcciones.filter((c) => !cambian.has(c.palabra)), ...suyas].sort((x, y) => x.palabra - y.palabra)
}
