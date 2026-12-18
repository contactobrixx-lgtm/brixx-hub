// Graba la tienda urbana (los datos de Drip con una marca inventada) como si alguien la recorriera en el iPhone:
// portada, perchero, buscador, Ver en 3D del bolso, "Ver en tu casa" (simulado en tienda-drip/ar.html), looks, catálogo y
// el pedido por WhatsApp (simulado en tienda-drip/wa.html). Cuadro por cuadro y con reloj falso.
// Necesita Vite (npx vite --port 5179). Uso: SALIDA=<carpeta> MARCA="Ruda Studio" node scripts/videos-a-mano/grabar-navegando-tienda.cjs
// Deja <carpeta>/pag/NNNN.jpg (la página, 390×714 a ×3), ar/NNNN.jpg y wa/NNNN.jpg (390×844 a ×3) y linea.json
// (tramos, teclado y toques). El video lo arma componer-navegando.py (barra de estado, barra de Safari y los toques).
const { chromium, devices } = require('playwright'); const fs = require('fs'); const path = require('path')
const FPS = 30, OUT = process.env.SALIDA, MARCA = process.env.MARCA || 'Ruda Studio', DSF = +(process.env.DSF || 3)
const BASE = 'http://localhost:5179/scripts/videos-a-mano/tienda-drip/'
for (const d of ['pag', 'ar', 'wa']) fs.mkdirSync(path.join(OUT, d), { recursive: true })
const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2)
const BARRA = 47 // la barra de estado del iPhone: la página empieza debajo
const TECLADO = `<div id="teclado" style="position:fixed;left:0;right:0;bottom:0;height:226px;background:#d1d3d9;z-index:99999;padding:8px 3px 0;box-sizing:border-box;font:400 22px -apple-system,'Inter Tight',sans-serif;color:#111;transform:translateY(100%)">
${[['q','w','e','r','t','y','u','i','o','p'], ['a','s','d','f','g','h','j','k','l','ñ'], ['⇧','z','x','c','v','b','n','m','⌫']].map((f, i) =>
  `<div style="display:flex;gap:6px;justify-content:center;margin-bottom:11px;padding:0 ${i === 1 ? 0 : 0}px">${f.map((k) =>
    `<span data-k="${k}" style="flex:${k === '⇧' || k === '⌫' ? 1.4 : 1};max-width:${k === '⇧' || k === '⌫' ? 44 : 33}px;height:42px;border-radius:5px;background:${k === '⇧' || k === '⌫' ? '#abb0ba' : '#fff'};box-shadow:0 1px 0 #898a8d;display:grid;place-items:center">${k}</span>`).join('')}</div>`).join('')}
<div style="display:flex;gap:6px;padding:0 3px"><span style="width:88px;height:42px;border-radius:5px;background:#abb0ba;box-shadow:0 1px 0 #898a8d;display:grid;place-items:center;font-size:16px">123</span><span style="flex:1;height:42px;border-radius:5px;background:#fff;box-shadow:0 1px 0 #898a8d;display:grid;place-items:center;font-size:16px">espacio</span><span style="width:88px;height:42px;border-radius:5px;background:#007aff;color:#fff;box-shadow:0 1px 0 #898a8d;display:grid;place-items:center;font-size:16px">ir</span></div></div>`

