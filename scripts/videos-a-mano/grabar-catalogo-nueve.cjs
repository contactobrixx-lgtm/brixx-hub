// Graba el catálogo real de Nueve (catalogo-nueve.html) dentro de un iPhone, cuadro por cuadro y con reloj falso,
// sincronizado con la voz del video: cada acción va al segundo del video en que Fran la dice (ver tiempos.json).
// Necesita el sitio servido en http://localhost:8765 (cd public && python3 -m http.server 8765).
// node scripts/videos-a-mano/grabar-catalogo-nueve.cjs → public/material/video-nueve/cel/NNNN.jpg + cel/toques.json
// (los cuadros no se suben al repo: se rearman con este script).
const { chromium, devices } = require('playwright'); const fs = require('fs'); const path = require('path')
const FPS = 30, OUT = path.join(__dirname, '../../public/material/video-nueve/cel'); fs.mkdirSync(OUT, { recursive: true })
const T0 = 32.87, FIN = 50.09 // segundos del video en que empieza y termina la grabación
const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2)
;(async () => {
  const b = await chromium.launch()
  const ctx = await b.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 }, deviceScaleFactor: 2 })
  const p = await ctx.newPage()
  await p.route('**/cdnjs.cloudflare.com/**', (r) => r.abort())
  await p.clock.install({ time: new Date('2026-12-16T10:24:00') })
  await p.goto('http://localhost:8765/material/catalogo-nueve.html')
  await p.evaluate(() => localStorage.clear()); await p.reload()
  await p.evaluate(() => document.fonts.ready); await p.clock.runFor(800)
  await p.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto' })
  const toques = []; let f = 0
  const t = () => T0 + f / FPS
  async function cuadro() {
    await p.clock.runFor(1000 / FPS)
    await p.evaluate((v) => { for (const a of document.getAnimations()) { if (a.__t0 == null) a.__t0 = v; a.pause(); a.currentTime = v - a.__t0 } }, f * 1000 / FPS)
    await p.screenshot({ path: `${OUT}/${String(f).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 90 }); f++
  }
  const hasta = async (s) => { while (t() < s - 1e-6) await cuadro() }
  const centro = (sel, n = 0) => p.evaluate(([s, n]) => { const e = [...document.querySelectorAll(s)].filter((x) => x.offsetParent)[n]; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } }, [sel, n])
  async function tocar(sel, s, n = 0, accion = true) {
    await hasta(s - 0.25); toques.push({ t: s, ...(await centro(sel, n)) }); await hasta(s)
    if (accion) await p.evaluate(([q, n]) => [...document.querySelectorAll(q)].filter((x) => x.offsetParent)[n].click(), [sel, n])
  }
  async function desplazar(y1, a, b, el = null) {
    await hasta(a); const y0 = await p.evaluate((e) => (e ? document.querySelector(e).scrollTop : scrollY), el)
    const n = Math.round((b - a) * FPS)
    for (let i = 1; i <= n; i++) { const y = y0 + (y1 - y0) * ease(i / n); await p.evaluate(([e, y]) => (e ? (document.querySelector(e).scrollTop = y) : window.scrollTo(0, y)), [el, y]); await cuadro() }
  }
  async function escribir(sel, txt, a, b) {
    await hasta(a); const n = Math.round((b - a) * FPS)
    for (let i = 1; i <= n; i++) { await p.evaluate(([s, v]) => { const e = document.querySelector(s); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })) }, [sel, txt.slice(0, Math.round(txt.length * i / n))]); await cuadro() }
  }
  await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Técnicos y mayoristas'); b.id = 'aMayorista' })
  // "con stock y precios siempre al día": recorre los productos
  await desplazar(1500, 39.1, 40.93)
  await desplazar(0, 41.03, 41.68)
  // "Con un toque cambia de consumidor final a técnicos y mayoristas"
  await tocar('#aMayorista', 42.16)
  await desplazar(470, 43.23, 44.71)
  // "el precio baja solo por cantidad": abre el módulo A32 y toca las filas de cantidad
  await tocar('.nmb', 45.55, 2)
  await desplazar(430, 46.27, 46.82, '#pv')
  await tocar('#pvTiers > *', 47.32, 1)
  await tocar('#pvTiers > *', 48.3, 3)
  // "y el pedido sale por WhatsApp": abre el pedido, pone el nombre y toca Enviar (el WhatsApp lo dibuja el video)
  await tocar('#pvCart', 48.8)
  await escribir('#fName', 'Diego · Taller DG', 49.19, 49.64)
  await tocar('#send', 49.89, 0, false)
  await hasta(FIN)
  fs.writeFileSync(`${OUT}/toques.json`, JSON.stringify({ T0, fps: FPS, cuadros: f, toques }))
  console.log('cuadros', f); await b.close()
})()
