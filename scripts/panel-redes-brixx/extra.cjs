const { chromium } = require('playwright')
;(async()=>{const d=process.argv[2];const b=await chromium.launch();const p=await b.newPage({viewport:{width:1200,height:1200}})
await p.goto('file://'+d+'/gen/extra.html');await p.locator('#hero').screenshot({path:d+'/images/hero.jpg',type:'jpeg',quality:90})
await p.locator('#logo').screenshot({path:d+'/images/logo_white.png',omitBackground:true});await b.close()})()
