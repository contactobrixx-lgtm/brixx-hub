// node tramos.cjs salida.mp4 "13-21.5,67-83,85-90,101-107.5"  (con preparar.sh ya corrido y la copia servida en http://localhost:8766)
const { chromium } = require('playwright'); const { spawn } = require('child_process');
(async()=>{const [sal,tr]=process.argv.slice(2);const fps=30;const b=await chromium.launch();
const pg=await b.newPage({viewport:{width:1080,height:1920}});
await pg.goto('http://localhost:8766/material/reel-explica/escenas.html?formato=vertical');
await pg.waitForFunction(()=>window.listo,null,{timeout:20000});
const ff=spawn('ffmpeg',['-y','-f','image2pipe','-framerate',''+fps,'-i','-','-vf','scale=720:1280','-c:v','libx264','-crf','24','-pix_fmt','yuv420p','-movflags','+faststart',sal],{stdio:['pipe','ignore','inherit']});
for(const r of tr.split(',')){const [a,z]=r.split('-').map(Number);for(let t=a;t<z;t+=1/fps){await pg.evaluate(t=>render(t),t);const buf=await pg.screenshot({type:'jpeg',quality:88});if(!ff.stdin.write(buf))await new Promise(r=>ff.stdin.once('drain',r));}console.log('tramo',r)}
ff.stdin.end();await new Promise(r=>ff.on('close',r));await b.close();})();
