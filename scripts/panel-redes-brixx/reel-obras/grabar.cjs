const { chromium } = require('playwright');
(async()=>{const out=process.argv[2];const b=await chromium.launch();const p=await b.newPage({viewport:{width:438,height:900},deviceScaleFactor:2});
await p.goto('http://localhost:5199/',{waitUntil:'networkidle'});await p.waitForTimeout(2000);
const [top,alto]=await p.evaluate(()=>{const e=document.querySelector('.demo-rec');return [e.getBoundingClientRect().top+scrollY,e.offsetHeight-innerHeight]});
const N=540, U=5.12, s=x=>x*x*(3-2*x);
for(let i=0;i<N;i++){const u=U*i/(N-1);const k=Math.floor(u);const P=0.14+k+s(u-k);
 await p.evaluate(y=>scrollTo(0,y),top+alto*(P-0.14)/5.2);
 await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 await p.evaluate(()=>Promise.all([...document.querySelectorAll('video')].map(v=>v.seeking?new Promise(r=>v.addEventListener('seeked',r,{once:true})):1)));
 await p.waitForTimeout(25);
 const r=await p.evaluate(()=>{const b=document.querySelector('.demo-rec-marco').getBoundingClientRect();return {x:b.x,y:b.y,width:b.width,height:b.height}});
 if(i===0)console.log(JSON.stringify(r));
 await p.screenshot({path:`${out}/f${String(i).padStart(4,'0')}.jpg`,type:'jpeg',quality:92,clip:r});}
await b.close()})()
