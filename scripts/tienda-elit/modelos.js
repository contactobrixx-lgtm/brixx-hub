// Modelos 3D de ejemplo de las baterías de Elit (procedurales, a tamaño real en metros) + sus renders.
// Los corre generar.cjs: exporta .glb y .usdz y saca las fotos con fondo transparente.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import { USDZExporter } from 'three/examples/jsm/exporters/USDZExporter.js'

const std = (color, metalness, roughness, extra = {}) => new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra })
const M = {
  grafito: std('#4a4b55', 0.72, 0.4), frente: std('#25262e', 0.5, 0.3), negro: std('#08080a', 0.3, 0.6),
  junta: std('#050506', 0.1, 0.9), acero: std('#8f9199', 0.95, 0.32), dorado: std('#d9a441', 0.95, 0.3),
  led: std('#ffc65a', 0, 0.5, { emissive: '#ffb02e', emissiveIntensity: 1 }),
  ledv: std('#a07bff', 0, 0.5, { emissive: '#7a4dff', emissiveIntensity: 1 }),
  placa: std('#123324', 0.2, 0.55), celda: std('#34363f', 0.6, 0.38), cobre: std('#c77a3a', 0.95, 0.3),
}
const caja = (g, w, h, d, x, y, z, mat, r = 0.004) => {
  const m = new THREE.Mesh(r ? new RoundedBoxGeometry(w, h, d, r > 0.01 ? 4 : r > 0.005 ? 2 : 1, Math.min(r, w / 2.01, h / 2.01, d / 2.01)) : new THREE.BoxGeometry(w, h, d), mat)
  m.position.set(x, y, z); g.add(m); return m
}
let texLogo
function logo(g, ancho, x, y, z) {
  if (!texLogo) {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 256
    dibujarLogo(c.getContext('2d'), 1024, 256)
    texLogo = new THREE.CanvasTexture(c); texLogo.colorSpace = THREE.SRGBColorSpace; texLogo.anisotropy = 8
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(ancho, ancho / 4), new THREE.MeshStandardMaterial({ map: texLogo, transparent: true, metalness: 0.2, roughness: 0.4, emissive: '#ffffff', emissiveMap: texLogo, emissiveIntensity: 0.35 }))
  m.position.set(x, y, z); g.add(m)
}
// Mismo dibujo que el logo de la página: letras hechas con barras (la E son las 3 celdas de una batería)
function dibujarLogo(k, W, H) {
  const e = H / 100, ox = (W - 330 * e) / 2, R = (x, y, w, h, c) => { k.fillStyle = c; k.fillRect(ox + x * e, y * e, w * e, h * e) }
  const b = '#f3efe6', o = '#f2b544'
  R(0, 14, 78, 16, b); R(0, 42, 78, 16, o); R(0, 70, 78, 16, b)
  R(104, 14, 18, 72, b); R(104, 70, 70, 16, b)
  R(198, 14, 18, 72, b)
  R(240, 14, 90, 16, b); R(276, 14, 18, 72, b)
}

