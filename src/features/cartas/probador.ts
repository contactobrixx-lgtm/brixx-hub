import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

/**
 * Probador: un maniquí hecho a la medida del cliente (altura, pecho, cintura y cadera) y la prenda elegida, en el talle
 * elegido, puesta encima. La prenda es su modelo 3D (el mismo de "Ver en 3D", hecho en Meshy):
 * - Tamaño real: la `medida` del producto es el largo del talle M; cada talle suma o resta 5,5% de ancho y 2,5% de largo.
 * - Se apoya en el cuerpo: la costura del hombro va sobre el hombro (el pantalón, la pretina en la cintura) y cada parte
 *   de la prenda se corre hacia afuera lo justo para no atravesar el cuerpo, conservando su forma y sus detalles
 *   (bolsillos, solapas, costuras): una prenda grande queda suelta, una chica queda pegada al cuerpo.
 * - El maniquí son anillos elípticos por altura (proporciones de un cuerpo promedio escaladas con las medidas), piernas
 *   y brazos como cápsulas; los brazos se abren lo que piden las mangas del modelo.
 * - `medir` corta el modelo en el pecho, la cintura y la cadera y compara su contorno con el del cuerpo (holgura en cm)
 *   para cada talle y recomienda uno; es una estimación por el modelo, no la tabla de talles del fabricante.
 */

export type Cuerpo = { altura: number; pecho: number; cintura: number; cadera: number }
export type PrendaProbador = { modelo: string; medida: number; abajo: boolean; abrigo: boolean }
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
  /** Está bajando el modelo de la prenda */
  cargando?: () => void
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

// ---------------------------------------------------------------- contorno del cuerpo

/** Contorno del cuerpo a la altura y (torso o, más abajo, las dos piernas juntas) */
function contornoCuerpo(k: CuerpoArmado, y: number) {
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
  return perimetroCasco(pts)
}

