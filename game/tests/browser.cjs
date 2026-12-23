const {chromium,devices}=require('playwright');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const formats={'.js':'text/javascript','.html':'text/html','.css':'text/css','.svg':'image/svg+xml','.jpg':'image/jpeg','.png':'image/png','.json':'application/json','.ttf':'font/ttf'};
module.exports=async function run(check,{setup,seed,serviceWorkers="block",beforeStart,serve}={}){
 const server=http.createServer((req,res)=>{
   if(serve?.(req,res))return;
   const file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
   if(!file.startsWith(root+path.sep)){res.writeHead(403);return res.end()}
   fs.readFile(file,(err,bytes)=>{
     if(err){res.writeHead(404);res.end();return}
     res.setHeader('content-type',formats[path.extname(file)]||'application/octet-stream');
     res.end(req.method==='HEAD'?null:bytes);
   });
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 let browser;
 try{
   browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,
     args:process.env.GPU==='native'?[]:['--disable-gpu-watchdog','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
   const device=process.env.MOBILE?devices['Pixel 5']:{
     viewport:{width:process.env.DESKTOP?960:720,height:process.env.DESKTOP?540:340},
     hasTouch:!process.env.DESKTOP
   };
   const page=await browser.newPage({...device,serviceWorkers,reducedMotion:'reduce'});
   if(setup)await page.addInitScript(setup,seed);
   const errors=[];
   page.on('pageerror',e=>{errors.push(e.message);console.error(e)});
   page.on('console',m=>{
     if(m.type()==='error'&&!m.text().includes('404')){errors.push(m.text());console.error(m.text().slice(0,2000))}
     if(m.type()==='warning'&&/WebGL|shader|thermo/i.test(m.text()))console.warn(m.text().slice(0,500));
   });
   await page.goto('http://127.0.0.1:'+server.address().port+'/index.html');
   await page.waitForFunction(()=>!!document.querySelector('#startOrbit')?.onclick);
   if(beforeStart)await beforeStart(page);
   await page.evaluate(()=>document.querySelector('#startOrbit').click());
   await page.waitForFunction(()=>!document.body.classList.contains('opening'),null,{timeout:240000});
   await page.evaluate(()=>{cancelAnimationFrame(frameRequest);paused=true});
   await check(page);
   if(errors.length)throw Error(errors.length+' runtime or shader errors');
 }finally{await browser?.close();server.close()}
};
