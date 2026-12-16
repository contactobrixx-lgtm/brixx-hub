// Arma el video cuadro por cuadro: abre escenas.html (servida en http://localhost:8765, por ejemplo con
// "cd public && python3 -m http.server 8765"), llama a render(t) y le pasa cada captura a ffmpeg (H.264, sin audio).
// node scripts/videos-a-mano/render.cjs horizontal|vertical salida.mp4 [fps] — PAGINA=<carpeta de public/material> elige el video (por defecto video-nueve, estilo Eddie's;
// si render(t) devuelve una promesa, espera a que cargue el cuadro de la grabación del celular).
const { chromium } = require('playwright');
const { spawn } = require('child_process');
(async () => {
  const [formato, salida, fps = '30', escala = '1'] = process.argv.slice(2);
  const V = formato === 'vertical'; const b = await chromium.launch();
  const pg = await b.newPage({ viewport: V ? { width: 1080, height: 1920 } : { width: 1920, height: 1080 } });
  await pg.goto(`http://localhost:8765/material/${process.env.PAGINA || 'video-nueve'}/escenas.html${V ? '?formato=vertical' : ''}`);
  await pg.waitForFunction(() => window.listo, null, { timeout: 20000 });
  const D = await pg.evaluate(() => window.DURACION); const n = Math.ceil(D * +fps);
  const w = V ? 1080 : 1920, h = V ? 1920 : 1080;
  const ff = spawn('ffmpeg', ['-y','-f','image2pipe','-framerate',fps,'-i','-','-vf',`scale=${w*escala}:${h*escala}`,'-c:v','libx264','-preset','medium','-crf','20','-pix_fmt','yuv420p','-movflags','+faststart',salida], { stdio: ['pipe','ignore','inherit'] });
  for (let i = 0; i < n; i++) {
    await pg.evaluate(t => render(t), i / +fps);
    const buf = await pg.screenshot({ type: 'jpeg', quality: 92 });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if (i % 300 === 0) console.log(formato, i, '/', n);
  }
  ff.stdin.end(); await new Promise(r => ff.on('close', r)); await b.close(); console.log('listo', salida, D);
})();
