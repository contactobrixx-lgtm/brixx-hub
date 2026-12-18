// Graba la tienda de Drip Store (diseño urbana) dentro de un iPhone, cuadro por cuadro y con reloj falso,
// sincronizada con la voz del video (public/material/video-drip/tiempos.json).
// Necesita la página con los datos de Drip servida por Vite (npx vite --port 5179): http://localhost:5179/scripts/videos-a-mano/tienda-drip/
// (scripts/videos-a-mano/tienda-drip/: index.html + main.tsx, que dibujan TiendaUrbana con los datos de las migraciones 0056/0057/0095).
// node scripts/videos-a-mano/grabar-tienda-drip.cjs → public/material/video-drip/cel/NNNN.jpg + cel/toques.json
// (los cuadros no se suben al repo: se rearman con este script).
const { chromium, devices } = require('playwright'); const fs = require('fs'); const path = require('path')
const FPS = 30, OUT = path.join(__dirname, '../../public/material/video-drip/cel'); fs.mkdirSync(OUT, { recursive: true })
const T0 = 0, FIN = +(process.env.FIN || 42.6)
const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2)
;(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
  const ctx = await b.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 }, deviceScaleFactor: 2 })
  const p = await ctx.newPage()
  // primero, una vuelta sin reloj falso para dejar el modelo 3D en la caché
  await p.goto('http://localhost:5179/scripts/videos-a-mano/tienda-drip/'); await p.waitForTimeout(1500)
  await p.evaluate(() => fetch('/material/tienda-drip/tapado-pied-de-poule.glb').then((r) => r.arrayBuffer()))
  await p.clock.install({ time: new Date('2026-12-18T19:30:00') })
  await p.reload()
  await p.addStyleTag({ content: 'html{scroll-behavior:auto!important} .carta3d-sin-ar{display:none!important}' })
  await p.evaluate(() => document.fonts.ready); await p.clock.runFor(1500)
  const toques = []; let f = 0
  const t = () => T0 + f / FPS
  async function cuadro() {
    await p.clock.runFor(1000 / FPS)
    await p.evaluate((v) => { for (const a of document.getAnimations()) { if (a.__t0 == null) a.__t0 = v; a.pause(); a.currentTime = v - a.__t0 } }, f * 1000 / FPS)
    await p.screenshot({ path: `${OUT}/${String(f).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 88 }); f++
  }
  const hasta = async (s) => { while (t() < s - 1e-6) await cuadro() }
  const centro = (sel, n = 0) => p.evaluate(([s, n]) => { const e = [...document.querySelectorAll(s)].filter((x) => x.getClientRects().length)[n]; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } }, [sel, n])
  async function tocar(sel, s, n = 0, accion = true) {
    await hasta(s - 0.25); toques.push({ t: s, ...(await centro(sel, n)) }); await hasta(s)
    if (accion) await p.evaluate(([q, n]) => [...document.querySelectorAll(q)].filter((x) => x.getClientRects().length)[n].click(), [sel, n])
  }
  // desplaza la página (o un elemento: vertical u horizontal) de donde esté a y1, entre los segundos a y b
  async function desplazar(y1, a, b, el = null, eje = 'top') {
    await hasta(a)
    const y0 = await p.evaluate(([e, k]) => (e ? document.querySelector(e)['scroll' + k] : scrollY), [el, eje === 'top' ? 'Top' : 'Left'])
    const n = Math.max(1, Math.round((b - a) * FPS))
    for (let i = 1; i <= n; i++) {
      const y = y0 + (y1 - y0) * ease(i / n)
      await p.evaluate(([e, y, k]) => (e ? (document.querySelector(e)[k] = y) : window.scrollTo(0, y)), [el, y, eje === 'top' ? 'scrollTop' : 'scrollLeft'])
      await cuadro()
    }
  }
  const arriba = (sel, menos = 0) => p.evaluate(([s, m]) => document.querySelector(s).getBoundingClientRect().top + scrollY - m, [sel, menos])
  // posición de scrollLeft que centra el elemento n de una fila
  const centrar = (fila, item, n) => p.evaluate(([fs, is, n]) => { const el = document.querySelector(fs); const it = el.querySelectorAll(is)[n]; return it.offsetLeft + it.offsetWidth / 2 - el.clientWidth / 2 }, [fila, item, n])
  // un dedo que arrastra sobre la escena 3D (gira el modelo)
  async function arrastrar(x0, y0, x1, y1, a, b) {
    await hasta(a); toques.push({ t: a + 0.1, x: x0, y: y0 })
    await p.mouse.move(x0, y0); await p.mouse.down()
    const n = Math.round((b - a) * FPS)
    for (let i = 1; i <= n; i++) { const k = ease(i / n); await p.mouse.move(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k); await cuadro() }
    await p.mouse.up()
  }

  // 0 · la portada; "la colección te recibe": toca "Ver la colección" y baja al perchero
  await tocar('.urbana-portada-botones button', 7.75, 0, false)
  await desplazar(await arriba('#coleccion', 60), 7.9, 9.0)
  // 1 · el perchero: pasa a la campera, al pantalón y al tapado
  const fila = '.urbana-fila', prenda = '.urbana-prenda'
  for (const [n, s] of [[1, 11.2], [2, 12.25], [3, 13.3]]) {
    await tocar('.urbana-flecha[aria-label="Prenda siguiente"]', s, 0, false)
    await desplazar(await centrar(fila, prenda, n), s + 0.05, s + 0.6, fila, 'left')
  }
  // 2 · "Tocás Ver en 3D": el tapado en 3D, girarlo, acercarlo (Detalle) y volver a General
  await tocar('.urbana-acciones .urbana-boton', 15.75)
  await arrastrar(300, 230, 90, 250, 19.0, 19.85)
  await tocar('.estudio3d-vista', 20.1, 2)
  await tocar('.estudio3d-vista', 22.6, 1)
  // 3 · "Ver en tu casa" lo dibuja el video; mientras tanto cierra la ficha y baja a los looks
  await hasta(26.0)
  await p.evaluate(() => document.querySelector('.tienda3d-cerrar').click())
  await desplazar(await arriba('#looks', 60), 27.0, 28.0)
  // 4 · Probate el look: pasa al segundo look y baja a sus prendas
  const lfila = '.urbana-looks-fila', look = '.urbana-look'
  await tocar('.urbana-flecha.der', 31.4, 0, false)
  await desplazar(await centrar(lfila, look, 1), 31.45, 32.1, lfila, 'left')
  await desplazar((await arriba('.urbana-looks-panel', 60)) - 0, 32.6, 33.6)
  // 5 · "el pedido sale por WhatsApp": toca Comprar el look (el WhatsApp lo dibuja el video)
  await tocar('.urbana-looks-panel .urbana-boton', 36.45, 0, false)
  await hasta(FIN)
  fs.writeFileSync(`${OUT}/toques.json`, JSON.stringify({ T0, fps: FPS, cuadros: f, toques }))
  console.log('cuadros', f); await b.close()
})()
