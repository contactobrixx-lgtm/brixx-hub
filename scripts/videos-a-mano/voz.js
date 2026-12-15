// Voz de un video hecho a mano a partir de lo que devuelve la herramienta generar_voz del conector del hub
// (la clave de ElevenLabs queda en Supabase: nadie necesita la suya).
//
// 1) En Claude Code, con el conector brixx_hub: generar_voz con los textos de NARRACION (en orden) y guardar
//    el JSON que devuelve en un archivo, por ejemplo voz.json.
// 2) node scripts/videos-a-mano/voz.js voz.json public/material/<video>/   → baja los MP3, escribe tiempos.json
//    en esa carpeta (lo lee escenas.html) y arma voz.wav (todas las escenas con sus pausas) en la carpeta actual.
// 3) node scripts/videos-a-mano/render.js horizontal sin-audio.mp4  (y vertical) y después ffmpeg para sumar voz.wav.
// Los tiempos tienen que coincidir con estimar() de escenas.html: primera escena en 0,6 s y 0,35 s entre escenas.
const fs = require('fs'); const { execFileSync } = require('child_process')
const [entrada, carpeta] = process.argv.slice(2)
const PAUSA = 0.35, INICIO = 0.6
const dur = (f) => +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString()
;(async () => {
  const { escenas } = JSON.parse(fs.readFileSync(entrada, 'utf8'))
  const T = []; const partes = []; let t = INICIO
  for (let i = 0; i < escenas.length; i++) {
    const f = `escena-${i}.mp3`
    if (!fs.existsSync(f)) {
      const r = await fetch(escenas[i].url)
      if (!r.ok) throw new Error(`No se pudo bajar la escena ${i}: ${r.status}`)
      fs.writeFileSync(f, Buffer.from(await r.arrayBuffer()))
    }
    const d = dur(f)
    T.push({ inicio: t, fin: t + d, palabras: escenas[i].palabras.map(([w, t0, t1]) => ({ w, t0: t + t0, t1: t + t1 })) })
    partes.push([f, t]); t += d + PAUSA
  }
  fs.writeFileSync(`${carpeta.replace(/\/$/, '')}/tiempos.json`, JSON.stringify(T))
  const total = T[T.length - 1].fin + 2.4
  const args = ['-y']; partes.forEach(([f]) => args.push('-i', f))
  const fl = partes.map(([, s], k) => `[${k}]adelay=${Math.round(s * 1000)}|${Math.round(s * 1000)}[a${k}]`).join(';') +
    ';' + partes.map((_, k) => `[a${k}]`).join('') + `amix=inputs=${partes.length}:normalize=0,apad,atrim=0:${total}[o]`
  execFileSync('ffmpeg', [...args, '-filter_complex', fl, '-map', '[o]', '-ar', '44100', 'voz.wav'], { stdio: 'ignore' })
  console.log('listo', total.toFixed(2), 's')
})().catch((e) => { console.error(e.message); process.exit(1) })
