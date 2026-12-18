// Graba "Ver en tu casa" de la tienda de muebles con la escena 3D (tienda-muebles/escena.html): los modelos a tamaño real
// sobre las fotos del living, con la interfaz de la realidad aumentada del iPhone y la mano que se mueve apenas.
// Tomas: sillon (pov1: busca el piso, aparece, se gira con el dedo), sillon2 (pov2: el mismo sillón desde otro ángulo)
// y lampara (pov3: la lámpara sobre el mueble). Necesita Vite (npx vite --port 5179).
// Uso: SALIDA=<carpeta> node scripts/videos-a-mano/grabar-ar-muebles.cjs  → <carpeta>/<toma>/NNNN.jpg (390×844 a ×3) y toques-ar.json
const { chromium } = require('playwright'); const fs = require('fs')
const FPS = 30, OUT = process.env.SALIDA, DSF = +(process.env.DSF || 3)
const URL = 'http://localhost:5179/scripts/videos-a-mano/tienda-muebles/escena.html?ui=1&foto='
const ease = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2)
const salto = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : 1 - Math.pow(1 - k, 3) * Math.cos(k * 3))
const tr = (t, a, b) => ease((t - a) / (b - a))
const LUZ = { exp: 1, env: 0.45, sombra: 0.35, contacto: 0.6 }
const TOMAS = {
  sillon: { foto: 'pov1', dur: 7, p: { h: 1.4, pitch: -6.7, fov: 62, ...LUZ, modelos: [{ n: 'sillon-nube-verde', x: -0.12, z: -4.5, giro: -4 }] },
    f: (t) => ({ negro: 1 - tr(t, 0, 0.35), buscar: t < 1.6 ? tr(t, 0.3, 0.6) : 1 - tr(t, 1.6, 1.9), caidas: [salto((t - 1.6) / 0.55)], escala: tr(t, 2.0, 2.3),
      giros: [24 * tr(t, 2.9, 4.2) - 18 * tr(t, 4.9, 6.0)] }),
    dedo: (t) => (t > 2.75 && t < 4.3 ? [[110 + 170 * tr(t, 2.9, 4.2), 610 + 8 * tr(t, 2.9, 4.2)]] : t > 4.75 && t < 6.1 ? [[290 - 140 * tr(t, 4.9, 6.0), 615]] : []) },
  sillon2: { foto: 'pov2', dur: 3.5, p: { h: 1.4, pitch: -10, fov: 62, ...LUZ, modelos: [{ n: 'sillon-nube-verde', x: 0.18, z: -5.171, giro: 28 }] },
    f: (t) => ({ escala: 1, caidas: [1], yaw: 2.2 - 4.4 * tr(t, 0, 3.5) }), dedo: () => [] },
  lampara: { foto: 'pov3', dur: 5, p: { h: 1.35, pitch: -12, fov: 62, ...LUZ, sombra: 0, contacto: 0.7, modelos: [{ n: 'lampara-naranja', x: 0.288, y: 0.75, z: -1.944, giro: 200, sinsombra: true }] },
    f: (t) => ({ negro: 1 - tr(t, 0, 0.3), buscar: t < 1.1 ? tr(t, 0.2, 0.45) : 1 - tr(t, 1.1, 1.35), caidas: [salto((t - 1.1) / 0.5)], escala: tr(t, 1.5, 1.8),
      giros: [35 * tr(t, 2.3, 3.6)] }),
    dedo: (t) => (t > 2.15 && t < 3.7 ? [[250 - 120 * tr(t, 2.3, 3.6), 470]] : []) },
}
;(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
  const pg = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: DSF })).newPage()
  const toques = {}
  for (const [nombre, T] of Object.entries(TOMAS)) {
    if (process.env.TOMA && process.env.TOMA !== nombre) continue
    fs.mkdirSync(`${OUT}/${nombre}`, { recursive: true }); toques[nombre] = []
    await pg.goto(URL + T.foto); await pg.evaluate(() => window.listo); await pg.evaluate((p) => window.poner(p), T.p)
    const n = Math.round(T.dur * FPS)
    for (let i = 0; i < n; i++) {
      const t = i / FPS
      // la mano: un vaivén lento y chico
      const mano = { yaw: 0.5 * Math.sin(t * 0.8) + 0.2 * Math.sin(t * 2.1 + 1), pitch: 0.35 * Math.sin(t * 1.1 + 2) }
      const c = { t, ...mano, ...T.f(t) }; if (T.f(t).yaw != null) c.yaw = mano.yaw + T.f(t).yaw
      await pg.evaluate((c) => window.cuadro(c), c)
      for (const [x, y] of T.dedo(t)) toques[nombre].push({ t, x, y })
      await pg.screenshot({ path: `${OUT}/${nombre}/${String(i).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 93 })
    }
    console.log(nombre, n)
  }
  fs.writeFileSync(`${OUT}/toques-ar.json`, JSON.stringify(toques)); await b.close()
})()