;(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
  const ctx = await b.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 714 }, screen: { width: 390, height: 844 }, deviceScaleFactor: DSF })
  const p = await ctx.newPage()
  const url = BASE + '?marca=' + encodeURIComponent(MARCA)
  await p.goto(url); await p.waitForTimeout(3000)
  await p.evaluate(() => fetch('/material/tienda-drip/bolso-chateau.glb').then((r) => r.arrayBuffer()))
  await p.clock.install({ time: new Date('2026-12-18T19:30:00') })
  await p.reload()
  await p.addStyleTag({ content: 'html{scroll-behavior:auto!important} .carta3d-sin-ar{display:none!important} .urbana-fila,.urbana-looks-fila{scroll-snap-type:none!important} .estudio3d canvas{filter:saturate(.8) sepia(.1) contrast(1.03)}' })
  await p.evaluate((h) => document.body.insertAdjacentHTML('beforeend', h), TECLADO)
  await p.evaluate(() => document.fonts.ready); await p.clock.runFor(800)

  const linea = { fps: FPS, tramos: [], teclado: [], toques: [] }
  let f = 0, tipo = 'pag', desde = 0
  const t = () => f / FPS
  const tramo = (nuevo) => { linea.tramos.push({ tipo, a: desde, b: f }); tipo = nuevo; desde = f }
  async function cuadro() {
    await p.clock.runFor(1000 / FPS)
    await p.evaluate((v) => { for (const a of document.getAnimations()) { if (a.__t0 == null) a.__t0 = v; a.pause(); a.currentTime = v - a.__t0 } }, f * 1000 / FPS)
    await p.screenshot({ path: `${OUT}/pag/${String(f).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 90 }); f++
  }
  const hasta = async (s) => { while (t() < s - 1e-6) await cuadro() }
  const centro = (sel, n = 0) => p.evaluate(([s, n]) => { const e = [...document.querySelectorAll(s)].filter((x) => x.getClientRects().length)[n]; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } }, [sel, n])
  const toque = (s, x, y) => linea.toques.push({ t: s, x, y: y + BARRA })
  async function tocar(sel, s, n = 0, accion = true) {
    await hasta(s - 0.2); const c = await centro(sel, n); toque(s, c.x, c.y); await hasta(s)
    if (accion) await p.evaluate(([q, n]) => [...document.querySelectorAll(q)].filter((x) => x.getClientRects().length)[n].click(), [sel, n])
  }
  async function desplazar(y1, a, b, el = null, eje = 'top', dedo = null) {
    await hasta(a)
    const k = eje === 'top' ? 'Top' : 'Left'
    const y0 = await p.evaluate(([e, k]) => (e ? document.querySelector(e)['scroll' + k] : scrollY), [el, k])
    const n = Math.max(1, Math.round((b - a) * FPS))
    for (let i = 1; i <= n; i++) {
      const v = y0 + (y1 - y0) * ease(i / n)
      await p.evaluate(([e, v, k]) => (e ? (document.querySelector(e)['scroll' + k] = v) : window.scrollTo(0, v)), [el, v, k])
      if (dedo) { const q = Math.min(1, (i / n) * 1.25); toque(t(), dedo[0] + (dedo[2] - dedo[0]) * q, dedo[1] + (dedo[3] - dedo[1]) * q) }
      await cuadro()
    }
  }
  // desplazar la página con el dedo: el dedo sube por el medio de la pantalla
  const bajar = (y1, a, b) => desplazar(y1, a, b, null, 'top', [200, 560, 200, 260])
  const subir = (y1, a, b) => desplazar(y1, a, b, null, 'top', [200, 220, 200, 520])
  const arriba = (sel, menos = 0) => p.evaluate(([s, m]) => document.querySelector(s).getBoundingClientRect().top + scrollY - m, [sel, menos])
  const centrar = (fila, item, n) => p.evaluate(([fs, is, n]) => { const el = document.querySelector(fs); const it = el.querySelectorAll(is)[n]; return it.offsetLeft + it.offsetWidth / 2 - el.clientWidth / 2 }, [fila, item, n])
  async function deslizarFila(fila, item, n, a, b) {
    const r = await p.evaluate((s) => { const x = document.querySelector(s).getBoundingClientRect(); return { y: x.y + x.height / 2 } }, fila)
    await desplazar(await centrar(fila, item, n), a, b, fila, 'left', [310, r.y, 90, r.y + 6])
  }
  async function arrastrar(x0, y0, x1, y1, a, b) {
    await hasta(a); await p.mouse.move(x0, y0); await p.mouse.down()
    const n = Math.round((b - a) * FPS)
    for (let i = 1; i <= n; i++) { const k = ease(i / n); const x = x0 + (x1 - x0) * k, y = y0 + (y1 - y0) * k; await p.mouse.move(x, y); toque(t(), x, y); await cuadro() }
    await p.mouse.up()
  }
  async function teclado(arriba, s) {
    await hasta(s); linea.teclado.push({ t: s, arriba })
    for (let i = 1; i <= 8; i++) { await p.evaluate(([v]) => (document.getElementById('teclado').style.transform = `translateY(${v}%)`), [arriba ? 100 - (100 * ease(i / 8)) : 100 * ease(i / 8)]); await cuadro() }
  }
  async function escribir(texto, s0, paso) {
    let s = s0
    for (let i = 0; i < texto.length; i++, s += paso) {
      await hasta(s - 0.15); const c = await centro(`#teclado [data-k="${texto[i]}"]`); toque(s, c.x, c.y); await hasta(s)
      await p.evaluate((v) => { const el = document.querySelector('.urbana-menu-buscar input'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })) }, texto.slice(0, i + 1))
    }
  }

  // A · la portada
  await hasta(2.6)
  // B · Ver la colección: baja al perchero
  await tocar('.urbana-portada-botones button', 2.6, 0, false)
  await desplazar(await arriba('#coleccion', 52), 2.75, 3.75)
  // C · el perchero, deslizando de prenda en prenda
  const fila = '.urbana-fila', prenda = '.urbana-prenda'
  for (const [n, s] of [[1, 5.2], [2, 6.7], [3, 8.2], [4, 9.7]]) await deslizarFila(fila, prenda, n, s, s + 0.85)
  // D · el buscador: menú, "bol" y el bolso
  await tocar('[aria-label="Abrir el menú"]', 11.3)
  await tocar('.urbana-menu-buscar input', 12.4, 0, false)
  await teclado(true, 12.45)
  await escribir('bol', 13.1, 0.3)
  await tocar('.urbana-menu-item', 14.7, 0, false)
  await teclado(false, 14.75)
  await p.evaluate(() => document.querySelector('.urbana-menu-item').click())
  // E · la ficha abre con la foto; toca 3D y el bolso aparece en 3D: girarlo, Detalle, fondos y volver
  await tocar('.tienda3d-pastilla', 17.3, 0)
  while (!(await p.$('.estudio3d-barra'))) await cuadro()
  console.log('3D listo en', t().toFixed(2))
  await hasta(19.0)
  // en el iPhone aparece "Ver en tu casa" (acá no hay realidad aumentada: se pone el mismo botón)
  await p.evaluate(() => { const e = document.querySelector('.estudio3d'); if (e && !e.querySelector('.carta3d-ar')) e.insertAdjacentHTML('beforeend', '<button class="carta3d-ar">Ver en tu casa</button>') })
  await arrastrar(300, 215, 100, 235, 20.0, 21.1)
  await tocar('.estudio3d-vista', 22.2, 2)
  await arrastrar(120, 230, 280, 215, 23.5, 24.3)
  await tocar('.estudio3d-fondo', 25.4, 1)
  await tocar('.estudio3d-fondo', 26.8, 2)
  await tocar('.estudio3d-fondo', 28.2, 0)
  await tocar('.estudio3d-vista', 29.0, 0)
  // F · Ver en tu casa (simulado aparte)
  await tocar('.carta3d-ar', 30.4, 0, false)
  const A0 = 30.6; await hasta(A0); tramo('ar')
  const AR = 15.7; linea.ar = { a: A0, dur: AR }
  for (let i = 0; i <= 14; i++) { const k = ease(i / 14); linea.toques.push({ t: A0 + 3.7 + 1.4 * i / 14, x: 270 - 130 * k, y: 600 + 8 * k }) }
  linea.toques.push({ t: A0 + 15.2, x: 38, y: 80 })
  f = Math.round((A0 + AR) * FPS); tramo('pag')
  // G · de vuelta en la ficha: baja a ver precio, compra y ficha; sube y cierra
  await desplazar(430, 47.0, 48.2, '.tienda3d-velo', 'top', [200, 560, 200, 260])
  await desplazar(0, 49.0, 49.6, '.tienda3d-velo', 'top', [200, 260, 200, 520])
  await tocar('.tienda3d-cerrar', 50.1)
  // H · Probate el look: pasa al segundo y baja a sus prendas
  await bajar(await arriba('#looks', 52), 50.7, 51.8)
  await deslizarFila('.urbana-looks-fila', '.urbana-look', 1, 52.8, 53.6)
  await bajar(await arriba('.urbana-looks-panel', 60), 54.4, 55.3)
  // I · el catálogo: filtro Camperas, Todo y bajar por la grilla
  await bajar(await arriba('#catalogo', 52), 56.6, 57.8)
  await tocar('.urbana-pastilla', 58.8, 2)
  await tocar('.urbana-pastilla', 60.4, 0)
  await bajar((await arriba('#catalogo', 52)) + 520, 61.1, 62.2)
  // J · vuelve al look y lo compra por WhatsApp (simulado aparte)
  await subir(await arriba('.urbana-looks-panel', 60), 63.2, 64.6)
  await tocar('.urbana-looks-panel .urbana-boton', 65.4, 0, false)
  linea.texto = await p.evaluate(() => decodeURIComponent(new URL(document.querySelector('.urbana-looks-panel .urbana-boton').href).searchParams.get('text')))
  await hasta(65.6); tramo('wa')
  const WA = 7.4; linea.wa = { a: 65.6, dur: WA }
  linea.toques.push({ t: 65.6 + 2.2, x: 365, y: 803 })
  f = Math.round((65.6 + WA) * FPS); tramo('fin')
  linea.cuadros = f
  fs.writeFileSync(`${OUT}/linea.json`, JSON.stringify(linea))
  await b.close()

  // los tramos simulados, cada uno con su render(t)
  const b2 = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
  const p2 = await (await b2.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: DSF })).newPage()
  for (const [dir, pag, seg] of [['ar', 'ar.html', linea.ar], ['wa', `wa.html?marca=${encodeURIComponent(MARCA)}&texto=${encodeURIComponent(linea.texto)}`, linea.wa]]) {
    await p2.goto(BASE + pag); await p2.waitForTimeout(3000); await p2.evaluate(() => window.listo)
    const a = Math.round(seg.a * FPS), n = Math.round(seg.dur * FPS)
    for (let i = 0; i < n; i++) {
      await p2.evaluate((s) => window.render(s), i / FPS)
      await p2.screenshot({ path: `${OUT}/${dir}/${String(a + i).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 90 })
    }
  }
  console.log('cuadros', linea.cuadros); await b2.close()
})()
