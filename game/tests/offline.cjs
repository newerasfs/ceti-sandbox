// Service worker upgrade and offline coverage. Separate from the normal blocked fixture.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const run=require('./browser.cjs');
const source=fs.readFileSync(path.resolve(__dirname,'../sw.js'),'utf8');
let build=1,interrupt=false;
const hits=new Map();
function serve(req,res){
 const pathname=req.url.split('?')[0];hits.set(pathname,(hits.get(pathname)||0)+1);
 if(pathname==='/sw.js'){
   res.setHeader('content-type','text/javascript');
   res.setHeader('cache-control','no-store');
   res.end(source.replace('ceti-perf-7','test-'+build));return true;
 }
 if(interrupt&&pathname==='/js/clock.js'){res.writeHead(503);res.end();return true}
}
run(async page=>{
 page.setDefaultTimeout(120000);
 await page.evaluate(async()=>{await navigator.serviceWorker.ready});
 const url='assets/planets/earth/manifest.json';
 const count=()=>page.evaluate(async()=>Object.fromEntries(await Promise.all((await caches.keys()).map(async key=>
   [key,(await (await caches.open(key)).keys()).length]))));
 const before=await count();
 assert.equal(Object.keys(before).length,1);assert.equal(Object.values(before)[0],185);
 const fetchWorld=()=>page.evaluate(async url=>(await (await fetch(url)).json()).assets.length,url);
 assert.equal(await fetchWorld(),90);
 await page.waitForFunction(async url=>!!(await caches.match(url)),url);
 const prior=hits.get('/'+url);
 assert.equal(await fetchWorld(),90);assert.equal(hits.get('/'+url),prior);
 const update=()=>page.evaluate(async()=>{
   const r=await navigator.serviceWorker.ready;
   const pending=new Promise(resolve=>r.addEventListener('updatefound',()=>{
     const w=r.installing;
     w.addEventListener('statechange',()=>{if(['activated','redundant'].includes(w.state))resolve(w.state)});
   },{once:true}));
   await r.update();return pending;
 });
 build++;interrupt=true;
 assert.equal(await update(),'redundant');
 const rollback=await count();assert.ok(Object.keys(rollback)[0].endsWith('test-1'));
 build++;interrupt=false;
 assert.equal(await update(),'activated');
 const after=await count();assert.equal(Object.keys(after).length,1);
 assert.ok(Object.keys(after)[0].endsWith('test-3'));assert.equal(Object.values(after)[0],186);
 await page.context().setOffline(true);
 await page.reload({waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>!!document.querySelector('#startOrbit')?.onclick);
 await page.evaluate(()=>document.querySelector('#startOrbit').click());
 await page.waitForFunction(()=>!document.body.classList.contains('opening'));
 assert.equal(await fetchWorld(),90);
 assert.equal(await page.evaluate(()=>B.length),40);
 console.log({before,rollback,after,offline:true});
},{serviceWorkers:'allow',serve}).catch(e=>{console.error(e);process.exitCode=1});
