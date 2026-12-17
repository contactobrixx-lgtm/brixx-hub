import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { silueta } from './tela'

/**
 * Probador: un maniquí hecho a la medida del cliente (altura, pecho, cintura y cadera) y la prenda elegida, en el talle
 * elegido, puesta encima como tela que cae y se apoya en el cuerpo. Sin librerías de física (Verlet como `tela.ts`).
 * - La prenda sale de la foto (sobre blanco): la silueta da dos hojas, adelante y atrás, cosidas por los costados, los
 *   hombros y la entrepierna y abiertas en el cuello, la cintura del pantalón, el ruedo y los puños. Arranca envuelta
 *   como en la foto (la foto es la prenda vista de frente: su ancho es el diámetro, no medio contorno) y la gravedad y
 *   el cuerpo la acomodan: si es chica se estira (se ve en "Ver ajuste"), si es grande cae y hace pliegues.
 * - Tamaño real: la `medida` del producto es el largo del talle M; cada talle suma o resta 5,5% de ancho y 2,5% de largo.
 * - El maniquí son anillos elípticos por altura (proporciones de un cuerpo promedio escaladas con las medidas), piernas
 *   y brazos como cápsulas; los brazos se abren lo que piden las mangas de la foto.
 * - `medir` compara el contorno de la prenda con el del cuerpo en el pecho, la cintura y la cadera (holgura en cm) para
 *   cada talle y recomienda uno; es una estimación por la foto, no la tabla de talles del fabricante.
 */

export type Cuerpo = { altura: number; pecho: number; cintura: number; cadera: number }
export type PrendaProbador = { src: string; medida: number; abajo: boolean; abrigo: boolean }
export type EstadoZona = 'ajustado' | 'justo' | 'bien' | 'holgado'
export type Zona = { zona: string; holgura: number; estado: EstadoZona }
export type Ajuste = { porTalle: Zona[][]; largo: string[]; recomendado: number }
export type Probador = {
  vestir: (p: PrendaProbador, talle: number) => void
  medidas: (c: Cuerpo) => void
  verAjuste: (si: boolean) => void
  destruir: () => void
}

export const TALLES = ['S', 'M', 'L', 'XL'] as const
export const CUERPO_INICIAL: Cuerpo = { altura: 175, pecho: 96, cintura: 82, cadera: 98 }

type Opciones = {
  alMedir?: (a: Ajuste) => void
  /** La prenda ya está puesta y dibujada */
  lista?: () => void
  alError?: () => void
}

const anchoTalle = (t: number) => 1 + 0.055 * (t - 1)
const largoTalle = (t: number) => 1 + 0.025 * (t - 1)

// ---------------------------------------------------------------- cuerpo

type Anillo = { y: number; a: number; b: number; cz: number }
type Capsula = { a: THREE.Vector3; b: THREE.Vector3; ra: number; rb: number; brazo?: boolean }
type Elipsoide = { c: THREE.Vector3; r: THREE.Vector3 }
type Pierna = { y: number; x: number; r: number }

/** Semiejes de una elipse con ese contorno y esa proporción (Ramanujan) */
function semiejes(contorno: number, k: number) {
  const a = contorno / (Math.PI * (3 * (1 + k) - Math.sqrt((3 + k) * (1 + 3 * k))))
  return [a, a * k] as const
}
const perimetro = (a: number, b: number) => Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)))

function armarCuerpo(c: Cuerpo, angulo: number) {
  const H = c.altura
  const e = H / 175
  const [ac, bc] = semiejes(c.pecho, 0.68)
  const [aw, bw] = semiejes(c.cintura, 0.74)
  const [ah, bh] = semiejes(c.cadera, 0.8)
  const fb = Math.sqrt(c.pecho / 96)
  const hombro = 0.129 * H * fb
  const torso: Anillo[] = [
    { y: 0.455 * H, a: ah * 0.74, b: bh * 0.66, cz: -bh * 0.08 },
    { y: 0.47 * H, a: ah * 0.93, b: bh * 0.9, cz: -bh * 0.08 },
    { y: 0.52 * H, a: ah, b: bh, cz: -bh * 0.1 },
    { y: 0.565 * H, a: (ah + aw) / 2, b: (bh + bw) / 2, cz: -bh * 0.04 },
    { y: 0.61 * H, a: aw, b: bw, cz: 0 },
    { y: 0.67 * H, a: (aw + ac) / 2, b: (bw + bc) / 2, cz: 0.4 * e },
    { y: 0.72 * H, a: ac, b: bc, cz: 0.8 * e },
    { y: 0.76 * H, a: ac * 0.98, b: bc * 0.94, cz: 0.4 * e },
    { y: 0.8 * H, a: hombro - 5 * e, b: bc * 0.72, cz: -0.5 * e },
    { y: 0.818 * H, a: hombro - 9 * e, b: bc * 0.55, cz: -0.8 * e },
    { y: 0.832 * H, a: 7.5 * e, b: 6.2 * e, cz: -0.6 * e },
    { y: 0.842 * H, a: 5.8 * e, b: 5.4 * e, cz: -0.5 * e },
  ]
  const enTorso = (y: number): Anillo => {
    if (y <= torso[0].y) return torso[0]
    for (let i = 1; i < torso.length; i++) {
      const p = torso[i - 1]
      const q = torso[i]
      if (y <= q.y) {
        let t = (y - p.y) / (q.y - p.y)
        t = t * t * (3 - 2 * t)
        return { y, a: p.a + (q.a - p.a) * t, b: p.b + (q.b - p.b) * t, cz: p.cz + (q.cz - p.cz) * t }
      }
    }
    return torso[torso.length - 1]
  }

  // piernas: contornos en proporción a la cadera
  const kc = c.cadera / 98
  const rr = (cont: number) => (cont * kc) / (2 * Math.PI)
  const rMuslo = rr(57)
  const xo = Math.max(ah - rMuslo + 0.5 * e, 7 * e)
  const pierna: Pierna[] = [
    { y: 0.51 * H, x: xo, r: rMuslo * 0.98 },
    { y: 0.47 * H, x: xo, r: rMuslo },
    { y: 0.38 * H, x: xo + 0.3 * e, r: rr(49) },
    { y: 0.285 * H, x: xo + 0.7 * e, r: rr(36.5) },
    { y: 0.2 * H, x: xo + 1 * e, r: rr(37) },
    { y: 0.11 * H, x: xo + 1.3 * e, r: rr(27) },
    { y: 0.05 * H, x: xo + 1.5 * e, r: rr(21.5) },
    { y: 0.03 * H, x: xo + 1.5 * e, r: rr(21) },
  ]
  const enPierna = (y: number) => {
    if (y >= pierna[0].y) return pierna[0]
    for (let i = 1; i < pierna.length; i++) {
      const p = pierna[i - 1]
      const q = pierna[i]
      if (y >= q.y) {
        const t = (p.y - y) / (p.y - q.y)
        return { y, x: p.x + (q.x - p.x) * t, r: p.r + (q.r - p.r) * t }
      }
    }
    return pierna[pierna.length - 1]
  }

  // brazos: del hombro hacia abajo, abiertos `angulo` grados, con el codo apenas doblado hacia adelante
  const capsulas: Capsula[] = []
  const brazos: { lado: number; puntos: THREE.Vector3[]; radios: number[] }[] = []
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
  const rad = (angulo * Math.PI) / 180
  for (const lado of [-1, 1]) {
    const hombroP = v(lado * (hombro - 4.5 * e), 0.805 * H, -0.5 * e)
    const cuello = v(lado * 5.5 * e, 0.836 * H, -0.8 * e)
    capsulas.push({ a: cuello, b: hombroP, ra: 5.2 * e, rb: 5.2 * e * fb, brazo: true })
    const dir = v(lado * Math.sin(rad), -Math.cos(rad), 0)
    const codo = hombroP.clone().addScaledVector(dir, 0.186 * H)
    const dir2 = v(lado * Math.sin(rad * 0.9), -Math.cos(rad * 0.9), 0.14).normalize()
    const muneca = codo.clone().addScaledVector(dir2, 0.146 * H)
    const dedos = muneca.clone().addScaledVector(dir2, 0.1 * H)
    capsulas.push({ a: hombroP, b: codo, ra: 4.7 * e * fb, rb: 3.9 * e * fb, brazo: true })
    capsulas.push({ a: codo, b: muneca, ra: 3.8 * e * fb, rb: 2.7 * e, brazo: true })
    capsulas.push({ a: muneca, b: dedos, ra: 2.6 * e, rb: 1.9 * e })
    brazos.push({ lado, puntos: [hombroP, codo, muneca], radios: [4.7 * e * fb, 3.9 * e * fb, 2.7 * e] })
  }
  capsulas.push({ a: v(0, 0.83 * H, -0.6 * e), b: v(0, 0.885 * H, 0.2 * e), ra: 5.6 * e, rb: 5.3 * e })
  const elipsoides: Elipsoide[] = [{ c: v(0, 0.935 * H, 0.8 * e), r: v(7.6 * e, 11 * e, 9.6 * e) }]

  return { H, e, torso, enTorso, pierna, enPierna, capsulas, elipsoides, brazos, cuelloR: 5.6 * e, hombro }
}
type CuerpoArmado = ReturnType<typeof armarCuerpo>

