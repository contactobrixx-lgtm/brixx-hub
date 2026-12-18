// Graba las tomas de pantalla del video de la Tienda 3D de muebles (marca inventada Casa Nido, tienda-muebles/):
// novedades (baja y toca el sillón), giro (lo gira en 3D), medida (la ficha con 219 cm), link (la tienda abierta con ?p=, como el QR),
// ar (Ver en tu casa simulado, tienda-muebles/ar.html) y wa (el pedido por WhatsApp simulado). Cuadro por cuadro con reloj falso.
// Necesita Vite (npx vite --port 5179). Uso: SALIDA=<carpeta> node scripts/videos-a-mano/grabar-muebles.cjs
// Deja <carpeta>/<toma>/NNNN.jpg (390×844 a ×3) y <carpeta>/toques.json (los toques del dedo por toma).
const { chromium, devices } = require('playwright'); const fs = require('fs')
const FPS = 30, OUT = process.env.SALIDA, DSF = +(process.env.DSF || 3)
const BASE = 'http://localhost:5179/scripts/videos-a-mano/tienda-muebles/'
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2)
const toques = {}

async function pagina(b, url) {
  const ctx = await b.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, deviceScaleFactor: DSF })
  const p = await ctx.newPage()
  await p.goto(url); await p.waitForTimeout(2500)
  await p.clock.install({ time: new Date('2026-12-18T19:30:00') })
  await p.reload()
  await p.addStyleTag({ content: 'html{scroll-behavior:auto!important} .carta3d-sin-ar{display:none!important} .tienda3d-fila{scroll-snap-type:none!important}' })
  await p.evaluate(() => document.fonts.ready); await p.clock.runFor(900)
  return p
}