function modulo(g, w, h, d, y) {
  caja(g, w, h, d, 0, y + h / 2, 0, M.grafito, 0.014)
  caja(g, w - 0.03, h - 0.03, 0.012, 0, y + h / 2, d / 2 + 0.001, M.frente, 0.006)
}
const armar = {
  casa5() {
    const g = new THREE.Group(), w = 0.46, h = 0.64, d = 0.17
    caja(g, w - 0.05, h - 0.06, 0.03, 0, h / 2, -d / 2 - 0.008, M.acero)
    caja(g, w, h, d, 0, h / 2, 0, M.grafito, 0.03)
    caja(g, w - 0.036, h - 0.036, 0.014, 0, h / 2, d / 2 + 0.002, M.frente, 0.007)
    caja(g, 0.008, h * 0.6, 0.004, w * 0.32, h * 0.52, d / 2 + 0.01, M.led, 0.002)
    logo(g, 0.17, -w * 0.2, h * 0.84, d / 2 + 0.0105)
    for (let i = 0; i < 9; i++) caja(g, 0.003, 0.07, d * 0.55, -w / 2 - 0.0005, h * 0.3 + 0, 0, M.junta, 0).position.y = h * 0.2 + i * 0.045
    for (let i = 0; i < 3; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.03, 20), M.acero); c.position.set(-0.12 + i * 0.05, -0.0, 0); c.position.y = 0.0 + 0.004; g.add(c) }
    return g
  },
  casa10() {
    const g = new THREE.Group(), w = 0.6, d = 0.2
    caja(g, w - 0.04, 0.05, d - 0.03, 0, 0.025, 0, M.negro, 0.008)
    modulo(g, w, 0.34, d, 0.055); modulo(g, w, 0.34, d, 0.402)
    modulo(g, w, 0.2, d, 0.749)
    caja(g, w - 0.09, 0.006, 0.004, 0, 0.782, d / 2 + 0.0085, M.led, 0.002)
    logo(g, 0.2, -0.15, 0.868, d / 2 + 0.0085)
    ;[0.225, 0.572].forEach(y => { for (let i = 0; i < 4; i++) caja(g, 0.02, 0.005, 0.004, 0.17 + i * 0.026, y + 0.11, d / 2 + 0.0085, M.led, 0.002) })
    return g
  },
  comercio() {
    const g = new THREE.Group(), w = 0.6, h = 1.2, d = 0.52
    ;[[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(([a, b]) => caja(g, 0.05, 0.04, 0.05, a * 0.25, 0.02, b * 0.2, M.negro, 0.01))
    caja(g, w, h, 0.02, 0, 0.04 + h / 2, -d / 2, M.grafito, 0.006)
    ;[-1, 1].forEach(s => caja(g, 0.022, h, d, s * (w / 2 - 0.011), 0.04 + h / 2, 0, M.grafito, 0.008))
    caja(g, w, 0.03, d, 0, 0.055, 0, M.grafito, 0.008); caja(g, w, 0.09, d, 0, h - 0.005, 0, M.grafito, 0.008)
    logo(g, 0.18, -0.17, h - 0.005, d / 2 + 0.0015)
    for (let i = 0; i < 6; i++) {
      const y = 0.17 + i * 0.165
      caja(g, w - 0.06, 0.14, d - 0.08, 0, y, -0.005, M.frente, 0.006)
      ;[-1, 1].forEach(s => { caja(g, 0.014, 0.09, 0.03, s * 0.235, y, d / 2 - 0.03, M.acero, 0.006) })
      caja(g, 0.16, 0.006, 0.004, -0.08, y + 0.035, d / 2 - 0.043, M.led, 0.002)
      caja(g, 0.03, 0.022, 0.012, 0.12, y - 0.02, d / 2 - 0.04, M.dorado, 0.004); caja(g, 0.03, 0.022, 0.012, 0.17, y - 0.02, d / 2 - 0.04, M.negro, 0.004)
      for (let j = 0; j < 7; j++) caja(g, 0.004, 0.035, 0.003, -0.18 + j * 0.014, y - 0.03, d / 2 - 0.0438, M.junta, 0)
    }
    return g
  },
  empresa() {
    const g = new THREE.Group(), w = 1.2, h = 1.9, d = 0.7
    caja(g, w - 0.04, 0.08, d - 0.04, 0, 0.04, 0, M.negro, 0.01)
    caja(g, w, h, d, 0, 0.08 + h / 2, 0, M.grafito, 0.02)
    ;[-1, 1].forEach(s => {
      caja(g, w / 2 - 0.028, h - 0.05, 0.022, s * (w / 4 - 0.002), 0.08 + h / 2, d / 2 + 0.006, M.frente, 0.009)
      for (let i = 0; i < 13; i++) caja(g, 0.38, 0.007, 0.004, s * (w / 4), 0.24 + i * 0.026, d / 2 + 0.0175, M.junta, 0)
      caja(g, 0.018, 0.2, 0.026, s * 0.055, 1.05, d / 2 + 0.026, M.acero, 0.007)
      caja(g, 0.008, 0.95, 0.005, s * (w / 2 - 0.05), 1.2, d / 2 + 0.0175, M.led, 0.002)
    })
    logo(g, 0.32, -w / 4, 1.75, d / 2 + 0.0185)
    caja(g, 0.22, 0.13, 0.006, w / 4, 1.72, d / 2 + 0.018, M.negro, 0.003)
    ;[0.09, 0.14, 0.11, 0.06].forEach((l, i) => caja(g, l, 0.008, 0.002, w / 4 - 0.09 + l / 2, 1.76 - i * 0.024, d / 2 + 0.022, i % 2 ? M.ledv : M.led, 0))
    return g
  },
  // Despiece de la Casa 5: gabinete, celdas, BMS y frente
  despiece() {
    const g = new THREE.Group(), w = 0.46, h = 0.64
    const at = (z, f) => { const s = new THREE.Group(); s.position.z = z; f(s); g.add(s) }
    at(-0.36, s => { caja(s, w, h, 0.02, 0, h / 2, -0.05, M.grafito, 0.009); [-1, 1].forEach(a => caja(s, 0.014, h, 0.11, a * (w / 2 - 0.007), h / 2, 0, M.grafito, 0.006)); [0.007, h - 0.007].forEach(y => caja(s, w, 0.014, 0.11, 0, y, 0, M.grafito, 0.006)) })
    at(0, s => {
      for (let f = 0; f < 2; f++) for (let i = 0; i < 8; i++) {
        const x = -0.175 + i * 0.05, y = 0.19 + f * 0.265
        caja(s, 0.045, 0.235, 0.12, x, y, 0, M.celda, 0.006)
        ;[-1, 1].forEach(a => { const t = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.008, 20), a > 0 ? M.dorado : M.acero); t.rotation.x = Math.PI / 2; t.position.set(x, y + a * 0.075, 0.064); s.add(t) })
        if (i < 7) caja(s, 0.066, 0.016, 0.004, x + 0.025, y + (i % 2 ? 0.075 : -0.075), 0.069, M.cobre, 0.002)
      }
    })
    at(0.32, s => {
      caja(s, 0.34, 0.2, 0.006, 0, 0.42, 0, M.placa, 0.003)
      ;[[-0.1, 0.45, 0.05, 0.05], [0, 0.45, 0.036, 0.036], [0.09, 0.46, 0.07, 0.03]].forEach(([x, y, a, b]) => caja(s, a, b, 0.01, x, y, 0.007, M.negro, 0.002))
      for (let i = 0; i < 9; i++) caja(s, 0.018, 0.028, 0.014, -0.13 + i * 0.033, 0.37, 0.008, i % 3 ? M.negro : M.acero, 0.002)
      ;[-0.14, 0.14].forEach(x => caja(s, 0.03, 0.02, 0.02, x, 0.345, 0.01, M.dorado, 0.003))
      for (let i = 0; i < 5; i++) caja(s, 0.006, 0.006, 0.005, 0.07 + i * 0.014, 0.495, 0.006, i > 3 ? M.ledv : M.led, 0)
    })
    at(0.66, s => { caja(s, w, h, 0.02, 0, h / 2, 0, M.frente, 0.009); caja(s, 0.008, h * 0.6, 0.004, w * 0.32, h * 0.52, 0.012, M.led, 0.002); logo(s, 0.17, -w * 0.2, h * 0.84, 0.0125) })
    return g
  },
}