/** El maniquí para dibujar: los mismos anillos y cápsulas que usa la tela para chocar */
function mallaCuerpo(k: CuerpoArmado, mat: THREE.Material) {
  const g = new THREE.Group()
  const SEG = 40
  const tubo = (anillos: { y: number; cx: number; cz: number; a: number; b: number }[], tapaAbajo: boolean) => {
    const pos: number[] = []
    const ind: number[] = []
    for (const r of anillos)
      for (let s = 0; s <= SEG; s++) {
        const t = (s / SEG) * Math.PI * 2
        pos.push(r.cx + Math.sin(t) * r.a, r.y, r.cz + Math.cos(t) * r.b)
      }
    for (let i = 0; i < anillos.length - 1; i++)
      for (let s = 0; s < SEG; s++) {
        const a = i * (SEG + 1) + s
        const b = a + SEG + 1
        ind.push(a, a + 1, b, a + 1, b + 1, b)
      }
    if (tapaAbajo) {
      const r = anillos[0]
      const c = pos.length / 3
      pos.push(r.cx, r.y - r.b * 0.3, r.cz)
      for (let s = 0; s < SEG; s++) ind.push(c, s + 1, s)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geo.setIndex(ind)
    geo.computeVertexNormals()
    g.add(new THREE.Mesh(geo, mat))
  }
  const anillosTorso = []
  for (let i = 0; i <= 40; i++) {
    const y = k.torso[0].y + ((k.torso[k.torso.length - 1].y - k.torso[0].y) * i) / 40
    const r = k.enTorso(y)
    anillosTorso.push({ y, cx: 0, cz: r.cz, a: r.a, b: r.b })
  }
  tubo(anillosTorso, true)
  for (const lado of [-1, 1]) {
    const anillos = []
    for (let i = 0; i <= 40; i++) {
      const y = k.pierna[k.pierna.length - 1].y + ((k.pierna[0].y - k.pierna[k.pierna.length - 1].y) * i) / 40
      const p = k.enPierna(y)
      anillos.push({ y, cx: lado * p.x, cz: 0, a: p.r, b: p.r * 0.94 })
    }
    tubo(anillos, false)
    // pie
    const pie = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), mat)
    pie.scale.set(4.4 * k.e, 3 * k.e, 12 * k.e)
    pie.position.set(lado * (k.pierna[k.pierna.length - 1].x + 0.4 * k.e), 2.6 * k.e, 3.5 * k.e)
    g.add(pie)
  }
  const eje = new THREE.Vector3(0, 1, 0)
  for (const c0 of k.capsulas) {
    // los brazos se dibujan un poco más finos de lo que chocan: así no asoman por la manga
    const f = c0.brazo ? 0.84 : 1
    const c = { ...c0, ra: c0.ra * f, rb: c0.rb * f }
    const d = c.b.clone().sub(c.a)
    const largo = d.length()
    const cil = new THREE.Mesh(new THREE.CylinderGeometry(c.rb, c.ra, largo, 28, 1, true), mat)
    cil.position.copy(c.a).addScaledVector(d, 0.5)
    cil.quaternion.setFromUnitVectors(eje, d.normalize())
    g.add(cil)
    for (const [p, r] of [
      [c.a, c.ra],
      [c.b, c.rb],
    ] as const) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), mat)
      s.position.copy(p)
      g.add(s)
    }
  }
  for (const el of k.elipsoides) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 28), mat)
    s.scale.copy(el.r)
    s.position.copy(el.c)
    g.add(s)
  }
  return g
}

// ---------------------------------------------------------------- medir

type Silueta = ReturnType<typeof silueta>