/** Perímetro de la envolvente convexa (cadena monótona) de puntos [x, z] */
function perimetroCasco(pts: [number, number][]) {
  if (pts.length < 3) return 0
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

// ---------------------------------------------------------------- la prenda: su modelo 3D

type Modelo = {
  /** cm: x centrado, y de 0 (ruedo) al alto, z centrado */
  pos: Float32Array
  uv: Float32Array | null
  indice: Uint32Array
  grupos: [number, number][]
  materiales: THREE.Material[]
  /** el vértice que representa a los que están en el mismo lugar (las costuras de la textura): normales sin cortes */
  rep: Uint32Array
  ancho: number
  alto: number
  /** de adelante a atrás es mucho más angosto que de costado (Meshy lo hizo casi plano, desde la foto de frente) */
  plano: boolean
  /** vista de frente: u de izquierda a derecha y v de arriba abajo (0..1) */
  cubre: (u: number, v: number) => boolean
}
type Silueta = Pick<Modelo, 'ancho' | 'alto' | 'cubre'>

const cargador = new GLTFLoader()

async function cargarModelo(url: string): Promise<Modelo> {
  const gltf = await cargador.loadAsync(url)
  gltf.scene.updateMatrixWorld(true)
  const mallas: THREE.Mesh[] = []
  gltf.scene.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) mallas.push(o as THREE.Mesh)
  })
  if (!mallas.length) throw new Error('El modelo no tiene mallas')
  let nv = 0
  let ni = 0
  for (const m of mallas) {
    const P = m.geometry.attributes.position
    nv += P.count
    ni += m.geometry.index ? m.geometry.index.count : P.count
  }
  const pos = new Float32Array(nv * 3)
  const conUv = mallas.every((m) => m.geometry.attributes.uv)
  const uv = conUv ? new Float32Array(nv * 2) : null
  const indice = new Uint32Array(ni)
  const grupos: [number, number][] = []
  const materiales: THREE.Material[] = []
  const v = new THREE.Vector3()
  let ov = 0
  let oi = 0
  for (const m of mallas) {
    const g = m.geometry
    const P = g.attributes.position
    const U = g.attributes.uv
    // a float: los modelos vienen cuantizados (enteros normalizados) y se los va a deformar
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld)
      const j = (ov + i) * 3
      pos[j] = v.x * 100
      pos[j + 1] = v.y * 100
      pos[j + 2] = v.z * 100
      if (uv && U) {
        uv[(ov + i) * 2] = U.getX(i)
        uv[(ov + i) * 2 + 1] = U.getY(i)
      }
    }
    const cuenta = g.index ? g.index.count : P.count
    for (let i = 0; i < cuenta; i++) indice[oi + i] = ov + (g.index ? g.index.getX(i) : i)
    grupos.push([oi, cuenta])
    const mat = (Array.isArray(m.material) ? m.material[0] : m.material).clone()
    mat.side = THREE.DoubleSide
    // "Ver ajuste": un color por vértice (rgb + cuánto) que se mezcla con la tela (multiplicar no se ve en telas oscuras)
    mat.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 tinte;\nvarying vec4 vTinte;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTinte = tinte;')
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec4 vTinte;')
        .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vTinte.rgb, vTinte.a);')
    }
    materiales.push(mat)
    ov += P.count
    oi += cuenta
  }
  // centrado: x y z al medio, el ruedo en y = 0
  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < nv; i++)
    for (let c = 0; c < 3; c++) {
      const x = pos[i * 3 + c]
      if (x < min[c]) min[c] = x
      if (x > max[c]) max[c] = x
    }
  const corr = [(min[0] + max[0]) / 2, min[1], (min[2] + max[2]) / 2]
  for (let i = 0; i < nv; i++) for (let c = 0; c < 3; c++) pos[i * 3 + c] -= corr[c]
  const ancho = max[0] - min[0]
  const alto = max[1] - min[1]

  // vértices repetidos (mismo lugar, otra coordenada de textura)
  const rep = new Uint32Array(nv)
  const vistos = new Map<string, number>()
  for (let i = 0; i < nv; i++) {
    const clave = `${Math.round(pos[i * 3] * 1000)},${Math.round(pos[i * 3 + 1] * 1000)},${Math.round(pos[i * 3 + 2] * 1000)}`
    const r = vistos.get(clave)
    if (r === undefined) {
      vistos.set(clave, i)
      rep[i] = i
    } else rep[i] = r
  }

  // la silueta de frente, en una grilla: se pinta cada triángulo y se cierran los huecos chicos
  const C = 140
  const R = Math.min(420, Math.ceil((C * alto) / ancho))
  let grilla = new Uint8Array(C * R)
  const marcar = (x: number, y: number) => {
    const c = Math.min(C - 1, Math.max(0, Math.floor(((x + ancho / 2) / ancho) * C)))
    const r = Math.min(R - 1, Math.max(0, Math.floor(((alto - y) / alto) * R)))
    grilla[r * C + c] = 1
  }
  const celda = ancho / C
  for (let t = 0; t < ni; t += 3) {
    const a = indice[t] * 3
    const b = indice[t + 1] * 3
    const c = indice[t + 2] * 3
    const lado = Math.max(Math.hypot(pos[a] - pos[b], pos[a + 1] - pos[b + 1]), Math.hypot(pos[a] - pos[c], pos[a + 1] - pos[c + 1]), Math.hypot(pos[b] - pos[c], pos[b + 1] - pos[c + 1]))
    const n = Math.max(1, Math.ceil(lado / celda))
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= n - i; j++) {
        const wa = i / n
        const wb = j / n
        const wc = 1 - wa - wb
        marcar(pos[a] * wa + pos[b] * wb + pos[c] * wc, pos[a + 1] * wa + pos[b + 1] * wb + pos[c + 1] * wc)
      }
  }
  const pasar = (dilatar: boolean) => {
    const sal = new Uint8Array(C * R)
    for (let r = 0; r < R; r++)
      for (let c = 0; c < C; c++) {
        let v = dilatar ? 0 : 1
        for (let dr = -1; dr <= 1; dr++)
          for (let dc = -1; dc <= 1; dc++) {
            const rr = r + dr
            const cc = c + dc
            const x = rr < 0 || rr >= R || cc < 0 || cc >= C ? 0 : grilla[rr * C + cc]
            if (dilatar ? x : !x) v = dilatar ? 1 : 0
          }
        sal[r * C + c] = v
      }
    grilla = sal
  }
  pasar(true)
  pasar(false)
  const cubre = (u: number, vv: number) => {
    if (u < 0 || u >= 1 || vv < 0 || vv >= 1) return false
    return grilla[Math.floor(vv * R) * C + Math.floor(u * C)] === 1
  }
  const plano = max[2] - min[2] < 0.35 * ancho
  return { pos, uv, indice, grupos, materiales, rep, ancho, alto, plano, cubre }
}

