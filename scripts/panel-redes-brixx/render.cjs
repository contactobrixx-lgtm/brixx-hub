const { chromium } = require('playwright'); const fs=require('fs'); const path=require('path')
;(async()=>{
  const dir=process.argv[2], mat=process.argv[3]; const posts=JSON.parse(fs.readFileSync(dir+'/gen/posts.json'))
  const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1080,height:1350}})
  await p.goto('file://'+dir+'/gen/post.html'); await p.waitForTimeout(1500)
  for(const x of posts){ const bg=x.bg?'file://'+mat+'/'+x.bg:''; await p.evaluate(o=>window.pintar(o),{...x,bg}); await p.waitForTimeout(300)
    await p.screenshot({path:`${dir}/images/post-${String(x.n).padStart(2,'0')}.jpg`,type:'jpeg',quality:90}) }
  await b.close()
})()