/** Contorno de la envolvente del cuerpo a la altura y (torso y los brazos que quedan dentro de la prenda) */
function contornoCuerpo(k: CuerpoArmado, y: number, x0: number, x1: number, pantalon: boolean) {
  const pts: [number, number][] = []
  const elipse = (cx: number, cz: number, a: number, b: number) => {
    for (let i = 0; i < 36; i++) {
      const t = (i / 36) * Math.PI * 2
      pts.push([cx + Math.sin(t) * a, cz + Math.cos(t) * b])
    }
  }
  if (y >= k.torso[0].y) {
    const r = k.enTorso(y)
    elipse(0, r.cz, r.a, r.b)
  } else {
    for (const l of [-1, 1]) {
      const p = k.enPierna(y)
      elipse(l * p.x, 0, p.r, p.r * 0.94)
    }
  }
  if (!pantalon)
    for (const b of k.brazos) {
      for (let i = 0; i < b.puntos.length - 1; i++) {
        const p = b.puntos[i]
        const q = b.puntos[i + 1]
        if ((y - p.y) * (y - q.y) > 0) continue
        const t = (y - p.y) / (q.y - p.y || 1)
        const x = p.x + (q.x - p.x) * t
        const r = b.radios[i] + (b.radios[i + 1] - b.radios[i]) * t
        // el brazo cuenta si la tela llega a él (aunque sea al borde de adentro): la prenda lo envuelve
        if (x - r * 0.5 > x1 || x + r * 0.5 < x0) continue
        elipse(x, p.z + (q.z - p.z) * t, r, r)
      }
    }
  // envolvente convexa (cadena monótona) y su perímetro
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const cruz = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const abajo: number[][] = []
  for (const p of pts) {
    while (abajo.length >= 2 && cruz(abajo[abajo.length - 2], abajo[abajo.length - 1], p) <= 0) abajo.pop()
    abajo.push(p)
  }
  const arriba: number[][] = []
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i]
    while (arriba.length >= 2 && cruz(arriba[arriba.length - 2], arriba[arriba.length - 1], p) <= 0) arriba.pop()
    arriba.push(p)
  }
  const casco = abajo.slice(0, -1).concat(arriba.slice(0, -1))
  let per = 0
  for (let i = 0; i < casco.length; i++) {
    const a = casco[i]
    const b = casco[(i + 1) % casco.length]
    per += Math.hypot(b[0] - a[0], b[1] - a[1])
  }
  return per
}

type Ubicacion = { arriba: number; ancho: number; alto: number }

/** Profundidad de la prenda puesta respecto de su ancho en la foto: lo de arriba se ve sobre un maniquí invisible
 * (la foto muestra el diámetro); el pantalón, más plano */
const PROFUNDIDAD = (abajo: boolean) => (abajo ? 0.45 : 0.75)

/** Dónde va la prenda en el talle M: arriba de todo (cm) y su tamaño */
function ubicar(sil: Silueta, p: PrendaProbador, k: CuerpoArmado, talle: number): Ubicacion {
  const alto = p.medida * largoTalle(talle)
  const ancho = alto * (sil.ancho / sil.alto) * anchoTalle(talle)
  if (p.abajo) return { arriba: 0.598 * k.H, ancho, alto }
  // la costura del hombro de la prenda (el borde de arriba a la altura del hombro del cuerpo) va apoyada sobre el
  // hombro; así una capucha queda arriba y atrás, y un hombro caído baja por el brazo como en la foto
  const xs = k.hombro - 7 * k.e
  let suma = 0
  let n = 0
  for (const lado of [-1, 1]) {
    const uu = 0.5 + (lado * xs) / ancho
    if (uu <= 0 || uu >= 1) continue
    for (let q = 0; q < 300; q++) {
      const vv = q / 400
      if (sil.cubre(uu, vv)) {
        suma += vv
        n++
        break
      }
    }
  }
  const vs = n ? suma / n : 0.08
  return { arriba: 0.805 * k.H + 5.6 * k.e + vs * alto, ancho, alto }
}

/** Cuánto se abren los brazos: el ángulo que deja más brazo adentro de las mangas */
function anguloBrazos(sil: Silueta, p: PrendaProbador, c: Cuerpo) {
  if (p.abajo) return 11
  const k = armarCuerpo(c, 10)
  const u = ubicar(sil, p, k, 1)
  let mejor = 11
  let puntos = -1
  for (let a = 4; a <= 40; a += 2) {
    const rad = (a * Math.PI) / 180
    let n = 0
    for (const lado of [-1, 1]) {
      const x0 = lado * (k.hombro - 4.5 * k.e)
      for (let s = 1; s <= 24; s++) {
        const d = (s / 24) * 0.33 * k.H
        const x = x0 + lado * Math.sin(rad) * d
        const y = 0.805 * k.H - Math.cos(rad) * d
        const uu = (x + u.ancho / 2) / u.ancho
        const vv = (u.arriba - y) / u.alto
        if (uu >= 0 && uu <= 1 && vv >= 0 && vv <= 1 && sil.cubre(uu, vv)) n++
      }
    }
    if (n > puntos || (n === puntos && Math.abs(a - 14) < Math.abs(mejor - 14))) {
      puntos = n
      mejor = a
    }
  }
  return puntos < 12 ? 12 : mejor
}

const RANGOS: Record<string, [number, number]> = {
  pecho: [6, 20],
  pechoAbrigo: [10, 30],
  cintura: [4, 26],
  cadera: [4, 26],
  cinturaPantalon: [0, 10],
  caderaPantalon: [4, 18],
}
const estadoDe = (h: number, [min, max]: [number, number]): EstadoZona => (h < 0 ? 'ajustado' : h < min ? 'justo' : h <= max ? 'bien' : 'holgado')

