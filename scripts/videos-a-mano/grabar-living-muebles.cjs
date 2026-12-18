// Tomas horizontales (1920×1080) de la escena 3D sobre la foto del living vacío, para el video dinámico de muebles:
// el sillón cae en su lugar, cambia de modelo (verde, arena, butaca) y gira; la lámpara cae sobre el mueble.
// Uso: SALIDA=<carpeta> [TOMA=<nombre>] node scripts/videos-a-mano/grabar-living-muebles.cjs  (necesita Vite en 5179)
const { chromium } = require('playwright'); const fs = require('fs')
const FPS = 30, OUT = process.env.SALIDA
const URL = 'http://localhost:5179/scripts/videos-a-mano/tienda-muebles/escena.html?foto=liv2-vacio'
const ease = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2)
const salto = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : 1 - Math.pow(1 - k, 3) * Math.cos(k * 3))
const tr = (t, a, b) => ease((t - a) / (b - a))
const BASE = { h: 1.3, pitch: -4.7, fov: 45, exp: 1, env: 0.45, sombra: 0.35, contacto: 0.6 }
const sillon = (n, extra = {}) => ({ n, x: 0.95, z: -5.3, giro: -18, ...extra })
const LAMP = { n: 'lampara-naranja', px: [0.885, 0.625], y: 0.75, giro: 215, sinsombra: true }
const TOMAS = {
  cae: { dur: 2.2, m: [sillon('sillon-nube-verde')], f: (t) => ({ caidas: [salto((t - 0.35) / 0.6)] }) },
  verde: { dur: 1.2, m: [sillon('sillon-nube-verde')], f: () => ({}) },
  arena: { dur: 1.2, m: [sillon('sillon-nube-arena')], f: () => ({}) },
  butaca: { dur: 1.2, m: [sillon('butaca-mango', { x: 0.75, z: -4.6, giro: -25 })], f: () => ({}) },
  gira: { dur: 2.6, m: [sillon('sillon-nube-verde')], f: (t) => ({ giros: [-40 + 40 * tr(t, 0, 2.4)] }) },
  lampara: { dur: 2.2, m: [sillon('sillon-nube-verde'), LAMP], f: (t) => ({ caidas: [1, salto((t - 0.3) / 0.55)] }) },
}
;(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
  const pg = await (await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 })).newPage()
  pg.on('pageerror', (e) => console.log('ERR', e.message))
  for (const [nombre, T] of Object.entries(TOMAS)) {
    if (process.env.TOMA && process.env.TOMA !== nombre) continue
    fs.mkdirSync(`${OUT}/${nombre}`, { recursive: true })
    await pg.goto(URL); await pg.evaluate(() => window.listo); await pg.evaluate((p) => window.poner(p), { ...BASE, modelos: T.m })
    const n = Math.round(T.dur * FPS)
    for (let i = 0; i < n; i++) {
      const t = i / FPS
      await pg.evaluate((c) => window.cuadro(c), { t, yaw: 0.3 * Math.sin(t * 0.9), pitch: 0.15 * Math.sin(t * 1.3 + 1), escala: 1, ...T.f(t) })
      await pg.screenshot({ path: `${OUT}/${nombre}/${String(i).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 93 })
    }
    console.log(nombre, n)
  }
  await b.close()
})()
