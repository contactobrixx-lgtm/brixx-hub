const { chromium } = require('playwright'); const fs=require('fs')
;(async()=>{const dir=process.argv[2]; const items=JSON.parse(process.argv[3])
 const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1080,height:1350}})
 await p.goto('file://'+dir+'/gen/slides.html'); await p.waitForTimeout(1200)
 for(const [file,x] of items){ await p.evaluate(o=>window.pintar(o),x); await p.waitForTimeout(250); await p.screenshot({path:file}) }
 await b.close()})()
