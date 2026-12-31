// node scripts/tienda-elit/generar.cjs  → modelos y fotos de public/material/tienda-elit/ (levanta vite solo)
const { chromium } = require('playwright'), { spawn, execFileSync } = require('child_process'), fs = require('fs'), path = require('path')
const raiz = path.join(__dirname, '../..'), sal = path.join(raiz, 'public/material/tienda-elit'), tmp = fs.mkdtempSync('/tmp/elit-')
;(async () => {
  const v = spawn('npx', ['vite', '--port', '5188', '--strictPort'], { cwd: raiz, stdio: 'ignore', detached: true })
  try {
    const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage()
    p.on('pageerror', e => console.log('ERROR', e.message))
    for (let i = 0; ; i++) { try { await p.goto('http://localhost:5188/scripts/tienda-elit/modelos.html'); break } catch (e) { if (i > 40) throw e; await new Promise(r => setTimeout(r, 500)) } }
    await p.waitForFunction('window.listo', null, { timeout: 60000 })
    const foto = async (nombre, id, o, ancho) => {
      const f = path.join(tmp, nombre + '.png'); fs.writeFileSync(f, Buffer.from(await p.evaluate(([i, x]) => window.render(i, x), [id, o]), 'base64'))
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', f, '-vf', `scale=${ancho}:-1:flags=lanczos`, '-c:v', 'libwebp', '-quality', '88', path.join(sal, nombre + '.webp')])
    }
    for (const id of ['casa5', 'casa10', 'comercio', 'empresa']) {
      await foto(id, id, { W: 2000, H: 2000 }, 1000)
      const e = await p.evaluate(i => window.exportar(i), id)
      fs.writeFileSync(path.join(sal, id + '.glb'), Buffer.from(e.glb, 'base64')); fs.writeFileSync(path.join(sal, id + '.usdz'), Buffer.from(e.usdz, 'base64'))
      console.log(id, 'cm', e.cm.join(' × '))
    }
    await foto('despiece', 'despiece', { W: 2800, H: 1700, yaw: 0.98, pitch: 0.2, margen: 1.04 }, 1600)
    await b.close()
  } finally { process.kill(-v.pid) }
})()
