import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

/**
 * Perchero en 3D de la tienda urbana: cada prenda con modelo (.glb) se dibuja en 3D de verdad, colgada de una percha de
 * madera, y gira (de perfil ↔ de frente) en 3D. Un solo renderizador WebGL fuera de pantalla dibuja cada prenda y la copia
 * a su lienzo 2D; el lienzo vive dentro del colgante de la página, así el diseño, el vaivén y el viento siguen siendo CSS.
 * Solo se vuelve a dibujar la prenda que se está moviendo (y la elegida, que se balancea apenas en 3D).
 *
 * Medidas en "anchos de prenda": el lienzo mide 1 × ALTO; arriba está el caño. La percha (viewBox 120 × 64 de la percha
 * SVG del perchero) se ubica igual que la de la página para que el gancho de la página caiga justo en su cuello.
 */

export type Cuelga3D = 'arriba' | 'abajo' | 'gancho'

/** Alto del lienzo en anchos de prenda (el de la página va con el mismo valor) */
export const ALTO = 1.6
const ANCHO_PX = 640
const PU = 0.74 / 120
const CANO = 0.036 // 8 px de la página en anchos de prenda (aprox.)
const y = (v: number) => ALTO / 2 - (CANO + (v - 6.5) * PU) // y del mundo para una altura de la percha SVG

export interface Prenda3D {
  /** el ángulo al que tiene que ir (radianes; 0 = de frente) y si es la elegida (se balancea apenas) */
  objetivo(angulo: number, elegida: boolean): void
  quitar(): void
}

interface Item {
  lienzo: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
  grupo: THREE.Group
  giro: THREE.Group
  angulo: number
  vel: number
  meta: number
  elegida: boolean
  sucio: boolean
  listo: boolean
}

let motor: Motor | null = null

/** El motor es uno solo para toda la página (los celulares aceptan pocos contextos WebGL) */
export function motorPerchero(): Motor | null {
  if (motor) return motor
  try {
    motor = new Motor()
  } catch {
    return null
  }
  return motor
}

class Motor {
  private renderer: THREE.WebGLRenderer
  private escena = new THREE.Scene()
  private camara: THREE.PerspectiveCamera
  private items = new Set<Item>()
  private loader = new GLTFLoader()
  private cola: (() => Promise<void>)[] = []
  private cargando = 0
  private cuadro = 0
  private ultimo = 0
  private madera: THREE.Material
  private metal: THREE.Material

  constructor() {
    const lienzo = document.createElement('canvas')
    this.renderer = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(1)
    this.renderer.setSize(ANCHO_PX, Math.round(ANCHO_PX * ALTO), false)
    this.renderer.setClearColor(0x000000, 0)
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.08

    // Luz de estudio: reflejos suaves del cuarto, una principal cálida arriba a la izquierda, relleno y contraluz
    const pmrem = new THREE.PMREMGenerator(this.renderer)
    this.escena.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    this.escena.environmentIntensity = 0.55
    const principal = new THREE.DirectionalLight(0xfff1e0, 2.2)
    principal.position.set(-1.4, 2.2, 2.4)
    const relleno = new THREE.DirectionalLight(0xdfe8ff, 0.7)
    relleno.position.set(1.8, 0.4, 1.6)
    const contra = new THREE.DirectionalLight(0xffffff, 1.1)
    contra.position.set(0.2, 1.5, -2.5)
    this.escena.add(principal, relleno, contra, new THREE.HemisphereLight(0xffffff, 0x8a8178, 0.45))

    // Cámara: 1 unidad = el ancho del lienzo en el plano de la prenda; poca perspectiva, como una foto de catálogo
    const fov = 16
    this.camara = new THREE.PerspectiveCamera(fov, 1 / ALTO, 0.1, 50)
    this.camara.position.set(0, 0, ALTO / 2 / Math.tan(THREE.MathUtils.degToRad(fov / 2)))
    this.camara.lookAt(0, 0, 0)

    this.madera = new THREE.MeshStandardMaterial({ map: texturaMadera(), color: 0xffffff, roughness: 0.42, metalness: 0 })
    this.metal = new THREE.MeshStandardMaterial({ color: 0xdfe3e8, roughness: 0.18, metalness: 1 })
    // compartidos entre todas las perchas: no se liberan al sacar una prenda
    this.madera.userData.compartido = this.metal.userData.compartido = true

    document.addEventListener('visibilitychange', () => document.hidden || this.pedir())
  }

