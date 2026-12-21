const { chromium } = require('playwright'); const fs=require('fs')
const dir=process.argv[2], mat=process.argv[3], solo=process.argv[4]
const U=[['1A','1 dorm · 48 m²','US$ 92.000','ok','Disponible'],['2B','2 dorm · 71 m²','US$ 134.000','pend','Reservada'],['4B','2 dorm · 74 m²','US$ 139.000','ok','Disponible'],['6A','3 dorm · 98 m²','US$ 188.000','urg','Vendida']]
  .map(u=>`<div style='display:flex;align-items:center;gap:16px;padding:14px 18px;border-radius:14px;background:#f4f6fb'><b style='font-size:24px;width:56px'>${u[0]}</b><span style='flex:1;font-size:20px;color:#555'>${u[1]}</span><b style='font-size:22px'>${u[2]}</b><span class='pill ${u[3]}'>${u[4]}</span></div>`).join('')
const CPA=[['Precio de venta','$45.900'],['Costo del producto','− $22.000'],['Envío y comisiones','− $6.300'],['Ganancia mínima (10%)','− $4.600']].map(r=>`<div style='display:flex;justify-content:space-between;padding:12px 0;border-bottom:1px solid #eee'><span style='color:#555'>${r[0]}</span><b>${r[1]}</b></div>`).join('')+`<div style='display:flex;justify-content:space-between;align-items:center;margin-top:20px;background:#2D61FE;color:#fff;border-radius:18px;padding:22px 26px'><span style='font-weight:700'>Podés pagar por venta hasta</span><b style='font-size:40px'>$13.000</b></div>`
const CAL=['L','M','M','J','V','S','D'].map(d=>`<div style='text-align:center;font-size:18px;color:#999;font-weight:700'>${d}</div>`).join('')+Array.from({length:28},(_,i)=>`<div style='height:96px;border-radius:12px;background:#f2f3f6;padding:8px;font-size:17px;color:#999;font-weight:600'>${i+1}${[2,9].includes(i)?"<div style='margin-top:10px;height:44px;border-radius:8px;background:#dfe3ec'></div>":''}${i===20?"<div style='margin-top:10px;font-size:30px;text-align:center'>?</div>":''}</div>`).join('')
;(async()=>{
  const S=JSON.parse(fs.readFileSync(dir+'/gen/slides.json','utf8'))
  const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1080,height:1350}})
  await p.goto('file://'+dir+'/gen/slides.html'); await p.waitForTimeout(1500)
  fs.mkdirSync(dir+'/slides',{recursive:true})
  for(const [n,arr] of Object.entries(S)){ if(solo&&solo!==n)continue
    for(let i=0;i<arr.length;i++){
      let js=JSON.stringify(arr[i]).replace(/"M\//g,'"file://'+mat+'/').replace(/"C\//g,'"file://'+dir+'/cap/').replace('%U%',U).replace('%CPA%',CPA).replace('%CAL%',CAL)
      await p.evaluate(o=>window.pintar(o),JSON.parse(js)); await p.waitForTimeout(250)
      await p.screenshot({path:`${dir}/slides/post-${n}-${i+1}.jpg`,type:'jpeg',quality:88})
    }}
  await b.close()
})()
