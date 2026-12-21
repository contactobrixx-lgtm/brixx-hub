const { chromium } = require('playwright');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:400,height:400}});
await p.setContent(`<body style="margin:0;background:#fff;display:flex;align-items:center;justify-content:center;height:400px;font-family:Arial Black,Arial,sans-serif"><div style="text-align:center;color:#1b1f2a"><div style="font:900 150px/1 Arial Black,Arial;letter-spacing:-8px">P<span style="color:#ff7a1a">·</span>C</div><div style="font:700 30px Arial;letter-spacing:6px;margin-top:8px">PUNTO CEL</div></div></body>`);
await p.screenshot({path:process.argv[2]});await b.close()})();