  agregar(lienzo: HTMLCanvasElement, url: string, tipo: Cuelga3D, onListo: () => void): Prenda3D {
    lienzo.width = ANCHO_PX
    lienzo.height = Math.round(ANCHO_PX * ALTO)
    const ctx = lienzo.getContext('2d')!
    const grupo = new THREE.Group()
    const giro = new THREE.Group()
    grupo.add(giro)
    grupo.visible = false
    this.escena.add(grupo)
    const it: Item = { lienzo, ctx, grupo, giro, angulo: 0, vel: 0, meta: 0, elegida: false, sucio: true, listo: false }
    let primera = true
    this.items.add(it)

    const cargar = async () => {
      try {
        const gltf = await this.loader.loadAsync(url)
        if (!this.items.has(it)) return liberar(gltf.scene)
        giro.add(this.colgar(gltf.scene, tipo))
        it.listo = true
        it.sucio = true
        onListo()
        this.pedir()
      } catch (e) {
        console.warn('perchero 3D: no se pudo cargar', url, e)
      }
    }

    return {
      objetivo: (angulo, elegida) => {
        it.meta = angulo
        it.elegida = elegida
        // la primera vez va directo al ángulo (no gira desde el frente al cargar la página)
        if (primera) {
          primera = false
          it.angulo = angulo
          // la elegida se carga primero; las demás por orden de llegada
          if (elegida) this.cola.unshift(cargar)
          else this.cola.push(cargar)
          this.siguiente()
        }
        it.sucio = true
        this.pedir()
      },
      quitar: () => {
        this.items.delete(it)
        this.escena.remove(grupo)
        liberar(grupo)
      },
    }
  }

  /** de a dos modelos a la vez: el primero que aparece es el de la elegida */
  private siguiente() {
    while (this.cargando < 2 && this.cola.length) {
      const tarea = this.cola.shift()!
      this.cargando++
      tarea().finally(() => {
        this.cargando--
        this.siguiente()
      })
    }
  }

