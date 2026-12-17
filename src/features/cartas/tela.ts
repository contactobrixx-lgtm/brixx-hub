import * as THREE from 'three'

/**
 * Tela colgada: la foto de una prenda (sobre fondo blanco) pasa a ser una malla de tela que cuelga del gancho y se
 * mueve como tela de verdad. Simulación propia por posiciones (Verlet + restricciones de distancia), sin librerías:
 * - La silueta sale de la foto: el blanco que toca los bordes es fondo (relleno por inundación) y queda transparente;
 *   la malla solo une puntos dentro de la prenda, así las mangas se mueven aparte del cuerpo.
 * - Arriba (hombros, cintura del pantalón) queda sujeta; una brisa suave la ondula y una fuerza chica la devuelve a la
 *   forma de la foto, así se mueve pero sigue viéndose como el producto.
 * - Mouse: al pasar la "roza" (empuja la tela según la velocidad); apretando se agarra un punto y se tira.
 *   En pantallas táctiles, tocar hace una onda y el deslizamiento queda para el perchero.
 * Se carga solo cuando hace falta (three.js) y se pausa fuera de pantalla o con la pestaña oculta.
 */

export type Tela = { destruir: () => void }

type Opciones = {
  /** Se llama cuando el usuario arrastró la tela (para no tomar el soltar como un clic) */
  alArrastrar?: () => void
  /** Avisa cuando la tela ya está dibujada (para sacar la foto de abajo) */
  lista?: () => void
}

const COLUMNAS = 40
const LADO_TEXTURA = 1024

export function crearTela(caja: HTMLElement, src: string, op: Opciones = {}): Tela {
  let vivo = true
  let limpiar = () => {}
  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.onload = () => {
    if (!vivo) return
    try {
      limpiar = montar(caja, img, op)
    } catch {
      /* sin WebGL o sin permiso para leer la foto: queda la foto */
    }
  }
  img.src = src
  return {
    destruir: () => {
      vivo = false
      limpiar()
    },
  }
}

/** Saca el fondo blanco (el que toca los bordes) y recorta la prenda. Devuelve la textura y la cobertura por celda. */
export function silueta(img: HTMLImageElement) {
  const k = Math.min(1, LADO_TEXTURA / Math.max(img.naturalWidth, img.naturalHeight))
  const W = Math.round(img.naturalWidth * k)
  const H = Math.round(img.naturalHeight * k)
  const cv = document.createElement('canvas')
  cv.width = W
  cv.height = H
  const cx = cv.getContext('2d', { willReadFrequently: true })!
  cx.drawImage(img, 0, 0, W, H)
  const datos = cx.getImageData(0, 0, W, H)
  const d = datos.data
  const claro = (i: number) => Math.min(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) > 226
  // relleno desde los bordes: el blanco de adentro de la prenda (un estampado, un cuello) no se borra
  const fondo = new Uint8Array(W * H)
  const pila: number[] = []
  const empujar = (i: number) => {
    if (!fondo[i] && claro(i)) {
      fondo[i] = 1
      pila.push(i)
    }
  }
  for (let x = 0; x < W; x++) {
    empujar(x)
    empujar((H - 1) * W + x)
  }
  for (let y = 0; y < H; y++) {
    empujar(y * W)
    empujar(y * W + W - 1)
  }
  while (pila.length) {
    const i = pila.pop()!
    const x = i % W
    if (x > 0) empujar(i - 1)
    if (x < W - 1) empujar(i + 1)
    if (i >= W) empujar(i - W)
    if (i < W * (H - 1)) empujar(i + W)
  }
  // borde suave: alfa con un promedio 3×3
  const alfa = new Uint8ClampedArray(W * H)
  let x0 = W, y0 = H, x1 = -1, y1 = -1
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let s = 0
      let n = 0
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx
          const yy = y + dy
          if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue
          s += fondo[yy * W + xx] ? 0 : 1
          n++
        }
      const a = Math.round((s / n) * 255)
      alfa[y * W + x] = a
      if (a > 128) {
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        if (y > y1) y1 = y
      }
    }
  if (x1 < 0) throw new Error('sin prenda')
  for (let i = 0; i < W * H; i++) d[i * 4 + 3] = alfa[i]
  cx.putImageData(datos, 0, 0)
  // recorte justo a la prenda (un pixel de margen)
  const rx = Math.max(0, x0 - 1)
  const ry = Math.max(0, y0 - 1)
  const rw = Math.min(W, x1 + 2) - rx
  const rh = Math.min(H, y1 + 2) - ry
  const tex = document.createElement('canvas')
  tex.width = rw
  tex.height = rh
  tex.getContext('2d')!.drawImage(cv, rx, ry, rw, rh, 0, 0, rw, rh)
  const cubre = (u: number, v: number) => {
    const x = Math.min(rw - 1, Math.max(0, Math.floor(u * rw))) + rx
    const y = Math.min(rh - 1, Math.max(0, Math.floor(v * rh))) + ry
    return alfa[y * W + x] > 60
  }
  return { tex, ancho: rw, alto: rh, cubre }
}