function medir(sil: Silueta, p: PrendaProbador, c: Cuerpo, angulo: number): Ajuste {
  const k = armarCuerpo(c, angulo)
  const H = c.altura
  // en el pantalón, la cintura es la pretina (arriba de todo de la prenda)
  const zonas: { zona: string; y: number; rango: [number, number] }[] = p.abajo
    ? [
        { zona: 'Cintura', y: -1, rango: RANGOS.cinturaPantalon },
        { zona: 'Cadera', y: 0.52 * H, rango: RANGOS.caderaPantalon },
      ]
    : [
        { zona: 'Pecho', y: 0.72 * H, rango: p.abrigo ? RANGOS.pechoAbrigo : RANGOS.pecho },
        { zona: 'Cintura', y: 0.61 * H, rango: RANGOS.cintura },
        { zona: 'Cadera', y: 0.52 * H, rango: RANGOS.cadera },
      ]
  const porTalle: Zona[][] = []
  const largo: string[] = []
  for (let t = 0; t < TALLES.length; t++) {
    const u = ubicar(sil, p, k, t)
    const lista: Zona[] = []
    for (const z of zonas) {
      const y = z.y < 0 ? u.arriba - 0.03 * u.alto : z.y
      const vv = (u.arriba - y) / u.alto
      // el ruedo (elástico, puño) no cuenta: la zona tiene que caer en la prenda
      if (vv < 0.02 || vv > (p.abajo ? 0.97 : 0.88)) continue
      // el tramo de tela que pasa por el centro, en esa altura
      const N = 240
      let i0 = N / 2
      let i1 = N / 2
      if (!sil.cubre(0.5, vv)) continue
      while (i0 > 0 && sil.cubre((i0 - 1) / N, vv)) i0--
      while (i1 < N && sil.cubre((i1 + 1) / N, vv)) i1++
      const x0 = (i0 / N - 0.5) * u.ancho
      const x1 = (i1 / N - 0.5) * u.ancho
      const hw = (x1 - x0) / 2
      const tela = perimetro(hw, hw * PROFUNDIDAD(p.abajo))
      const cuerpo = contornoCuerpo(k, y, x0, x1, p.abajo)
      const holgura = Math.round(tela - cuerpo)
      lista.push({ zona: z.zona, holgura, estado: estadoDe(holgura, z.rango) })
    }
    porTalle.push(lista)
    const ruedo = u.arriba - u.alto
    if (p.abajo) {
      const d = Math.round(ruedo - 0.035 * H)
      largo.push(d > 6 ? `Queda ${d} cm arriba del tobillo` : d >= -3 ? 'Largo justo: toca el zapato' : `Le sobran ${-d} cm: se arruga abajo`)
    } else {
      const r = ruedo / H
      largo.push(
        r > 0.6 ? 'Corta: a la cintura' : r > 0.5 ? 'Llega a la cadera' : r > 0.43 ? 'Cubre la cola' : r > 0.33 ? 'Al medio muslo' : r > 0.26 ? 'A la rodilla' : 'Debajo de la rodilla',
      )
    }
  }
  // recomendado: entre los talles que no quedan ajustados ni justos, el que más se acerca a la holgura ideal de cada
  // zona (un poco por encima del mínimo del rango); si ninguno, el primero que no ajusta; si no, el más grande
  const ideal = (zona: string) => {
    const z = zonas.find((x) => x.zona === zona)!
    return z.rango[0] + (z.rango[1] - z.rango[0]) * 0.3
  }
  let recomendado = -1
  let mejor = Infinity
  porTalle.forEach((zs, t) => {
    if (!zs.length || zs.some((z) => z.estado === 'ajustado' || z.estado === 'justo')) return
    const d = zs.reduce((s, z) => s + Math.abs(z.holgura - ideal(z.zona)), 0)
    if (d < mejor) {
      mejor = d
      recomendado = t
    }
  })
  if (recomendado < 0) recomendado = porTalle.findIndex((zs) => zs.every((z) => z.estado !== 'ajustado'))
  if (recomendado < 0) recomendado = TALLES.length - 1
  return { porTalle, largo, recomendado }
}

// ---------------------------------------------------------------- la prenda como tela

const COLUMNAS = 30