  /** Mide el modelo, lo lleva al ancho de su lugar, lo cuelga debajo del caño y le pone su percha de madera adentro */
  private colgar(modelo: THREE.Object3D, tipo: Cuelga3D): THREE.Object3D {
    const caja = new THREE.Box3().setFromObject(modelo, true) // preciso: con la caja de cada malla girada, la prenda quedaba chica
    const tam = caja.getSize(new THREE.Vector3())
    const centro = caja.getCenter(new THREE.Vector3())
    const anchoMeta = tipo === 'abajo' ? 0.66 : tipo === 'gancho' ? 0.7 : 0.9
    const arriba = tipo === 'abajo' ? 56.5 : tipo === 'gancho' ? 36 : 24.5 // en la percha SVG, dónde empieza la prenda
    const yArriba = y(arriba)
    const altoMax = yArriba - -ALTO / 2 - 0.03
    const s = Math.min(anchoMeta / Math.max(tam.x, 1e-6), altoMax / Math.max(tam.y, 1e-6))
    modelo.scale.setScalar(s)
    modelo.position.set(-centro.x * s, yArriba - caja.max.y * s, -centro.z * s)
    // En la prenda de arriba la percha va donde están sus hombros (medidos en el modelo): así los brazos de madera
    // quedan adentro de la tela y por el cuello se ve el gancho y la madera, como en un perchero de verdad
    let anchoPercha = 0.68
    if (tipo === 'arriba') {
      const h = hombros(modelo)
      if (h) {
        const subir = y(45) - h.y
        const tope = y(15) - (modelo.position.y + caja.max.y * s + subir) // el cuello o la capucha no pasan el caño
        modelo.position.y += subir + Math.min(0, tope)
        anchoPercha = THREE.MathUtils.clamp((h.ancho * 0.66) / (104 * PU), 0.35, 1)
      }
    }
    modelo.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      const mats = Array.isArray(m.material) ? m.material : [m.material]
      for (const mat of mats as THREE.MeshStandardMaterial[]) {
        if (mat.map) mat.map.anisotropy = this.renderer.capabilities.getMaxAnisotropy()
        // los modelos sin PBR vienen muy brillantes o muy metálicos: tela mate
        if ('roughness' in mat) mat.roughness = Math.max(mat.roughness ?? 1, 0.72)
        if ('metalness' in mat) mat.metalness = Math.min(mat.metalness ?? 0, 0.05)
      }
    })
    const todo = new THREE.Group()
    todo.add(modelo)
    if (tipo !== 'gancho') todo.add(this.percha(tipo, tam.z * s, anchoPercha))
    return todo
  }

  /** Percha de madera barnizada (la curva de la percha SVG del perchero), con su tuerca cromada y, en los pantalones, el travesaño */
  private percha(tipo: Cuelga3D, fondo: number, anchoArriba: number): THREE.Object3D {
    const g = new THREE.Group()
    const ancho = tipo === 'arriba' ? anchoArriba : 1 // en la prenda de arriba los brazos quedan adentro de los hombros
    const p = (u: number, v: number) => new THREE.Vector3((u - 60) * PU * ancho, y(v), 0)
    const curva = new THREE.CatmullRomCurve3([p(8, 49.5), p(24, 40.5), p(42, 31), p(60, 26.5), p(78, 31), p(96, 40.5), p(112, 49.5)])
    const brazos = new THREE.Mesh(new THREE.TubeGeometry(curva, 80, 3.1 * PU, 14, false), this.madera)
    brazos.scale.z = 1.9 // la madera es más gruesa de adelante hacia atrás que de alto
    g.add(brazos)
    for (const u of [8, 112]) {
      const punta = new THREE.Mesh(new THREE.SphereGeometry(3.1 * PU, 14, 10), this.madera)
      punta.position.copy(p(u, 49.5))
      punta.scale.z = 1.9
      g.add(punta)
    }
    const tuerca = new THREE.Mesh(new THREE.CylinderGeometry(2.4 * PU, 2.4 * PU, 4.5 * PU, 16), this.metal)
    tuerca.position.copy(p(60, 22.8))
    g.add(tuerca)
    if (tipo === 'abajo') {
      const barra = new THREE.Mesh(new THREE.CylinderGeometry(1.2 * PU, 1.2 * PU, 101 * PU, 12), this.metal)
      barra.rotation.z = Math.PI / 2
      barra.position.copy(p(60, 58))
      g.add(barra)
      for (const u of [9.5, 110.5]) {
        const lado = new THREE.Mesh(new THREE.CylinderGeometry(1.2 * PU, 1.2 * PU, 7 * PU, 10), this.metal)
        lado.position.copy(p(u, 54.8))
        g.add(lado)
      }
    }
    // la percha va al medio de la prenda (de adelante hacia atrás): se ve por el cuello y queda tapada por la tela
    g.position.z = Math.min(0, -fondo * 0.02)
    return g
  }

  private pedir() {
    if (this.cuadro || document.hidden) return
    this.cuadro = requestAnimationFrame(this.dibujar)
  }

  private dibujar = (ahora: number) => {
    this.cuadro = 0
    // el paso entre cuadros (el primero, uno normal), con tope: en equipos lentos el giro llega igual a tiempo
    const dt = this.ultimo && ahora > this.ultimo ? Math.min(0.1, (ahora - this.ultimo) / 1000) : 1 / 60
    this.ultimo = ahora
    const t = ahora / 1000
    let seguir = false
    for (const it of this.items) {
      if (!it.listo) continue
      // resorte amortiguado hacia el ángulo pedido (se frena solo, sin rebotar de más)
      const w = 6.5
      const meta = it.meta + (it.elegida ? Math.sin(t * 0.55) * 0.16 : 0)
      it.vel += (w * w * (meta - it.angulo) - 2 * w * 0.82 * it.vel) * dt
      it.angulo += it.vel * dt
      const moviendo = Math.abs(meta - it.angulo) > 0.0015 || Math.abs(it.vel) > 0.0015
      if (moviendo || it.elegida || it.sucio) {
        // fuera de pantalla no se dibuja (pero se sigue moviendo)
        const r = it.lienzo.getBoundingClientRect()
        const visible = r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth && r.width > 0
        if (visible) this.pintar(it)
        else it.sucio = true
      }
      if (moviendo || it.elegida) seguir = true
    }
    if (seguir) this.pedir()
  }

  private pintar(it: Item) {
    it.giro.rotation.y = it.angulo
    for (const o of this.items) o.grupo.visible = o === it
    this.renderer.render(this.escena, this.camara)
    it.ctx.clearRect(0, 0, it.lienzo.width, it.lienzo.height)
    it.ctx.drawImage(this.renderer.domElement, 0, 0)
    it.sucio = false
  }
}

