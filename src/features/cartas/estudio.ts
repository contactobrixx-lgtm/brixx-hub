import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

/**
 * Escena de estudio para el 3D de las cartas y tiendas (three.js, sin model-viewer): luz de estudio (reflejos de una sala
 * + luz principal cálida con sombra suave + relleno + contraluz), sombra en el piso y sombra de contacto, cámara que
 * entra con un vuelo, gira sola hasta que la tocan y va a las vistas General / Frente / Detalle, y fondos (ambientes)
 * que cambian con un fundido. El modelo se lleva a su tamaño real (`escalaReal`). La realidad aumentada la sigue dando
 * model-viewer (ver Visor3D).
 */

export type Vista = 'general' | 'frente' | 'detalle'

export type Ambiente = {
  /** null = transparente: se ve el fondo de la página */
  fondo: string | null
  /** Fondo oscuro: menos reflejos, luz principal más fuerte y sombra más marcada */
  oscuro: boolean
}

const MAXIMO = 0.6
const PLATO = 0.2

/** Escala para llevar el modelo a su tamaño real: con `medida` (cm del lado más largo) exacta; si no, los modelos de IA
 * (~2 m) se llevan a ~20 cm (un plato). Menos de 1% de diferencia: se deja tal cual. */
export function escalaReal(lado: number, medida?: number | null) {
  if (!lado) return 1
  const e = medida ? medida / 100 / lado : lado > MAXIMO ? PLATO / lado : 1
  return Math.abs(e - 1) < 0.01 ? 1 : e
}

const suave = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

const LUZ = {
  claro: { env: 1, key: 2.6, sombra: 0.32, contacto: 0.5 },
  oscuro: { env: 0.6, key: 3.2, sombra: 0.55, contacto: 0.75 },
}