function armarTela(sil: Silueta, u: Ubicacion, abajo: boolean, menton: number, capucha: boolean) {
  const cols = COLUMNAS
  const celda = u.ancho / cols
  const filas = Math.max(10, Math.round(u.alto / celda))
  const celdaY = u.alto / filas
  const conTela = new Uint8Array(cols * filas)
  for (let f = 0; f < filas; f++)
    for (let c = 0; c < cols; c++) {
      let si = 0
      for (let a = 0; a < 4 && !si; a++) for (let b = 0; b < 4 && !si; b++) if (sil.cubre((c + (a + 0.5) / 4) / cols, (f + (b + 0.5) / 4) / filas)) si = 1
      conTela[f * cols + c] = si
    }
  const hay = (c: number, f: number) => c >= 0 && f >= 0 && c < cols && f < filas && conTela[f * cols + c] === 1
  const V = (cols + 1) * (filas + 1)
  const existe = new Uint8Array(V)
  for (let f = 0; f < filas; f++)
    for (let c = 0; c < cols; c++)
      if (hay(c, f)) {
        existe[f * (cols + 1) + c] = 1
        existe[f * (cols + 1) + c + 1] = 1
        existe[(f + 1) * (cols + 1) + c] = 1
        existe[(f + 1) * (cols + 1) + c + 1] = 1
      }
  // profundidad inicial: cada tramo de cada fila se envuelve como media elipse (la foto es el frente)
  const prof = new Float32Array(V)
  for (let f = 0; f <= filas; f++) {
    let c = 0
    while (c <= cols) {
      if (!existe[f * (cols + 1) + c]) {
        c++
        continue
      }
      const c0 = c
      while (c <= cols && existe[f * (cols + 1) + c]) c++
      const c1 = c - 1
      const hw = ((c1 - c0) / 2) * celda
      const cx = (c0 + c1) / 2
      for (let i = c0; i <= c1; i++) {
        const dx = (i - cx) * celda
        prof[f * (cols + 1) + i] = PROFUNDIDAD(abajo) * Math.sqrt(Math.max(0, hw * hw - dx * dx))
      }
    }
  }
  // cerca de una costura la tela se achica hacia ella: la profundidad nunca pasa de lo que permite la distancia a la
  // costura más cercana (así el borde escalonado de la grilla no hace dientes)
  const costura: number[] = []
  for (let f = 0; f <= filas; f++)
    for (let c = 0; c <= cols; c++) {
      const k = f * (cols + 1) + c
      if (!existe[k]) continue
      const tl = hay(c - 1, f - 1)
      const tr = hay(c, f - 1)
      const bl = hay(c - 1, f)
      const br = hay(c, f)
      if (tl && tr && bl && br) continue
      if (!bl && !br) continue // ruedo, puños: abiertos
      if (!tl && !tr) continue // arriba
      costura.push(c * celda, f * celdaY)
    }
  for (let f = 0; f <= filas; f++)
    for (let c = 0; c <= cols; c++) {
      const k = f * (cols + 1) + c
      if (!existe[k] || !prof[k]) continue
      let d2 = Infinity
      for (let n = 0; n < costura.length; n += 2) {
        const dx = costura[n] - c * celda
        const dy = costura[n + 1] - f * celdaY
        const q = dx * dx + dy * dy
        if (q < d2) d2 = q
      }
      const d = Math.sqrt(d2)
      const r = PROFUNDIDAD(abajo) * Math.sqrt(Math.max(0, 2 * d * 14 - d * d))
      if (d < 14 && r < prof[k]) prof[k] = r
    }
  // suavizar entre filas (donde la manga se junta con el cuerpo no salta)
  for (let pasada = 0; pasada < 4; pasada++) {
    const p2 = prof.slice()
    for (let f = 1; f < filas; f++)
      for (let c = 0; c <= cols; c++) {
        const k = f * (cols + 1) + c
        const ar = k - (cols + 1)
        const ab = k + (cols + 1)
        if (!existe[k] || !existe[ar] || !existe[ab] || prof[k] === 0) continue
        p2[k] = (prof[k] * 2 + prof[ar] + prof[ab]) / 4
      }
    prof.set(p2)
  }

  // borde: cosido (comparten partícula adelante y atrás) salvo las aberturas
  const cuelloMedio = 8 // cm desde el centro: lo de arriba ahí es el cuello
  const adelante = new Int32Array(V).fill(-1)
  const atras = new Int32Array(V).fill(-1)
  const px: number[] = []
  const uv: number[] = []
  const espalda: number[] = []
  const borde: number[] = []
  const nuevo = (x: number, y: number, z: number, uu: number, vv: number, esp: number, b = 0) => {
    px.push(x, y, z)
    uv.push(uu, vv)
    espalda.push(esp)
    borde.push(b)
    return px.length / 3 - 1
  }
  for (let f = 0; f <= filas; f++)
    for (let c = 0; c <= cols; c++) {
      const k = f * (cols + 1) + c
      if (!existe[k]) continue
      const tl = hay(c - 1, f - 1)
      const tr = hay(c, f - 1)
      const bl = hay(c - 1, f)
      const br = hay(c, f)
      const esBorde = !(tl && tr && bl && br)
      // el borde de la grilla es escalonado: cada punto del borde se corre hasta el contorno real de la foto
      let uu = c / cols
      let vv = f / filas
      const costado = esBorde && (tl || bl) !== (tr || br)
      if (esBorde) {
        const paso = costado ? 1 / cols : 1 / filas
        let mejor = Infinity
        let antes = costado ? sil.cubre(uu - 1.2 * paso, vv) : sil.cubre(uu, vv - 1.2 * paso)
        for (let q = 1; q <= 48; q++) {
          const s = (q / 20 - 1.2) * paso
          const ahora = costado ? sil.cubre(uu + s, vv) : sil.cubre(uu, vv + s)
          if (ahora !== antes && Math.abs(s) < Math.abs(mejor)) mejor = s - paso / 40
          antes = ahora
        }
        if (mejor !== Infinity) {
          if (costado) uu = Math.min(1, Math.max(0, uu + mejor))
          else vv = Math.min(1, Math.max(0, vv + mejor))
        }
      }
      const x = (uu - 0.5) * u.ancho
      const y = u.arriba - vv * u.alto
      let cosido = esBorde
      if (esBorde) {
        const bajoVacio = !bl && !br && (tl || tr)
        const arribaVacio = !tl && !tr && (bl || br)
        if (bajoVacio) cosido = false
        if (arribaVacio && (abajo || Math.abs(x) < cuelloMedio)) cosido = false
      }
      const z = cosido ? 0 : Math.max(prof[k], 0.6)
      adelante[k] = nuevo(x, y, z, uu, 1 - vv, 0, cosido && costado ? 1 : 0)
      atras[k] = cosido ? adelante[k] : nuevo(x, y, -z, uu, 1 - vv, 1)
    }
  const N = px.length / 3
  const tris: number[] = []
  for (let f = 0; f < filas; f++)
    for (let c = 0; c < cols; c++) {
      if (!hay(c, f)) continue
      const k = f * (cols + 1) + c
      const k2 = k + cols + 1
      // con capucha, la parte de adelante que queda más arriba del mentón no se dibuja: es la abertura de la cara
      // (se ve la capucha alrededor de la cabeza)
      const cara = capucha && u.arriba - (f + 1) * celdaY > menton
      if (!cara) tris.push(adelante[k], adelante[k2], adelante[k + 1], adelante[k + 1], adelante[k2], adelante[k2 + 1])
      tris.push(atras[k], atras[k + 1], atras[k2], atras[k + 1], atras[k2 + 1], atras[k2])
    }

  // restricciones con el largo de la forma inicial
  const vistas = new Set<number>()
  const ri: number[] = []
  const rl: number[] = []
  const rk: number[] = []
  const horizontal: number[] = []
  const unir = (a: number, b: number, rig: number, hor = false) => {
    if (a < 0 || b < 0 || a === b) return
    const clave = a < b ? a * N + b : b * N + a
    if (vistas.has(clave)) return
    vistas.add(clave)
    if (hor) horizontal.push(ri.length / 2)
    ri.push(a, b)
    rl.push(Math.hypot(px[a * 3] - px[b * 3], px[a * 3 + 1] - px[b * 3 + 1], px[a * 3 + 2] - px[b * 3 + 2]))
    rk.push(rig)
  }
  for (const hoja of [adelante, atras]) {
    const en = (c: number, f: number) => (c < 0 || f < 0 || c > cols || f > filas ? -1 : hoja[f * (cols + 1) + c])
    for (let f = 0; f < filas; f++)
      for (let c = 0; c < cols; c++) {
        if (!hay(c, f)) continue
        unir(en(c, f), en(c + 1, f), 1, true)
        unir(en(c, f + 1), en(c + 1, f + 1), 1, true)
        unir(en(c, f), en(c, f + 1), 1)
        unir(en(c + 1, f), en(c + 1, f + 1), 1)
        unir(en(c, f), en(c + 1, f + 1), 0.6)
        unir(en(c + 1, f), en(c, f + 1), 0.6)
        if (hay(c + 1, f)) unir(en(c, f), en(c + 2, f), 0.12)
        if (hay(c, f + 1)) unir(en(c, f), en(c, f + 2), 0.2)
      }
  }
  // arriba: la cintura del pantalón (y el cuello de lo de arriba) queda en su lugar
  const fijo = new Float32Array(N)
  for (let f = 0; f <= filas; f++)
    for (let c = 0; c <= cols; c++) {
      const k = f * (cols + 1) + c
      if (!existe[k]) continue
      const peso = abajo ? (f <= 1 ? 1 : 0) : f / filas < 0.05 ? 0.35 : 0
      if (peso) {
        fijo[adelante[k]] = peso
        fijo[atras[k]] = peso
      }
    }
  return {
    N,
    pos: Float32Array.from(px),
    uv,
    espalda,
    borde,
    tris,
    RI: Int32Array.from(ri),
    RL: Float32Array.from(rl),
    RK: Float32Array.from(rk),
    horizontal: Int32Array.from(horizontal),
    fijo,
    abajo,
  }
}