/**
 * La línea de los hombros de una prenda: de arriba hacia abajo, la primera franja donde la prenda ya tiene casi el ancho
 * de su torso (el cuello y la capucha son más angostos). Devuelve su altura y su ancho, en el mundo.
 */
function hombros(modelo: THREE.Object3D): { y: number; ancho: number } | null {
  modelo.updateMatrixWorld(true)
  const v = new THREE.Vector3()
  const ys: number[] = []
  const xs: number[] = []
  modelo.traverse((o) => {
    const m = o as THREE.Mesh
    const pos = m.isMesh ? (m.geometry.getAttribute('position') as THREE.BufferAttribute | undefined) : undefined
    if (!pos) return
    const paso = Math.max(1, Math.floor(pos.count / 40000))
    for (let i = 0; i < pos.count; i += paso) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld)
      ys.push(v.y)
      xs.push(v.x)
    }
  })
  if (ys.length < 50) return null
  const top = Math.max(...ys)
  const bajo = Math.min(...ys)
  const N = 48
  const alto = (top - bajo) / N
  const min = new Array(N).fill(Infinity)
  const max = new Array(N).fill(-Infinity)
  for (let i = 0; i < ys.length; i++) {
    const b = Math.min(N - 1, Math.floor((top - ys[i]) / alto))
    if (xs[i] < min[b]) min[b] = xs[i]
    if (xs[i] > max[b]) max[b] = xs[i]
  }
  const anchos = min.map((m, i) => (Number.isFinite(m) ? max[i] - m : 0))
  // el torso: la mediana de los anchos de la mitad de arriba (sin contar las mangas abiertas de más abajo)
  const torso = [...anchos.slice(0, N / 2)].sort((a, b) => a - b)[Math.floor(N / 4)]
  for (let i = 0; i < N / 2; i++) if (anchos[i] >= torso * 0.85) return { y: top - (i + 0.5) * alto, ancho: anchos[i] }
  return null
}

/** Veta de madera de nogal barnizado, dibujada una vez */
function texturaMadera(): THREE.Texture {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 64
  const x = c.getContext('2d')!
  const fondo = x.createLinearGradient(0, 0, 0, 64)
  fondo.addColorStop(0, '#d29a62')
  fondo.addColorStop(0.5, '#a8692f')
  fondo.addColorStop(1, '#7a4720')
  x.fillStyle = fondo
  x.fillRect(0, 0, 512, 64)
  for (let i = 0; i < 46; i++) {
    x.strokeStyle = `rgba(${70 + Math.random() * 30}, ${36 + Math.random() * 16}, 14, ${0.12 + Math.random() * 0.22})`
    x.lineWidth = 0.6 + Math.random() * 1.6
    x.beginPath()
    const y0 = Math.random() * 64
    x.moveTo(0, y0)
    for (let u = 0; u <= 512; u += 32) x.lineTo(u, y0 + Math.sin(u / (40 + Math.random() * 60) + i) * (2 + Math.random() * 3))
    x.stroke()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

function liberar(o: THREE.Object3D) {
  o.traverse((x) => {
    const m = x as THREE.Mesh
    if (!m.isMesh) return
    m.geometry?.dispose()
    const mats = Array.isArray(m.material) ? m.material : [m.material]
    for (const mat of mats as THREE.MeshStandardMaterial[]) {
      if (mat.userData?.compartido) continue
      mat.map?.dispose()
      mat.dispose?.()
    }
  })
}