const R = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.15; R.setClearColor(0, 0)
document.body.appendChild(R.domElement)
function entorno(vio = 30) { // estudio oscuro: tiras de luz blanca, dorada y violeta
  const s = new THREE.Scene(); s.background = new THREE.Color('#050507')
  const luz = (c, i, w, h, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m) }
  luz('#fff4e0', 13, 4, 8, 5, 4, 5); luz('#ffffff', 5, 8, 2, 0, 7, 1); luz('#ffb340', 20, 4, 8, 7, 1, 0); luz('#7b4dff', vio, 3, 8, -7, 1, 0); luz('#dfe3ff', 6, 4, 5, -4, 3, 8)
  return new THREE.PMREMGenerator(R).fromScene(s, 0.015).texture
}
const env = entorno(), envSuave = entorno(4)
const aB64 = b => { const u = new Uint8Array(b); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s) }

window.render = (id, { W = 1400, H = 1400, yaw = 0.55, pitch = 0.16, fov = 22, margen = 1.12 } = {}) => {
  const s = new THREE.Scene(); s.environment = id === 'despiece' ? envSuave : env; const g = armar[id](); s.add(g)
  const k = new THREE.DirectionalLight('#fff1d8', 1.6); k.position.set(3, 4, 5); s.add(k)
  const b = new THREE.Box3().setFromObject(g), c = b.getCenter(new THREE.Vector3())
  const cam = new THREE.PerspectiveCamera(fov, W / H, 0.05, 100), dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
  // distancia justa para que entren las 8 esquinas
  let d = 0.5
  for (; d < 40; d *= 1.02) {
    cam.position.copy(c).addScaledVector(dir, d); cam.lookAt(c); cam.updateMatrixWorld(); cam.updateProjectionMatrix()
    let ok = true
    for (let i = 0; i < 8; i++) { const p = new THREE.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).project(cam); if (Math.abs(p.x) * margen > 1 || Math.abs(p.y) * margen > 1 || p.z > 1) ok = false }
    if (ok) break
  }
  R.setPixelRatio(1); R.setSize(W, H); R.render(s, cam)
  return R.domElement.toDataURL('image/png').split(',')[1]
}
window.exportar = async id => {
  const g = armar[id](); g.name = 'elit-' + id; const s = new THREE.Scene(); s.add(g); s.updateMatrixWorld(true)
  const glb = await new GLTFExporter().parseAsync(s, { binary: true })
  const usdz = await new USDZExporter().parseAsync(s, { quickLookCompatible: true })
  const t = new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3())
  return { glb: aB64(glb), usdz: aB64(usdz), cm: [t.x, t.y, t.z].map(v => Math.round(v * 100)) }
}
document.fonts.ready.then(() => { window.listo = true })