function grabador(p, toma) {
  fs.mkdirSync(`${OUT}/${toma}`, { recursive: true }); toques[toma] = []
  let f = 0
  const g = {
    t: () => f / FPS,
    async cuadro() {
      await p.clock.runFor(1000 / FPS)
      await p.evaluate((v) => { for (const a of document.getAnimations()) { if (a.__t0 == null) a.__t0 = v; a.pause(); a.currentTime = v - a.__t0 } }, f * 1000 / FPS)
      await p.screenshot({ path: `${OUT}/${toma}/${String(f).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 92 }); f++
    },
    async hasta(s) { while (g.t() < s - 1e-6) await g.cuadro() },
    toque(x, y) { toques[toma].push({ t: g.t(), x, y }) },
    async tocar(sel, s, n = 0) {
      await g.hasta(s - 0.2)
      const c = await p.evaluate(([q, n]) => { const r = [...document.querySelectorAll(q)].filter((x) => x.getClientRects().length)[n].getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } }, [sel, n])
      toques[toma].push({ t: s, x: c.x, y: c.y }); await g.hasta(s)
      await p.evaluate(([q, n]) => [...document.querySelectorAll(q)].filter((x) => x.getClientRects().length)[n].click(), [sel, n])
    },
    async desplazar(y1, a, b, el = null, dedo = [200, 600, 200, 280]) {
      await g.hasta(a)
      const y0 = await p.evaluate((e) => (e ? document.querySelector(e).scrollTop : scrollY), el)
      const n = Math.max(1, Math.round((b - a) * FPS))
      for (let i = 1; i <= n; i++) {
        const v = y0 + (y1 - y0) * ease(i / n)
        await p.evaluate(([e, v]) => (e ? (document.querySelector(e).scrollTop = v) : window.scrollTo(0, v)), [el, v])
        const q = Math.min(1, (i / n) * 1.25); g.toque(dedo[0] + (dedo[2] - dedo[0]) * q, dedo[1] + (dedo[3] - dedo[1]) * q)
        await g.cuadro()
      }
    },
    async arrastrar(x0, y0, x1, y1, a, b) {
      await g.hasta(a); await p.mouse.move(x0, y0); await p.mouse.down()
      const n = Math.round((b - a) * FPS)
      for (let i = 1; i <= n; i++) { const k = ease(i / n); const x = x0 + (x1 - x0) * k, y = y0 + (y1 - y0) * k; await p.mouse.move(x, y); g.toque(x, y); await g.cuadro() }
      await p.mouse.up()
    },
  }
  return g
}

;(async () => {
  const b = await chromium.launch({ args: ARGS })
  // novedades → toca el sillón → giro en 3D → la ficha con la medida
  const p = await pagina(b, BASE)
  await p.evaluate(() => fetch('/material/tienda-muebles/sillon-nube-verde.glb').then((r) => r.arrayBuffer()))
  let g = grabador(p, 'novedades')
  const nov = await p.evaluate(() => [...document.querySelectorAll('h2')].find((h) => /Novedades/.test(h.textContent)).getBoundingClientRect().top + scrollY - 70)
  await g.desplazar(nov, 0.5, 1.9)
  await g.tocar('.tienda3d-tarjeta', 3.0, 0)
  await g.hasta(3.6)
  // el 3D carga sin grabar
  for (let i = 0; i < 600 && !(await p.$('.estudio3d-barra')); i++) { await p.clock.runFor(100); await p.waitForTimeout(50) }
  await p.clock.runFor(2500); await p.waitForTimeout(500)
  await p.evaluate(() => { const e = document.querySelector('.estudio3d'); if (e && !e.querySelector('.carta3d-ar')) e.insertAdjacentHTML('beforeend', '<button class="carta3d-ar">Ver en tu casa</button>') })
  g = grabador(p, 'giro')
  await g.arrastrar(320, 230, 80, 250, 0.4, 2.2)
  await g.arrastrar(90, 240, 300, 225, 2.6, 4.0)
  await g.hasta(4.6)
  g = grabador(p, 'medida')
  await g.desplazar(560, 0.3, 1.6, '.tienda3d-velo')
  await g.hasta(3.2)
  await p.context().close()

  // link: la tienda se abre con el producto (el QR del local)
  const p3 = await pagina(b, BASE + '?p=nube-verde')
  for (let i = 0; i < 600 && !(await p3.$('.estudio3d-barra')); i++) { await p3.clock.runFor(100); await p3.waitForTimeout(50) }
  await p3.clock.runFor(2500); await p3.waitForTimeout(500)
  await p3.evaluate(() => { const e = document.querySelector('.estudio3d'); if (e && !e.querySelector('.carta3d-ar')) e.insertAdjacentHTML('beforeend', '<button class="carta3d-ar">Ver en tu casa</button>') })
  g = grabador(p3, 'link')
  await g.arrastrar(300, 230, 120, 240, 0.8, 2.4)
  await g.hasta(3.4)
  const texto = await p3.evaluate(() => { const a = [...document.querySelectorAll('a')].find((x) => /wa\.me|whatsapp/.test(x.href)); return a ? decodeURIComponent(new URL(a.href).searchParams.get('text') || '') : '' })
  await b.close()
  if (process.env.SOLO_TIENDA) { fs.writeFileSync(`${OUT}/toques.json`, JSON.stringify({ texto, toques })); return console.log('listo (solo tienda)') }

  // simulados: ar y wa
  const b2 = await chromium.launch({ args: ARGS })
  const p2 = await (await b2.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: DSF })).newPage()
  const msg = texto || 'Hola! Quiero el Sillón Nube Verde'
  for (const [dir, pag] of [['ar', 'ar.html'], ['wa', `wa.html?marca=${encodeURIComponent('Casa Nido')}&texto=${encodeURIComponent(msg)}`]]) {
    fs.mkdirSync(`${OUT}/${dir}`, { recursive: true })
    await p2.goto(BASE + pag); await p2.waitForTimeout(3000); await p2.evaluate(() => window.listo)
    const n = Math.round((await p2.evaluate(() => window.duracion || 7.4)) * FPS)
    for (let i = 0; i < n; i++) {
      await p2.evaluate((s) => window.render(s), i / FPS)
      await p2.screenshot({ path: `${OUT}/${dir}/${String(i).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 92 })
    }
  }
  fs.writeFileSync(`${OUT}/toques.json`, JSON.stringify({ texto: msg, toques }))
  console.log('listo', msg); await b2.close()
})()