export function crearEstudio(
  contenedor: HTMLElement,
  opciones: {
    src: string
    medida?: number | null
    ambiente: Ambiente
    onProgreso?: (p: number) => void
    onListo?: (escala: number) => void
    onError?: (e: unknown) => void
    onInteraccion?: () => void
  },
) {
  const tactil = window.matchMedia?.('(pointer: coarse)').matches ?? false
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.VSMShadowMap
  renderer.setClearColor(0x000000, 0)
  const lienzo = renderer.domElement
  lienzo.className = 'estudio3d-lienzo'
  contenedor.appendChild(lienzo)

  const scene = new THREE.Scene()
  const pmrem = new THREE.PMREMGenerator(renderer)
  const sala = new RoomEnvironment()
  scene.environment = pmrem.fromScene(sala, 0.04).texture
  sala.dispose?.()

  const camera = new THREE.PerspectiveCamera(30, 1, 0.005, 100)

  const key = new THREE.DirectionalLight(0xfff4e8, 2.6)
  key.castShadow = true
  key.shadow.mapSize.set(tactil ? 1024 : 2048, tactil ? 1024 : 2048)
  key.shadow.radius = 10
  key.shadow.blurSamples = 20
  key.shadow.bias = -0.0004
  scene.add(key, key.target)
  const fill = new THREE.DirectionalLight(0xe8eeff, 0.6)
  const rim = new THREE.DirectionalLight(0xffffff, 1.1)
  scene.add(fill, rim)

  const piso = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ opacity: 0.32 }))
  piso.rotation.x = -Math.PI / 2
  piso.receiveShadow = true
  scene.add(piso)

  // Sombra de contacto: un degradé radial justo debajo del objeto
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')!
  const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128)
  gr.addColorStop(0, 'rgba(0,0,0,.55)')
  gr.addColorStop(0.45, 'rgba(0,0,0,.22)')
  gr.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = gr
  g.fillRect(0, 0, 256, 256)
  const texContacto = new THREE.CanvasTexture(c)
  const contacto = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: texContacto, transparent: true, depthWrite: false, opacity: 0.5 }),
  )
  contacto.rotation.x = -Math.PI / 2
  scene.add(contacto)

  const controls = new OrbitControls(camera, lienzo)
  controls.enableDamping = true
  controls.dampingFactor = 0.07
  controls.enablePan = false
  controls.autoRotate = true
  controls.autoRotateSpeed = 0.7
  controls.maxPolarAngle = Math.PI / 2 - 0.05
  controls.enabled = false
  controls.addEventListener('start', () => {
    controls.autoRotate = false
    vuelo = null
    opciones.onInteraccion?.()
  })

  // Tamaño del objeto (en metros, ya escalado) y vistas
  let radio = 0.25
  let alto = 0.2
  let cargado = false
  let vistaActual: Vista = 'general'
  type Vuelo = { t0: number; ms: number; p0: THREE.Vector3; p1: THREE.Vector3; o0: THREE.Vector3; o1: THREE.Vector3 }
  let vuelo: Vuelo | null = null

  /** Distancia para que la esfera del objeto entre con margen en el lado más angosto */
  function distanciaQueEntra() {
    const v = THREE.MathUtils.degToRad(camera.fov) / 2
    const h = Math.atan(Math.tan(v) * camera.aspect)
    return (radio / Math.sin(Math.min(v, h))) * 1.12
  }

  function destino(v: Vista) {
    const d = distanciaQueEntra()
    if (v === 'frente') return { pos: new THREE.Vector3(0, alto * 0.55 + d * 0.12, d), obj: new THREE.Vector3(0, alto * 0.5, 0) }
    if (v === 'detalle') {
      const dd = Math.max(d * 0.58, radio * 1.3)
      return { pos: new THREE.Vector3(dd * 0.38, alto * 0.75 + dd * 0.32, dd * 0.87), obj: new THREE.Vector3(0, alto * 0.62, 0) }
    }
    const dir = new THREE.Vector3(0.6, 0.38, 0.78).normalize()
    return { pos: dir.multiplyScalar(d), obj: new THREE.Vector3(0, alto * 0.45, 0) }
  }

  function volar(v: Vista, ms = 1300) {
    vistaActual = v
    if (!cargado) return
    const d = destino(v)
    vuelo = { t0: performance.now(), ms, p0: camera.position.clone(), p1: d.pos, o0: controls.target.clone(), o1: d.obj }
    controls.autoRotate = v === 'general'
  }

  // Ambiente: fondo (o transparente) + intensidad de luces y sombras, con fundido
  const fondoActual = new THREE.Color()
  let fondoVisible = 0
  type Fundido = { t0: number; c0: THREE.Color; c1: THREE.Color; a0: number; a1: number; l0: typeof LUZ.claro; l1: typeof LUZ.claro }
  let fundido: Fundido | null = null
  const luzActual = { ...LUZ.claro }
  function aplicarLuz(l: typeof LUZ.claro) {
    scene.environmentIntensity = l.env
    key.intensity = l.key
    ;(piso.material as THREE.ShadowMaterial).opacity = l.sombra
    ;(contacto.material as THREE.MeshBasicMaterial).opacity = l.contacto
    Object.assign(luzActual, l)
  }
  function ambiente(a: Ambiente, animar = true) {
    const l1 = a.oscuro ? LUZ.oscuro : LUZ.claro
    const c1 = a.fondo ? new THREE.Color(a.fondo) : fondoActual.clone()
    const a1 = a.fondo ? 1 : 0
    if (!animar) {
      fondoActual.copy(c1)
      fondoVisible = a1
      aplicarLuz(l1)
      return
    }
    fundido = { t0: performance.now(), c0: fondoActual.clone(), c1, a0: fondoVisible, a1, l0: { ...luzActual }, l1 }
  }
  ambiente(opciones.ambiente, false)

  function medir() {
    const w = contenedor.clientWidth || 1
    const h = contenedor.clientHeight || 1
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    if (cargado) controls.maxDistance = distanciaQueEntra() * 1.8
  }
  const obs = new ResizeObserver(medir)
  obs.observe(contenedor)
  medir()

  let modelo: THREE.Object3D | null = null
  let vivo = true
  new GLTFLoader().load(
    opciones.src,
    (gltf) => {
      if (!vivo) {
        liberar(gltf.scene)
        return
      }
      const m = gltf.scene
      const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy())
      m.traverse((o) => {
        const malla = o as THREE.Mesh
        if (!malla.isMesh) return
        malla.castShadow = true
        malla.receiveShadow = true
        const mats = (Array.isArray(malla.material) ? malla.material : [malla.material]) as THREE.MeshStandardMaterial[]
        for (const mt of mats) for (const t of [mt.map, mt.normalMap, mt.roughnessMap]) if (t) t.anisotropy = aniso
      })
      // Tamaño real y apoyado en el piso, centrado
      const caja = new THREE.Box3().setFromObject(m)
      const tam = caja.getSize(new THREE.Vector3())
      const escala = escalaReal(Math.max(tam.x, tam.y, tam.z), opciones.medida)
      m.scale.multiplyScalar(escala)
      caja.setFromObject(m)
      caja.getSize(tam)
      const centro = caja.getCenter(new THREE.Vector3())
      m.position.x -= centro.x
      m.position.z -= centro.z
      m.position.y -= caja.min.y
      scene.add(m)
      modelo = m

      radio = Math.max(tam.length() / 2, 0.02)
      alto = tam.y
      contacto.scale.set(tam.x * 1.35, tam.z * 1.35, 1)
      piso.scale.setScalar(radio * 40)
      // Luces y cámara de sombra a la medida del objeto
      key.position.set(radio * 3, radio * 5.5, radio * 3.4)
      fill.position.set(-radio * 4, radio * 2.4, radio * 2)
      rim.position.set(-radio * 1.2, radio * 3.6, -radio * 4.4)
      const sc = key.shadow.camera
      sc.left = sc.bottom = -radio * 1.6
      sc.right = sc.top = radio * 1.6
      sc.near = radio * 0.5
      sc.far = radio * 14
      sc.updateProjectionMatrix()
      camera.near = radio / 100
      camera.far = radio * 60
      camera.updateProjectionMatrix()

      cargado = true
      controls.minDistance = radio * 0.9
      controls.maxDistance = distanciaQueEntra() * 1.8
      controls.enabled = true
      // Entrada: vuelo desde más lejos y más alto
      const d = destino('general')
      camera.position.copy(d.pos).multiplyScalar(1.7)
      camera.position.y += radio
      controls.target.copy(d.obj)
      volar(vistaActual, 2000)
      opciones.onListo?.(escala)
    },
    (e) => {
      if (e.total) opciones.onProgreso?.(e.loaded / e.total)
    },
    (e) => opciones.onError?.(e),
  )

  // Con la pestaña oculta o el visor fuera de la pantalla no se dibuja
  let enPantalla = true
  const io = new IntersectionObserver(([en]) => (enPantalla = en.isIntersecting))
  io.observe(contenedor)

  renderer.setAnimationLoop((t) => {
    if (!enPantalla || document.hidden) return
    if (vuelo) {
      const k = Math.min(1, (t - vuelo.t0) / vuelo.ms)
      const s = suave(k)
      camera.position.lerpVectors(vuelo.p0, vuelo.p1, s)
      controls.target.lerpVectors(vuelo.o0, vuelo.o1, s)
      if (k >= 1) vuelo = null
    }
    if (fundido) {
      const f = fundido
      const k = Math.min(1, (t - f.t0) / 700)
      const s = suave(k)
      fondoActual.copy(f.c0).lerp(f.c1, s)
      fondoVisible = f.a0 + (f.a1 - f.a0) * s
      const mezcla = (a: number, b: number) => a + (b - a) * s
      aplicarLuz({
        env: mezcla(f.l0.env, f.l1.env),
        key: mezcla(f.l0.key, f.l1.key),
        sombra: mezcla(f.l0.sombra, f.l1.sombra),
        contacto: mezcla(f.l0.contacto, f.l1.contacto),
      })
      if (k >= 1) fundido = null
    }
    renderer.setClearColor(fondoActual, fondoVisible)
    controls.update()
    renderer.render(scene, camera)
  })

  function liberar(o: THREE.Object3D) {
    o.traverse((x) => {
      const malla = x as THREE.Mesh
      if (!malla.isMesh) return
      malla.geometry?.dispose()
      const mats = (Array.isArray(malla.material) ? malla.material : [malla.material]) as THREE.MeshStandardMaterial[]
      for (const mt of mats) {
        for (const v of Object.values(mt)) if (v instanceof THREE.Texture) v.dispose()
        mt.dispose()
      }
    })
  }

  return {
    vista: (v: Vista) => volar(v),
    ambiente: (a: Ambiente) => ambiente(a),
    destruir() {
      vivo = false
      renderer.setAnimationLoop(null)
      obs.disconnect()
      io.disconnect()
      controls.dispose()
      if (modelo) liberar(modelo)
      piso.geometry.dispose()
      piso.material.dispose()
      contacto.geometry.dispose()
      contacto.material.dispose()
      texContacto.dispose()
      scene.environment?.dispose()
      pmrem.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      lienzo.remove()
    },
  }
}

export type Estudio = ReturnType<typeof crearEstudio>