type Ubicacion = { arriba: number; ancho: number; alto: number }

/** Dónde va la prenda en ese talle: arriba de todo (cm) y su tamaño */
function ubicar(sil: Silueta, p: PrendaProbador, k: CuerpoArmado, talle: number): Ubicacion {
  const alto = p.medida * largoTalle(talle)
  const ancho = alto * (sil.ancho / sil.alto) * anchoTalle(talle)
  if (p.abajo) return { arriba: 0.598 * k.H, ancho, alto }
  // la costura del hombro de la prenda (el borde de arriba a la altura del hombro del cuerpo) va apoyada sobre el
  // hombro; así una capucha queda arriba y atrás, y un hombro caído baja por el brazo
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

// ---------------------------------------------------------------- medir

const RANGOS: Record<string, [number, number]> = {
  pecho: [6, 20],
  pechoAbrigo: [10, 30],
  cintura: [4, 26],
  cadera: [4, 26],
  cinturaPantalon: [0, 10],
  caderaPantalon: [4, 18],
}
const estadoDe = (h: number, [min, max]: [number, number]): EstadoZona => (h < 0 ? 'ajustado' : h < min ? 'justo' : h <= max ? 'bien' : 'holgado')
/** La tela tiene grosor: el contorno de afuera del modelo es más grande que el de adentro (en un abrigo con volumen,
 * como un inflable, bastante más) */
const GROSOR = (m: Modelo, abrigo: boolean) => 2 * Math.PI * (abrigo && !m.plano ? 1.2 : 0.5)

/** Contorno de la prenda (modelo, cm) a la altura y, en el tramo de x0 a x1 */
function contornoPrenda(m: Modelo, y: number, x0: number, x1: number) {
  const pts: [number, number][] = []
  const banda = Math.max(0.6, m.alto / 200)
  for (let i = 0; i < m.pos.length; i += 3) {
    const x = m.pos[i]
    if (Math.abs(m.pos[i + 1] - y) < banda && x >= x0 && x <= x1) pts.push([x, m.pos[i + 2]])
  }
  return perimetroCasco(pts)
}

/** Altura (cm del cuerpo) de cada zona que se mide */
function zonasDe(p: PrendaProbador, H: number) {
  return p.abajo
    ? [
        { zona: 'Cintura', y: -1, rango: RANGOS.cinturaPantalon },
        { zona: 'Cadera', y: 0.52 * H, rango: RANGOS.caderaPantalon },
      ]
    : [
        { zona: 'Pecho', y: 0.72 * H, rango: p.abrigo ? RANGOS.pechoAbrigo : RANGOS.pecho },
        { zona: 'Cintura', y: 0.61 * H, rango: RANGOS.cintura },
        { zona: 'Cadera', y: 0.52 * H, rango: RANGOS.cadera },
      ]
}

function medir(m: Modelo, p: PrendaProbador, c: Cuerpo, angulo: number): Ajuste & { alturas: number[][] } {
  const k = armarCuerpo(c, angulo)
  const H = c.altura
  const zonas = zonasDe(p, H)
  const porTalle: Zona[][] = []
  const alturas: number[][] = []
  const largo: string[] = []
  for (let t = 0; t < TALLES.length; t++) {
    const u = ubicar(m, p, k, t)
    const lista: Zona[] = []
    const ys: number[] = []
    for (const z of zonas) {
      // en el pantalón, la cintura es la pretina (arriba de todo de la prenda)
      const y = z.y < 0 ? u.arriba - 0.03 * u.alto : z.y
      const vv = (u.arriba - y) / u.alto
      // el ruedo (elástico, puño) no cuenta: la zona tiene que caer en la prenda
      if (vv < 0.02 || vv > (p.abajo ? 0.97 : 0.88)) continue
      // el tramo de prenda que pasa por el centro, en esa altura
      const N = 240
      let i0 = N / 2
      let i1 = N / 2
      if (!m.cubre(0.5, vv)) continue
      while (i0 > 0 && m.cubre((i0 - 1) / N, vv)) i0--
      while (i1 < N && m.cubre((i1 + 1) / N, vv)) i1++
      const escala = u.ancho / m.ancho
      const mx0 = (i0 / N - 0.5) * m.ancho
      const mx1 = (i1 / N - 0.5) * m.ancho
      // un modelo casi plano es como la prenda extendida sobre la mesa: el contorno es dos veces el ancho
      const casco = contornoPrenda(m, m.alto * (1 - vv), mx0, mx1)
      const tela = Math.max(casco, m.plano ? 2 * (mx1 - mx0) : 0) * escala - GROSOR(m, p.abrigo)
      if (tela <= 0) continue
      // el cuerpo sin los brazos: la parte del cuerpo de la prenda envuelve el torso; los brazos van en las mangas
      const cuerpo = contornoCuerpo(k, y)
      const holgura = Math.round(tela - cuerpo)
      lista.push({ zona: z.zona, holgura, estado: estadoDe(holgura, z.rango) })
      ys.push(y)
    }
    porTalle.push(lista)
    alturas.push(ys)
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
  return { porTalle, largo, recomendado, alturas }
}

// ---------------------------------------------------------------- ponerse la prenda

/** Superficie del cuerpo en (x, y): hasta dónde llega adelante y atrás (torso, piernas y, en lo de arriba, brazos) */
function superficie(k: CuerpoArmado, x: number, y: number, pantalon: boolean): [number, number] | null {
  let f = -Infinity
  let b = Infinity
  const top = k.torso[k.torso.length - 1].y
  if (y >= k.torso[0].y && y <= top) {
    const r = k.enTorso(y)
    if (Math.abs(x) < r.a) {
      const d = r.b * Math.sqrt(1 - (x / r.a) ** 2)
      f = r.cz + d
      b = r.cz - d
    }
  }
  if (y < k.pierna[0].y) {
    const p = k.enPierna(y)
    for (const l of [-1, 1]) {
      const dx = x - l * p.x
      if (Math.abs(dx) < p.r) {
        const d = 0.94 * p.r * Math.sqrt(1 - (dx / p.r) ** 2)
        f = Math.max(f, d)
        b = Math.min(b, -d)
      }
    }
  }
  if (!pantalon)
    for (const br of k.brazos)
      for (let i = 0; i < br.puntos.length - 1; i++) {
        const p = br.puntos[i]
        const q = br.puntos[i + 1]
        if ((y - p.y) * (y - q.y) > 0) continue
        const t = (y - p.y) / (q.y - p.y || 1)
        const cx = p.x + (q.x - p.x) * t
        const cz = p.z + (q.z - p.z) * t
        const r = br.radios[i] + (br.radios[i + 1] - br.radios[i]) * t
        const dx = x - cx
        if (Math.abs(dx) < r) {
          const d = Math.sqrt(r * r - dx * dx)
          f = Math.max(f, cz + d)
          b = Math.min(b, cz - d)
        }
      }
  return f > b ? [f, b] : null
}

const HOLGURA_MIN = 0.6 // cm entre el cuerpo y la tela

/**
 * Lleva el modelo a su lugar en el cuerpo y lo separa del cuerpo lo justo: se mide, en una grilla de frente, cuánto
 * se mete adentro del cuerpo la cara de adentro de la prenda (adelante y atrás por separado), se suaviza y se corre
 * toda esa parte (las dos caras juntas, así conserva su forma); lo que todavía queda adentro se empuja a la superficie.
 */
function ponerPrenda(m: Modelo, ub: Ubicacion, k: CuerpoArmado, abajo: boolean) {
  const sx = ub.ancho / m.ancho
  const sy = ub.alto / m.alto
  const n = m.pos.length / 3
  const out = new Float32Array(m.pos.length)
  // de adelante a atrás: el centro de la prenda a la altura del pecho (o la cadera) va en el centro del cuerpo
  const yRef = abajo ? 0.52 * k.H : 0.7 * k.H
  const yRefM = m.alto - (ub.arriba - yRef) / sy
  let zmin = Infinity
  let zmax = -Infinity
  for (let i = 0; i < n; i++) {
    const j = i * 3
    if (Math.abs(m.pos[j + 1] - yRefM) < 2 && Math.abs(m.pos[j]) < m.ancho * 0.12) {
      zmin = Math.min(zmin, m.pos[j + 2])
      zmax = Math.max(zmax, m.pos[j + 2])
    }
  }
  const zc = Number.isFinite(zmin) ? (zmin + zmax) / 2 : 0
  const cz = k.enTorso(Math.max(yRef, k.torso[0].y)).cz
  let x0 = Infinity
  let x1 = -Infinity
  let y0 = Infinity
  let y1 = -Infinity
  for (let i = 0; i < n; i++) {
    const j = i * 3
    const x = m.pos[j] * sx
    const y = ub.arriba - (m.alto - m.pos[j + 1]) * sy
    out[j] = x
    out[j + 1] = y
    out[j + 2] = (m.pos[j + 2] - zc) * sx + cz
    if (x < x0) x0 = x
    if (x > x1) x1 = x
    if (y < y0) y0 = y
    if (y > y1) y1 = y
  }

  // la grilla de frente
  const T = 2.5
  const C = Math.ceil((x1 - x0) / T) + 1
  const R = Math.ceil((y1 - y0) / T) + 1
  const celdaDe = (x: number, y: number) => Math.min(R - 1, Math.floor((y - y0) / T)) * C + Math.min(C - 1, Math.floor((x - x0) / T))
  const medio = (x: number, y: number) => {
    const s = superficie(k, x, y, abajo)
    if (s) return (s[0] + s[1]) / 2
    return y >= k.torso[0].y ? k.enTorso(Math.min(y, k.torso[k.torso.length - 1].y)).cz : 0
  }
  const adentroF = new Float32Array(C * R).fill(Infinity)
  const adentroB = new Float32Array(C * R).fill(-Infinity)
  const lado = new Float32Array(n) // + adelante, − atrás, con lo cerca que está del medio (para no abrir las costuras)
  for (let i = 0; i < n; i++) {
    const j = i * 3
    const x = out[j]
    const y = out[j + 1]
    const z = out[j + 2]
    const md = medio(x, y)
    lado[i] = Math.max(-1, Math.min(1, (z - md) / 1.5))
    const c = celdaDe(x, y)
    if (z >= md) adentroF[c] = Math.min(adentroF[c], z)
    else adentroB[c] = Math.max(adentroB[c], z)
  }
  // suavizado con pesos (las celdas sin dato no cuentan), de a filas y columnas
  const suavizar = (val: Float32Array, peso: Float32Array, radio: number, pasadas: number) => {
    let v = val
    let p = peso
    for (let pasada = 0; pasada < pasadas; pasada++)
      for (const [dc, dr] of [
        [1, 0],
        [0, 1],
      ]) {
        const nv = new Float32Array(C * R)
        const np = new Float32Array(C * R)
        for (let r = 0; r < R; r++)
          for (let c = 0; c < C; c++) {
            let sv = 0
            let sp = 0
            let st = 0
            for (let d = -radio; d <= radio; d++) {
              const rr = r + d * dr
              const cc = c + d * dc
              if (rr < 0 || rr >= R || cc < 0 || cc >= C) continue
              const w = radio + 1 - Math.abs(d)
              sv += v[rr * C + cc] * p[rr * C + cc] * w
              sp += p[rr * C + cc] * w
              st += w
            }
            nv[r * C + c] = sp ? sv / sp : 0
            np[r * C + c] = st ? sp / st : 0
          }
        v = nv
        p = np
      }
    return v
  }
  // cuánto hay que correr cada parte: la cara de adentro se suaviza primero (sus bolsillos, solapas y pliegues no
  // cuentan), así la prenda se corre parejo y no queda ondulada; lo poco que quede adentro lo arregla `chocar`
  const campo = (adentro: Float32Array, adelante: boolean) => {
    const peso = new Float32Array(C * R)
    const cara = new Float32Array(C * R)
    for (let i = 0; i < C * R; i++)
      if (Number.isFinite(adentro[i])) {
        peso[i] = 1
        cara[i] = adentro[i]
      }
    const lisa = suavizar(cara, peso, 3, 3)
    const val = new Float32Array(C * R)
    const hay = new Float32Array(C * R)
    for (let r = 0; r < R; r++)
      for (let c = 0; c < C; c++) {
        const i = r * C + c
        if (!peso[i]) continue
        hay[i] = 1
        const s = superficie(k, x0 + (c + 0.5) * T, y0 + (r + 0.5) * T, abajo)
        if (!s) continue
        val[i] = adelante ? Math.max(0, s[0] + HOLGURA_MIN * 2 - lisa[i]) : Math.max(0, lisa[i] - (s[1] - HOLGURA_MIN * 2))
      }
    return suavizar(val, hay, 2, 2)
  }
  const empujeF = campo(adentroF, true)
  const empujeB = campo(adentroB, false)
  const muestra = (g: Float32Array, x: number, y: number) => {
    const fx = Math.max(0, Math.min(C - 1.001, (x - x0) / T - 0.5))
    const fy = Math.max(0, Math.min(R - 1.001, (y - y0) / T - 0.5))
    const c = Math.floor(fx)
    const r = Math.floor(fy)
    const tx = fx - c
    const ty = fy - r
    const a = g[r * C + c] * (1 - tx) + g[r * C + Math.min(C - 1, c + 1)] * tx
    const b = g[Math.min(R - 1, r + 1) * C + c] * (1 - tx) + g[Math.min(R - 1, r + 1) * C + Math.min(C - 1, c + 1)] * tx
    return a * (1 - ty) + b * ty
  }
  for (let i = 0; i < n; i++) {
    const j = i * 3
    const l = lado[i]
    if (l > 0) out[j + 2] += muestra(empujeF, out[j], out[j + 1]) * l
    else if (l < 0) out[j + 2] += muestra(empujeB, out[j], out[j + 1]) * l
    chocar(k, out, j, abajo)
  }
  return out
}

/** Si el punto quedó adentro del cuerpo, lo lleva a la superficie (torso, piernas, brazos, cuello y cabeza) */
function chocar(k: CuerpoArmado, pos: Float32Array, j: number, pantalon: boolean) {
  const M = HOLGURA_MIN * 0.6
  let x = pos[j]
  let y = pos[j + 1]
  let z = pos[j + 2]
  if (y > k.torso[0].y && y < 0.815 * k.H) {
    const r = k.enTorso(y)
    const a = r.a + M
    const b = r.b + M
    const dz = z - r.cz
    const q = (x / a) ** 2 + (dz / b) ** 2
    if (q < 1) {
      if (q < 1e-6) z = r.cz + b
      else {
        const s = 1 / Math.sqrt(q)
        x *= s
        z = r.cz + dz * s
      }
    }
  }
  if (y < k.pierna[0].y) {
    const p = k.enPierna(y)
    for (const l of [-1, 1]) {
      const dx = x - l * p.x
      const rr = p.r + M
      const q = (dx / rr) ** 2 + (z / (rr * 0.94)) ** 2
      if (q < 1) {
        const s = 1 / Math.sqrt(Math.max(q, 1e-6))
        x = l * p.x + dx * s
        z *= s
      }
    }
  }
  if (!pantalon) {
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
      const r = c.ra + (c.rb - c.ra) * t + M
      const dx = x - qx
      const dy = y - qy
      const dz = z - qz
      const d2 = dx * dx + dy * dy + dz * dz
      if (d2 < r * r) {
        const d = Math.sqrt(d2) || 1e-6
        x = qx + (dx / d) * r
        y = qy + (dy / d) * r
        z = qz + (dz / d) * r
      }
    }
    for (const el of k.elipsoides) {
      const rx = el.r.x + M
      const ry = el.r.y + M
      const rz = el.r.z + M
      const dx = (x - el.c.x) / rx
      const dy = (y - el.c.y) / ry
      const dz = (z - el.c.z) / rz
      const q = dx * dx + dy * dy + dz * dz
      if (q < 1) {
        const s = 1 / Math.sqrt(Math.max(q, 1e-6))
        x = el.c.x + dx * s * rx
        y = el.c.y + dy * s * ry
        z = el.c.z + dz * s * rz
      }
    }
  }
  pos[j] = x
  pos[j + 1] = y
  pos[j + 2] = z
}

/** Normales de la prenda deformada, sin cortes en las costuras de la textura */
function normales(m: Modelo, pos: Float32Array, nor: Float32Array) {
  nor.fill(0)
  const { indice, rep } = m
  for (let t = 0; t < indice.length; t += 3) {
    const a = indice[t] * 3
    const b = indice[t + 1] * 3
    const c = indice[t + 2] * 3
    const ux = pos[b] - pos[a]
    const uy = pos[b + 1] - pos[a + 1]
    const uz = pos[b + 2] - pos[a + 2]
    const vx = pos[c] - pos[a]
    const vy = pos[c + 1] - pos[a + 1]
    const vz = pos[c + 2] - pos[a + 2]
    const nx = uy * vz - uz * vy
    const ny = uz * vx - ux * vz
    const nz = ux * vy - uy * vx
    for (const v of [indice[t], indice[t + 1], indice[t + 2]]) {
      const r = rep[v] * 3
      nor[r] += nx
      nor[r + 1] += ny
      nor[r + 2] += nz
    }
  }
  for (let i = 0; i < rep.length; i++) {
    const r = rep[i] * 3
    const l = Math.hypot(nor[r], nor[r + 1], nor[r + 2]) || 1
    const j = i * 3
    if (rep[i] === i) {
      nor[j] /= l
      nor[j + 1] /= l
      nor[j + 2] /= l
    }
  }
  for (let i = 0; i < rep.length; i++)
    if (rep[i] !== i) {
      const r = rep[i] * 3
      nor[i * 3] = nor[r]
      nor[i * 3 + 1] = nor[r + 1]
      nor[i * 3 + 2] = nor[r + 2]
    }
}

// ---------------------------------------------------------------- escena

export function crearProbador(caja: HTMLElement, op: Opciones = {}): Probador {
  const lienzo = document.createElement('canvas')
  lienzo.className = 'probador-lienzo'
  caja.appendChild(lienzo)
  const render = new THREE.WebGLRenderer({ canvas: lienzo, alpha: true, antialias: true })
  render.setClearColor(0x000000, 0)
  render.outputColorSpace = THREE.SRGBColorSpace
  render.toneMapping = THREE.ACESFilmicToneMapping
  render.toneMappingExposure = 1.05
  const escena = new THREE.Scene()
  // reflejos suaves de estudio (como la escena de "Ver en 3D") + luz principal cálida, relleno y contraluz
  const pmrem = new THREE.PMREMGenerator(render)
  const sala = new RoomEnvironment()
  const entorno = pmrem.fromScene(sala, 0.04).texture
  sala.dispose()
  pmrem.dispose()
  escena.environment = entorno
  escena.environmentIntensity = 0.55
  escena.add(new THREE.HemisphereLight(0xffffff, 0xb9b2a6, 0.7))
  const clave = new THREE.DirectionalLight(0xfff6ea, 1.6)
  clave.position.set(-70, 220, 160)
  escena.add(clave)
  const relleno = new THREE.DirectionalLight(0xe9efff, 0.45)
  relleno.position.set(140, 90, 40)
  escena.add(relleno)
  const contra = new THREE.DirectionalLight(0xffffff, 0.7)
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
  controles.minAzimuthAngle = -Math.PI
  controles.maxAzimuthAngle = Math.PI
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
  const modelos = new Map<string, Promise<Modelo>>()
  const listos = new Set<string>()
  let malla: THREE.Mesh | null = null
  let mallaDe: Modelo | null = null
  let medida: (Ajuste & { alturas: number[][] }) | null = null
  let pedido = 0
  let vivo = true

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

  // ---- "Ver ajuste": cada zona se tiñe según cómo queda (suelto, justo, tira) ----
  const COLORES: Record<EstadoZona, [number, number, number]> = {
    holgado: [0.3, 0.72, 0.5],
    bien: [0.3, 0.72, 0.5],
    justo: [1, 0.78, 0.2],
    ajustado: [0.93, 0.22, 0.16],
  }
  const colorear = () => {
    if (!malla) return
    const col = malla.geometry.getAttribute('tinte') as THREE.BufferAttribute
    const arr = col.array as Float32Array
    const pos = malla.geometry.getAttribute('position').array as Float32Array
    const zonas = medida?.porTalle[talle] ?? []
    const ys = medida?.alturas[talle] ?? []
    if (!ajuste || !zonas.length) arr.fill(0)
    else
      for (let i = 0; i < arr.length / 4; i++) {
        const y = pos[i * 3 + 1]
        let sw = 0
        const t = [0, 0, 0]
        zonas.forEach((z, n) => {
          const w = Math.exp(-(((y - ys[n]) / 7) ** 2))
          const c = COLORES[z.estado]
          t[0] += c[0] * w
          t[1] += c[1] * w
          t[2] += c[2] * w
          sw += w
        })
        for (let c = 0; c < 3; c++) arr[i * 4 + c] = sw ? t[c] / sw : 0
        arr[i * 4 + 3] = 0.55 * Math.min(1, sw)
      }
    col.needsUpdate = true
  }

  // ---- vestir ----
  const cargar = (url: string) => {
    let p = modelos.get(url)
    if (!p) {
      p = cargarModelo(url).then((m) => {
        listos.add(url)
        return m
      })
      p.catch(() => modelos.delete(url))
      modelos.set(url, p)
    }
    return p
  }

  const armar = async () => {
    const n = ++pedido
    if (!prenda) return
    const p = prenda
    if (!listos.has(p.modelo)) op.cargando?.()
    let m: Modelo
    try {
      m = await cargar(p.modelo)
    } catch {
      if (n === pedido) op.alError?.()
      return
    }
    if (n !== pedido || !vivo) return
    const angulo = anguloBrazos(m, p, cuerpo)
    // maniquí nuevo (las medidas o los brazos pueden haber cambiado)
    escena.remove(maniqui)
    maniqui.traverse((o) => (o as THREE.Mesh).geometry?.dispose())
    k = armarCuerpo(cuerpo, angulo)
    maniqui = mallaCuerpo(k, matCuerpo)
    escena.add(maniqui)
    sombra.scale.set(k.hombro * 3.4, k.hombro * 2.6, 1)
    medida = medir(m, p, cuerpo, angulo)
    op.alMedir?.(medida)

    const pos = ponerPrenda(m, ubicar(m, p, k, talle), k, p.abajo)
    if (malla && mallaDe === m) {
      const atr = malla.geometry.getAttribute('position') as THREE.BufferAttribute
      ;(atr.array as Float32Array).set(pos)
      atr.needsUpdate = true
    } else {
      if (malla) {
        escena.remove(malla)
        malla.geometry.dispose()
      }
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
      geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(pos.length), 3))
      if (m.uv) geo.setAttribute('uv', new THREE.BufferAttribute(m.uv, 2))
      geo.setAttribute('tinte', new THREE.BufferAttribute(new Float32Array((pos.length / 3) * 4), 4))
      geo.setIndex(new THREE.BufferAttribute(m.indice, 1))
      m.grupos.forEach(([inicio, cuenta], i) => geo.addGroup(inicio, cuenta, i))
      malla = new THREE.Mesh(geo, m.materiales)
      malla.frustumCulled = false
      mallaDe = m
      escena.add(malla)
    }
    const atrN = malla!.geometry.getAttribute('normal') as THREE.BufferAttribute
    normales(m, malla!.geometry.getAttribute('position').array as Float32Array, atrN.array as Float32Array)
    atrN.needsUpdate = true
    malla!.geometry.computeBoundingSphere()
    colorear()
    encuadrar(false)
    op.lista?.()
  }

  // ---- bucle: solo mientras se gira ----
  let cuadro = 0
  let visible = true
  const dibujar = () => render.render(escena, camara)
  const bucle = () => {
    cuadro = 0
    if (!visible || document.hidden) return
    const moviendo = controles.update()
    dibujar()
    if (moviendo) cuadro = requestAnimationFrame(bucle)
  }
  const arrancar = () => {
    if (!cuadro && visible && !document.hidden) cuadro = requestAnimationFrame(bucle)
  }
  controles.addEventListener('change', arrancar)
  controles.addEventListener('start', arrancar)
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
      colorear()
      dibujar()
    },
    destruir() {
      vivo = false
      cancelAnimationFrame(cuadro)
      io.disconnect()
      ro.disconnect()
      document.removeEventListener('visibilitychange', alVisibilidad)
      controles.dispose()
      escena.traverse((o) => (o as THREE.Mesh).geometry?.dispose())
      for (const p of modelos.values())
        p.then((m) =>
          m.materiales.forEach((mat) => {
            for (const v of Object.values(mat)) if (v instanceof THREE.Texture) v.dispose()
            mat.dispose()
          }),
        ).catch(() => {})
      matCuerpo.dispose()
      texSombra.dispose()
      entorno.dispose()
      render.dispose()
      render.forceContextLoss()
      lienzo.remove()
    },
  }
}