/** El color de la prenda se estira hacia el fondo transparente (el alfa queda igual), para las costuras */
function estirarColor(origen: HTMLCanvasElement) {
  const W = origen.width
  const H = origen.height
  const cv = document.createElement('canvas')
  cv.width = W
  cv.height = H
  const cx = cv.getContext('2d', { willReadFrequently: true })!
  cx.drawImage(origen, 0, 0)
  const datos = cx.getImageData(0, 0, W, H)
  const d = datos.data
  const de = new Int32Array(W * H).fill(-1)
  let cola: number[] = []
  for (let i = 0; i < W * H; i++)
    if (d[i * 4 + 3] > 200) {
      de[i] = i
      cola.push(i)
    }
  while (cola.length) {
    const sig: number[] = []
    for (const i of cola) {
      const x = i % W
      const vecinos = [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]
      for (const n of vecinos) {
        if (n < 0 || n >= W * H || de[n] >= 0) continue
        de[n] = de[i]
        sig.push(n)
      }
    }
    cola = sig
  }
  for (let i = 0; i < W * H; i++)
    if (d[i * 4 + 3] <= 200 && de[i] >= 0) {
      const o = de[i] * 4
      d[i * 4] = d[o]
      d[i * 4 + 1] = d[o + 1]
      d[i * 4 + 2] = d[o + 2]
    }
  cx.putImageData(datos, 0, 0)
  return cv
}

// ---------------------------------------------------------------- escena