function montar(caja: HTMLElement, img: HTMLImageElement, op: Opciones) {
  const { tex, ancho, alto, cubre } = silueta(img)

  // ---- malla: grilla con las celdas que tienen tela ----
  const ar = alto / ancho
  const cols = COLUMNAS
  const filas = Math.max(8, Math.round(cols * ar))
  const W = 1 // ancho de la prenda en unidades
  const H = W * ar
  const celda = (c: number, f: number) => {
    // una celda tiene tela si algún punto de una muestra de 4×4 cae dentro de la prenda: el contorno fino lo da la
    // transparencia de la foto, no la grilla (si no, el borde sale escalonado)
    const u0 = c / cols
    const v0 = f / filas
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) if (cubre(u0 + ((a + 0.5) / 4) / cols, v0 + ((b + 0.5) / 4) / filas)) return true
    return false
  }
  const conTela = new Uint8Array(cols * filas)
  for (let f = 0; f < filas; f++) for (let c = 0; c < cols; c++) conTela[f * cols + c] = celda(c, f) ? 1 : 0

  const idx = new Int32Array((cols + 1) * (filas + 1)).fill(-1)
  const px: number[] = []
  const uv: number[] = []
  const usar = (c: number, f: number) => {
    const k = f * (cols + 1) + c
    if (idx[k] < 0) {
      idx[k] = px.length / 3
      px.push((c / cols - 0.5) * W, -(f / filas) * H, 0)
      uv.push(c / cols, 1 - f / filas)
    }
    return idx[k]
  }
  const tris: number[] = []
  for (let f = 0; f < filas; f++)
    for (let c = 0; c < cols; c++) {
      if (!conTela[f * cols + c]) continue
      const a = usar(c, f)
      const b = usar(c + 1, f)
      const cc = usar(c, f + 1)
      const dd = usar(c + 1, f + 1)
      tris.push(a, cc, b, b, cc, dd)
    }
  const N = px.length / 3
  if (N < 12) throw new Error('prenda muy chica')

  // ---- restricciones ----
  const vistas = new Set<number>()
  const ri: number[] = []
  const rl: number[] = []
  const rk: number[] = []
  const unir = (a: number, b: number, rigidez: number) => {
    if (a < 0 || b < 0 || a === b) return
    const clave = a < b ? a * N + b : b * N + a
    if (vistas.has(clave)) return
    vistas.add(clave)
    ri.push(a, b)
    rl.push(Math.hypot(px[a * 3] - px[b * 3], px[a * 3 + 1] - px[b * 3 + 1]))
    rk.push(rigidez)
  }
  const en = (c: number, f: number) => (c < 0 || f < 0 || c > cols || f > filas ? -1 : idx[f * (cols + 1) + c])
  const hayCelda = (c: number, f: number) => c >= 0 && f >= 0 && c < cols && f < filas && conTela[f * cols + c] === 1
  for (let f = 0; f < filas; f++)
    for (let c = 0; c < cols; c++) {
      if (!hayCelda(c, f)) continue
      // estructura y corte (solo dentro de celdas con tela, así una manga no se pega al cuerpo)
      unir(en(c, f), en(c + 1, f), 1)
      unir(en(c, f), en(c, f + 1), 1)
      unir(en(c + 1, f), en(c + 1, f + 1), 1)
      unir(en(c, f + 1), en(c + 1, f + 1), 1)
      unir(en(c, f), en(c + 1, f + 1), 0.7)
      unir(en(c + 1, f), en(c, f + 1), 0.7)
      // flexión: saltando un punto, si las dos celdas del medio tienen tela
      if (hayCelda(c + 1, f)) unir(en(c, f), en(c + 2, f), 0.35)
      if (hayCelda(c, f + 1)) unir(en(c, f), en(c, f + 2), 0.35)
    }
  const R = rl.length
  const RI = Int32Array.from(ri)
  const RL = Float32Array.from(rl)
  const RK = Float32Array.from(rk)

  // ---- partículas ----
  const pos = Float32Array.from(px)
  const prev = Float32Array.from(px)
  const reposo = Float32Array.from(px)
  const inv = new Float32Array(N).fill(1)
  // sujeta arriba: en cada columna, el punto más alto si está en el 7% de arriba (hombros, cuello, cintura)
  for (let c = 0; c <= cols; c++)
    for (let f = 0; f <= filas; f++) {
      const i = en(c, f)
      if (i < 0) continue
      if (f / filas <= 0.07) inv[i] = 0
      break
    }

  // ---- three.js ----
  const geo = new THREE.BufferGeometry()
  const atrPos = new THREE.BufferAttribute(pos, 3)
  atrPos.setUsage(THREE.DynamicDrawUsage)
  geo.setAttribute('position', atrPos)
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setIndex(tris)
  geo.computeVertexNormals()
  const textura = new THREE.CanvasTexture(tex)
  textura.anisotropy = 4
  textura.generateMipmaps = true
  const mat = new THREE.ShaderMaterial({
    uniforms: { mapa: { value: textura } },
    transparent: true,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vVista;
      void main() {
        vUv = uv;
        vNormal = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vVista = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D mapa;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vVista;
      void main() {
        vec4 t = texture2D(mapa, vUv);
        if (t.a < 0.02) discard;
        vec3 n = normalize(vNormal);
        if (!gl_FrontFacing) n = -n;
        // luz de estudio desde arriba a la izquierda: plano de frente queda como la foto (≈1)
        vec3 l = normalize(vec3(-0.35, 0.55, 0.78));
        float dif = max(dot(n, l), 0.0);
        float luz = 0.6 + 0.47 * dif;
        // brillo suave de tela en los pliegues que miran a la luz
        vec3 h = normalize(l + normalize(vVista));
        float brillo = pow(max(dot(n, h), 0.0), 18.0) * 0.06;
        // los pliegues que se alejan de la cámara se oscurecen un poco
        float frente = clamp(n.z, 0.0, 1.0);
        luz *= mix(0.78, 1.0, frente);
        gl_FragColor = vec4(t.rgb * luz + brillo, t.a);
      }`,
  })
  const malla = new THREE.Mesh(geo, mat)
  const escena = new THREE.Scene()
  escena.add(malla)

  const lienzo = document.createElement('canvas')
  lienzo.className = 'tela-lienzo'
  caja.appendChild(lienzo)
  const render = new THREE.WebGLRenderer({ canvas: lienzo, alpha: true, antialias: true, premultipliedAlpha: false })
  render.setClearColor(0x000000, 0)

  // cámara: la prenda entra entera en la caja, arriba de todo (como la foto con object-position: top), con margen
  const fov = 20
  const camara = new THREE.PerspectiveCamera(fov, 1, 0.1, 50)
  let cajaAncho = 1
  let cajaAlto = 1
  let vistaAlto = 1
  const encuadrar = () => {
    const r = caja.getBoundingClientRect()
    cajaAncho = Math.max(1, caja.clientWidth || r.width)
    cajaAlto = Math.max(1, caja.clientHeight || r.height)
    // se dibuja más grande que la caja porque la prenda elegida va agrandada con CSS (hasta ×1,9 al entrar)
    const dpr = Math.min(2, window.devicePixelRatio || 1) * 1.5
    render.setPixelRatio(Math.min(dpr, 3))
    render.setSize(cajaAncho, cajaAlto, false)
    const aspecto = cajaAncho / cajaAlto
    camara.aspect = aspecto
    // alto visible: que entre la prenda entera con un poco de aire a los costados para que se mueva
    const margen = 1.08
    vistaAlto = Math.max(H * margen, (W * margen) / aspecto)
    const dist = vistaAlto / 2 / Math.tan((fov * Math.PI) / 360)
    // arriba de la prenda, justo en el borde de arriba de la caja
    const centroY = -vistaAlto / 2 + 0.01
    camara.position.set(0, centroY, dist)
    camara.lookAt(0, centroY, 0)
    camara.updateProjectionMatrix()
  }
  encuadrar()

  // ---- interacción ----
  const tactil = window.matchMedia?.('(pointer: coarse)').matches ?? false
  let puntero: { x: number; y: number; vx: number; vy: number; t: number } | null = null
  let agarrado = -1
  let agarre = { x: 0, y: 0 }
  let movido = 0
  const aMundo = (cx: number, cy: number) => {
    const r = lienzo.getBoundingClientRect()
    // coordenadas normalizadas sobre el lienzo (con la escala CSS que tenga)
    const nx = ((cx - r.left) / r.width) * 2 - 1
    const ny = -(((cy - r.top) / r.height) * 2 - 1)
    const v = new THREE.Vector3(nx, ny, 0.5).unproject(camara)
    const dir = v.sub(camara.position).normalize()
    const t = -camara.position.z / dir.z
    return { x: camara.position.x + dir.x * t, y: camara.position.y + dir.y * t }
  }
  const masCerca = (x: number, y: number, radio: number) => {
    let mejor = -1
    let dm = radio * radio
    for (let i = 0; i < N; i++) {
      if (!inv[i]) continue
      const dx = pos[i * 3] - x
      const dy = pos[i * 3 + 1] - y
      const d = dx * dx + dy * dy
      if (d < dm) {
        dm = d
        mejor = i
      }
    }
    return mejor
  }
  const onda = (x: number, y: number, fuerza: number) => {
    const r = 0.22
    for (let i = 0; i < N; i++) {
      if (!inv[i]) continue
      const dx = pos[i * 3] - x
      const dy = pos[i * 3 + 1] - y
      const d = Math.hypot(dx, dy)
      if (d > r) continue
      const k = (1 - d / r) ** 2 * fuerza
      prev[i * 3 + 2] += k // empuja hacia adentro (Verlet: mover el anterior da velocidad)
    }
  }
  const alMover = (e: PointerEvent) => {
    const m = aMundo(e.clientX, e.clientY)
    const ahora = performance.now()
    if (puntero) {
      const dt = Math.max(8, ahora - puntero.t) / 1000
      puntero.vx = (m.x - puntero.x) / dt
      puntero.vy = (m.y - puntero.y) / dt
    } else puntero = { x: m.x, y: m.y, vx: 0, vy: 0, t: ahora }
    puntero.x = m.x
    puntero.y = m.y
    puntero.t = ahora
    if (agarrado >= 0) {
      movido += Math.hypot(e.movementX || 0, e.movementY || 0)
      agarre = m
    }
  }
  const alBajar = (e: PointerEvent) => {
    const m = aMundo(e.clientX, e.clientY)
    if (e.pointerType === 'touch' || tactil) {
      onda(m.x, m.y, 0.05)
      return
    }
    const i = masCerca(m.x, m.y, 0.12)
    if (i < 0) return
    agarrado = i
    agarre = m
    movido = 0
    lienzo.setPointerCapture?.(e.pointerId)
  }
  const alSoltar = () => {
    if (agarrado >= 0 && movido > 6) op.alArrastrar?.()
    agarrado = -1
  }
  const alSalir = () => {
    puntero = null
  }
  lienzo.addEventListener('pointermove', alMover)
  lienzo.addEventListener('pointerdown', alBajar)
  lienzo.addEventListener('pointerup', alSoltar)
  lienzo.addEventListener('pointercancel', alSoltar)
  lienzo.addEventListener('pointerleave', alSalir)

  // ---- simulación ----
  const PASO = 1 / 60
  const SUB = 2
  const ITER = 5
  const gravedad = -0.25
  const amortiguar = 0.982
  let tiempo = 0
  const paso = (h: number) => {
    tiempo += h
    const h2 = h * h
    for (let i = 0; i < N; i++) {
      if (!inv[i]) continue
      const j = i * 3
      const x = pos[j], y = pos[j + 1], z = pos[j + 2]
      // brisa: ondas lentas que bajan por la prenda
      const bx = reposo[j], by = reposo[j + 1]
      const brisa = Math.sin(by * 5.2 + tiempo * 1.7 + Math.sin(bx * 3.1 + tiempo * 0.6) * 1.4) * 0.55 + Math.sin(bx * 7.3 - tiempo * 2.3) * 0.25
      let ax = 0
      let ay = gravedad
      let az = brisa * 0.9
      // vuelve de a poco a la forma de la foto (así sigue viéndose como el producto)
      ax += (reposo[j] - x) * 9
      ay += (reposo[j + 1] - y) * 9
      az += (0 - z) * 5
      // el mouse roza la tela
      if (puntero && agarrado < 0) {
        const dx = x - puntero.x
        const dy = y - puntero.y
        const d2 = dx * dx + dy * dy
        const r = 0.16
        if (d2 < r * r) {
          const k = 1 - Math.sqrt(d2) / r
          const vel = Math.min(6, Math.hypot(puntero.vx, puntero.vy))
          az -= k * k * vel * 9
          ax += k * puntero.vx * 2.2
          ay += k * puntero.vy * 2.2
        }
      }
      const nx = x + (x - prev[j]) * amortiguar + ax * h2
      const ny = y + (y - prev[j + 1]) * amortiguar + ay * h2
      const nz = z + (z - prev[j + 2]) * amortiguar + az * h2
      prev[j] = x
      prev[j + 1] = y
      prev[j + 2] = nz === nz ? z : 0
      pos[j] = nx
      pos[j + 1] = ny
      pos[j + 2] = nz === nz ? nz : 0
    }
    if (agarrado >= 0) {
      const j = agarrado * 3
      pos[j] += (agarre.x - pos[j]) * 0.5
      pos[j + 1] += (agarre.y - pos[j + 1]) * 0.5
      pos[j + 2] += (0.12 - pos[j + 2]) * 0.3
    }
    for (let it = 0; it < ITER; it++) {
      for (let r = 0; r < R; r++) {
        const a = RI[r * 2]
        const b = RI[r * 2 + 1]
        const wa = inv[a]
        const wb = inv[b]
        const w = wa + wb
        if (!w) continue
        const ja = a * 3
        const jb = b * 3
        const dx = pos[jb] - pos[ja]
        const dy = pos[jb + 1] - pos[ja + 1]
        const dz = pos[jb + 2] - pos[ja + 2]
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6
        const c = ((d - RL[r]) / d / w) * RK[r]
        pos[ja] += dx * c * wa
        pos[ja + 1] += dy * c * wa
        pos[ja + 2] += dz * c * wa
        pos[jb] -= dx * c * wb
        pos[jb + 1] -= dy * c * wb
        pos[jb + 2] -= dz * c * wb
      }
    }
  }

  // ---- bucle: solo con la prenda a la vista y la pestaña visible ----
  let visible = true
  let cuadro = 0
  let ultimo = 0
  let acumulado = 0
  let avisado = false
  const io = new IntersectionObserver((es) => {
    visible = es.some((e) => e.isIntersecting)
    if (visible) arrancar()
  })
  io.observe(caja)
  const ro = new ResizeObserver(() => encuadrar())
  ro.observe(caja)
  const bucle = (t: number) => {
    cuadro = 0
    if (!visible || document.hidden) return
    const dt = Math.min(0.05, ultimo ? (t - ultimo) / 1000 : PASO)
    ultimo = t
    acumulado += dt
    let n = 0
    while (acumulado >= PASO && n < 3) {
      for (let s = 0; s < SUB; s++) paso(PASO / SUB)
      acumulado -= PASO
      n++
    }
    if (n === 3) acumulado = 0
    atrPos.needsUpdate = true
    geo.computeVertexNormals()
    render.render(escena, camara)
    if (!avisado) {
      avisado = true
      op.lista?.()
    }
    cuadro = requestAnimationFrame(bucle)
  }
  const arrancar = () => {
    if (!cuadro && visible && !document.hidden) {
      ultimo = 0
      cuadro = requestAnimationFrame(bucle)
    }
  }
  const alVisibilidad = () => arrancar()
  document.addEventListener('visibilitychange', alVisibilidad)
  // unos pasos antes del primer cuadro, para que arranque ya asentada
  for (let i = 0; i < 30; i++) paso(PASO)
  arrancar()

  return () => {
    cancelAnimationFrame(cuadro)
    io.disconnect()
    ro.disconnect()
    document.removeEventListener('visibilitychange', alVisibilidad)
    lienzo.removeEventListener('pointermove', alMover)
    lienzo.removeEventListener('pointerdown', alBajar)
    lienzo.removeEventListener('pointerup', alSoltar)
    lienzo.removeEventListener('pointercancel', alSoltar)
    lienzo.removeEventListener('pointerleave', alSalir)
    geo.dispose()
    mat.dispose()
    textura.dispose()
    render.dispose()
    render.forceContextLoss()
    lienzo.remove()
  }
}