export function crearProbador(caja: HTMLElement, op: Opciones = {}): Probador {
  const lienzo = document.createElement('canvas')
  lienzo.className = 'probador-lienzo'
  caja.appendChild(lienzo)
  const render = new THREE.WebGLRenderer({ canvas: lienzo, alpha: true, antialias: true })
  render.setClearColor(0x000000, 0)
  render.outputColorSpace = THREE.SRGBColorSpace
  const escena = new THREE.Scene()
  escena.add(new THREE.HemisphereLight(0xffffff, 0xb9b2a6, 1.5))
  const clave = new THREE.DirectionalLight(0xfff6ea, 2.1)
  clave.position.set(-70, 220, 160)
  escena.add(clave)
  const relleno = new THREE.DirectionalLight(0xe9efff, 0.6)
  relleno.position.set(140, 90, 40)
  escena.add(relleno)
  const contra = new THREE.DirectionalLight(0xffffff, 0.8)
  contra.position.set(0, 120, -200)
  escena.add(contra)

  // sombra en el piso: un círculo con degradé
  const cv = document.createElement('canvas')
  cv.width = cv.height = 128
  const cx = cv.getContext('2d')!
  const gr = cx.createRadialGradient(64, 64, 4, 64, 64, 64)
  gr.addColorStop(0, 'rgba(0,0,0,0.32)')
  gr.addColorStop(1, 'rgba(0,0,0,0)')
  cx.fillStyle = gr
  cx.fillRect(0, 0, 128, 128)
  const texSombra = new THREE.CanvasTexture(cv)
  const sombra = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: texSombra, transparent: true, depthWrite: false }))
  sombra.rotation.x = -Math.PI / 2
  sombra.position.y = 0.05
  escena.add(sombra)

  const matCuerpo = new THREE.MeshStandardMaterial({ color: 0xe4ded4, roughness: 0.82, metalness: 0 })
  const camara = new THREE.PerspectiveCamera(24, 1, 5, 2000)
  const controles = new OrbitControls(camara, lienzo)
  controles.enableDamping = true
  controles.enablePan = false
  controles.minAzimuthAngle = -1.2
  controles.maxAzimuthAngle = 1.2
  controles.minPolarAngle = 1.15
  controles.maxPolarAngle = 1.75
  controles.rotateSpeed = 0.6
  const tactil = window.matchMedia?.('(pointer: coarse)').matches ?? false
  if (tactil) {
    controles.enableZoom = false
    controles.minPolarAngle = controles.maxPolarAngle = Math.PI / 2 - 0.08
  }
  // en el celular: deslizar de costado gira; de arriba abajo sigue moviendo la página
  lienzo.style.touchAction = 'pan-y'

  let cuerpo: Cuerpo = { ...CUERPO_INICIAL }
  let prenda: PrendaProbador | null = null
  let talle = 1
  let ajuste = false
  let k = armarCuerpo(cuerpo, 12)
  let maniqui = mallaCuerpo(k, matCuerpo)
  escena.add(maniqui)
  let tela: ReturnType<typeof armarTela> | null = null
  let malla: THREE.Mesh | null = null
  let prev = new Float32Array(0)
  let tension = new Float32Array(0)
  let atrTension: THREE.BufferAttribute | null = null
  let atrPos: THREE.BufferAttribute | null = null
  const siluetas = new Map<string, Promise<Silueta>>()
  let textura: THREE.Texture | null = null
  let texturaDe = ''
  let pedido = 0
  let vivo = true
  let simularHasta = 0

  const matTela = new THREE.ShaderMaterial({
    uniforms: { mapa: { value: null }, ajuste: { value: 0 } },
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute float espalda;
      attribute float tension;
      attribute float borde;
      varying vec2 vUv;
      varying vec3 vN;
      varying float vEsp;
      varying float vT;
      varying float vB;
      void main() {
        vUv = uv;
        vB = borde;
        vN = normalize(normal);
        vEsp = espalda;
        vT = tension;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D mapa;
      uniform float ajuste;
      varying vec2 vUv;
      varying vec3 vN;
      varying float vEsp;
      varying float vT;
      varying float vB;
      void main() {
        vec4 t = texture2D(mapa, vUv);
        // en las costuras no se recorta (el color se estiró hacia afuera): así no quedan rendijas al costado
        if (t.a < 0.5 && vB < 0.6) discard;
        vec3 n = normalize(vN);
        if (!gl_FrontFacing) n = -n;
        vec3 l1 = normalize(vec3(-0.3, 0.75, 0.6));
        vec3 l2 = normalize(vec3(0.8, 0.4, 0.3));
        float luz = 0.5 + 0.48 * max(dot(n, l1), 0.0) + 0.14 * max(dot(n, l2), 0.0) + 0.08 * (n.y * 0.5 + 0.5);
        luz = luz / 0.97;
        vec3 col = t.rgb * luz * (1.0 - 0.14 * vEsp);
        if (ajuste > 0.5) {
          vec3 calor = mix(vec3(0.25, 0.72, 0.48), vec3(1.0, 0.78, 0.2), smoothstep(0.015, 0.05, vT));
          calor = mix(calor, vec3(0.93, 0.22, 0.16), smoothstep(0.05, 0.1, vT));
          col = mix(col, calor * (0.45 + 0.55 * luz), 0.32 + 0.4 * smoothstep(0.015, 0.08, vT));
        }
        gl_FragColor = vec4(col, 1.0);
      }`,
  })

  // ---- cámara ----
  let ancho = 1
  let alto = 1
  const encuadrar = (inicio = false) => {
    ancho = Math.max(1, caja.clientWidth)
    alto = Math.max(1, caja.clientHeight)
    render.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
    render.setSize(ancho, alto, false)
    camara.aspect = ancho / alto
    const H = cuerpo.altura
    const visible = Math.max(H * 1.08, (70 / camara.aspect) * 1.1)
    const dist = visible / 2 / Math.tan((camara.fov * Math.PI) / 360)
    controles.target.set(0, H * 0.51, 0)
    controles.minDistance = dist * 0.45
    controles.maxDistance = dist * 1.15
    if (inicio) {
      camara.position.set(dist * Math.sin(0.28), H * 0.56, dist * Math.cos(0.28))
    } else {
      const d = camara.position.clone().sub(controles.target)
      d.setLength(Math.min(Math.max(d.length(), dist * 0.45), dist * 1.15))
      camara.position.copy(controles.target).add(d)
    }
    camara.updateProjectionMatrix()
    controles.update()
    dibujar()
  }

  // ---- choques con el cuerpo ----
  const M = 0.7 // grosor de la tela
  // al vestir, el cuerpo crece de a poco adentro de la prenda (así nada arranca atravesado)
  let crece = 1
  const choque = (pos: Float32Array, pv: Float32Array, i: number) => {
    const g = 0.3 + 0.7 * crece
    const j = i * 3
    let x = pos[j]
    let y = pos[j + 1]
    let z = pos[j + 2]
    let toco = false
    // torso
    if (y > k.torso[0].y && y < 0.815 * k.H) {
      const r = k.enTorso(y)
      const a = r.a * g + M
      const b = r.b * g + M
      const dz = z - r.cz
      const q = (x / a) ** 2 + (dz / b) ** 2
      if (q < 1) {
        if (q < 1e-6) z = r.cz + b
        else {
          const s = 1 / Math.sqrt(q)
          x *= s
          z = r.cz + dz * s
        }
        toco = true
      }
    }
    // piernas
    if (y < k.pierna[0].y) {
      const p = k.enPierna(y)
      for (const l of [-1, 1]) {
        const dx = x - l * p.x
        const rr = p.r * g + M
        const q = (dx / rr) ** 2 + (z / (rr * 0.94)) ** 2
        if (q < 1) {
          const s = 1 / Math.sqrt(Math.max(q, 1e-6))
          x = l * p.x + dx * s
          z *= s
          toco = true
        }
      }
    }
    // hombros, brazos, cuello
    for (const c of k.capsulas) {
      const abx = c.b.x - c.a.x
      const aby = c.b.y - c.a.y
      const abz = c.b.z - c.a.z
      const l2 = abx * abx + aby * aby + abz * abz
      let t = ((x - c.a.x) * abx + (y - c.a.y) * aby + (z - c.a.z) * abz) / l2
      t = t < 0 ? 0 : t > 1 ? 1 : t
      const qx = c.a.x + abx * t
      const qy = c.a.y + aby * t
      const qz = c.a.z + abz * t
      const r = (c.ra + (c.rb - c.ra) * t) * g + M
      const dx = x - qx
      const dy = y - qy
      const dz = z - qz
      const d2 = dx * dx + dy * dy + dz * dz
      if (d2 < r * r) {
        const d = Math.sqrt(d2) || 1e-6
        x = qx + (dx / d) * r
        y = qy + (dy / d) * r
        z = qz + (dz / d) * r
        toco = true
      }
    }
    for (const el of k.elipsoides) {
      const rx = el.r.x * g + M
      const ry = el.r.y * g + M
      const rz = el.r.z * g + M
      const dx = (x - el.c.x) / rx
      const dy = (y - el.c.y) / ry
      const dz = (z - el.c.z) / rz
      const q = dx * dx + dy * dy + dz * dz
      if (q < 1) {
        const s = 1 / Math.sqrt(Math.max(q, 1e-6))
        x = el.c.x + dx * s * rx
        y = el.c.y + dy * s * ry
        z = el.c.z + dz * s * rz
        toco = true
      }
    }
    if (y < 0.3) {
      y = 0.3
      toco = true
    }
    if (toco) {
      // roce: frena el deslizamiento sobre el cuerpo
      pv[j] += (x - pv[j]) * 0.45
      pv[j + 1] += (y - pv[j + 1]) * 0.45
      pv[j + 2] += (z - pv[j + 2]) * 0.45
      pos[j] = x
      pos[j + 1] = y
      pos[j + 2] = z
    }
  }

  let fijoY = new Float32Array(0)
  let fijoX = new Float32Array(0)
  const GRAVEDAD = -620
  const AMORT = 0.986
  const SUB = 3
  const ITER = 6
  const paso = (h: number) => {
    if (!tela) return
    const { pos, N, RI, RL, RK, fijo } = tela
    const h2 = h * h
    crece = Math.min(1, crece + 1 / 120)
    for (let i = 0; i < N; i++) {
      const j = i * 3
      const x = pos[j]
      const y = pos[j + 1]
      const z = pos[j + 2]
      pos[j] = x + (x - prev[j]) * AMORT
      pos[j + 1] = y + (y - prev[j + 1]) * AMORT + GRAVEDAD * h2
      pos[j + 2] = z + (z - prev[j + 2]) * AMORT
      prev[j] = x
      prev[j + 1] = y
      prev[j + 2] = z
    }
    const R = RL.length
    for (let it = 0; it < ITER; it++) {
      // una vuelta para cada lado, así la tela no se corre hacia un costado
      const ida = (it & 1) === 0
      for (let n = 0; n < R; n++) {
        const r = ida ? n : R - 1 - n
        const a = RI[r * 2] * 3
        const b = RI[r * 2 + 1] * 3
        const dx = pos[b] - pos[a]
        const dy = pos[b + 1] - pos[a + 1]
        const dz = pos[b + 2] - pos[a + 2]
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6
        const c = ((d - RL[r]) / d) * 0.5 * RK[r]
        pos[a] += dx * c
        pos[a + 1] += dy * c
        pos[a + 2] += dz * c
        pos[b] -= dx * c
        pos[b + 1] -= dy * c
        pos[b + 2] -= dz * c
      }
      for (let i = 0; i < N; i++) {
        if (fijo[i]) {
          pos[i * 3] += (fijoX[i] - pos[i * 3]) * fijo[i]
          pos[i * 3 + 1] += (fijoY[i] - pos[i * 3 + 1]) * fijo[i]
        }
        choque(pos, prev, i)
      }
    }
  }

  const medirTension = () => {
    if (!tela || !atrTension) return
    const { pos, RI, RL, horizontal } = tela
    tension.fill(0)
    for (let n = 0; n < horizontal.length; n++) {
      const r = horizontal[n]
      const a = RI[r * 2]
      const b = RI[r * 2 + 1]
      const d = Math.hypot(pos[b * 3] - pos[a * 3], pos[b * 3 + 1] - pos[a * 3 + 1], pos[b * 3 + 2] - pos[a * 3 + 2])
      const s = Math.max(0, d / RL[r] - 1)
      if (s > tension[a]) tension[a] = s
      if (s > tension[b]) tension[b] = s
    }
    atrTension.needsUpdate = true
  }

  // ---- vestir ----
  const cargar = (src: string) => {
    let p = siluetas.get(src)
    if (!p) {
      p = new Promise<Silueta>((ok, mal) => {
        const img = new Image()
        img.crossOrigin = 'anonymous'
        img.onload = () => {
          try {
            ok(silueta(img))
          } catch (e) {
            mal(e)
          }
        }
        img.onerror = mal
        img.src = src
      })
      siluetas.set(src, p)
    }
    return p
  }

  const armar = async () => {
    const n = ++pedido
    if (!prenda) return
    const p = prenda
    let sil: Silueta
    try {
      sil = await cargar(p.src)
    } catch {
      if (n === pedido) op.alError?.()
      return
    }
    if (n !== pedido || !vivo) return
    const angulo = anguloBrazos(sil, p, cuerpo)
    // maniquí nuevo (las medidas o los brazos pueden haber cambiado)
    escena.remove(maniqui)
    maniqui.traverse((o) => (o as THREE.Mesh).geometry?.dispose())
    k = armarCuerpo(cuerpo, angulo)
    maniqui = mallaCuerpo(k, matCuerpo)
    escena.add(maniqui)
    sombra.scale.set(k.hombro * 3.4, k.hombro * 2.6, 1)
    op.alMedir?.(medir(sil, p, cuerpo, angulo))

    // la prenda
    if (malla) {
      escena.remove(malla)
      malla.geometry.dispose()
    }
    const ub = ubicar(sil, p, k, talle)
    tela = armarTela(sil, ub, p.abajo, 0.87 * k.H, !p.abajo && ub.arriba > 0.805 * k.H + 5.6 * k.e + 13 * k.e)
    crece = 0
    prev = tela.pos.slice()
    fijoY = new Float32Array(tela.N)
    fijoX = new Float32Array(tela.N)
    for (let i = 0; i < tela.N; i++) {
      fijoX[i] = tela.pos[i * 3]
      fijoY[i] = tela.pos[i * 3 + 1]
    }
    tension = new Float32Array(tela.N)
    if (texturaDe !== p.src) {
      textura?.dispose()
      textura = new THREE.CanvasTexture(estirarColor(sil.tex))
      textura.anisotropy = 4
      texturaDe = p.src
      matTela.uniforms.mapa.value = textura
    }
    const geo = new THREE.BufferGeometry()
    atrPos = new THREE.BufferAttribute(tela.pos, 3)
    atrPos.setUsage(THREE.DynamicDrawUsage)
    geo.setAttribute('position', atrPos)
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(tela.uv, 2))
    geo.setAttribute('espalda', new THREE.Float32BufferAttribute(tela.espalda, 1))
    geo.setAttribute('borde', new THREE.Float32BufferAttribute(tela.borde, 1))
    atrTension = new THREE.BufferAttribute(tension, 1)
    atrTension.setUsage(THREE.DynamicDrawUsage)
    geo.setAttribute('tension', atrTension)
    geo.setIndex(tela.tris)
    malla = new THREE.Mesh(geo, matTela)
    malla.frustumCulled = false
    escena.add(malla)
    // que se acomode un poco antes de mostrarla; el resto cae a la vista
    for (let i = 0; i < 40; i++) paso(1 / 180)
    encuadrar(false)
    simularHasta = performance.now() + 4500
    arrancar()
    op.lista?.()
  }

  // ---- bucle ----
  let cuadro = 0
  let visible = true
  const dibujar = () => {
    if (malla && tela) {
      atrPos!.needsUpdate = true
      malla.geometry.computeVertexNormals()
      if (ajuste) medirTension()
    }
    render.render(escena, camara)
  }
  const bucle = () => {
    cuadro = 0
    if (!visible || document.hidden) return
    const ahora = performance.now()
    const moviendo = controles.update()
    if (ahora < simularHasta) for (let s = 0; s < SUB; s++) paso(1 / 180)
    dibujar()
    if (ahora < simularHasta || moviendo) cuadro = requestAnimationFrame(bucle)
  }
  const arrancar = () => {
    if (!cuadro && visible && !document.hidden) cuadro = requestAnimationFrame(bucle)
  }
  controles.addEventListener('change', arrancar)
  controles.addEventListener('start', () => {
    // al girar, la tela sigue viva un rato (se ve cómo se mueve)
    simularHasta = Math.max(simularHasta, performance.now() + 1500)
    arrancar()
  })
  const io = new IntersectionObserver((es) => {
    visible = es.some((e) => e.isIntersecting)
    if (visible) arrancar()
  })
  io.observe(caja)
  const ro = new ResizeObserver(() => encuadrar(false))
  ro.observe(caja)
  const alVisibilidad = () => arrancar()
  document.addEventListener('visibilitychange', alVisibilidad)
  encuadrar(true)

  return {
    vestir(p, t) {
      prenda = p
      talle = t
      armar()
    },
    medidas(c) {
      const cambioAltura = c.altura !== cuerpo.altura
      cuerpo = { ...c }
      if (cambioAltura) encuadrar(false)
      if (prenda) armar()
      else {
        escena.remove(maniqui)
        k = armarCuerpo(cuerpo, 12)
        maniqui = mallaCuerpo(k, matCuerpo)
        escena.add(maniqui)
        dibujar()
      }
    },
    verAjuste(si) {
      ajuste = si
      matTela.uniforms.ajuste.value = si ? 1 : 0
      dibujar()
    },
    destruir() {
      vivo = false
      cancelAnimationFrame(cuadro)
      io.disconnect()
      ro.disconnect()
      document.removeEventListener('visibilitychange', alVisibilidad)
      controles.dispose()
      escena.traverse((o) => {
        const m = o as THREE.Mesh
        m.geometry?.dispose()
      })
      matCuerpo.dispose()
      matTela.dispose()
      textura?.dispose()
      texSombra.dispose()
      render.dispose()
      render.forceContextLoss()
      lienzo.remove()
    },
  }
}
