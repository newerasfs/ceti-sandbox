// Exercise transfer errors after successful construction, separately from
// the no-Worker browser fixture. Both queues must settle via local fallback.
const assert=require('node:assert/strict');
require('./browser.cjs')(async page=>{
 const out=await page.evaluate(async()=>{
   const earth=B.find(b=>b.name==='Earth');
   focusStart(earth);SurveyFlight.quickLand(earth);
   await Promise.race([
     Promise.all([FieldModels.current.promise,...B.map(b=>b.atlas?.job)]),
     new Promise((_,reject)=>setTimeout(()=>reject(Error('worker fallback timeout')),60000))
   ]);
   const pack=FieldModels.current;
   return {failures,entries:pack.entries.length,models:pack.models.size,worker:!!pack.worker,
     width:earth.atlas.grid?.w,pending:Observatory.queued};
 });
 console.log(out);
 assert.ok(out.failures.maps>0&&out.failures.species>0);
 assert.equal(out.entries,90);assert.equal(out.models,270);assert.equal(out.worker,false);
 assert.equal(out.pending,0);assert.ok(out.width>=1024);
},{setup:()=>{
 const Native=window.Worker;
 window.failures={maps:0,species:0};
 window.Worker=class {
   constructor(url,options){
     if(String(url).endsWith('map-worker.js'))this.kind='maps';
     else if(String(url).endsWith('species.js'))this.kind='species';
     else return new Native(url,options);
   }
   postMessage(){
     setTimeout(()=>{
       if(this.stopped)return;
       failures[this.kind]++;
       if(this.kind==='maps')this.onerror(new ErrorEvent('error',{message:'injected failure'}));
       else this.onmessageerror?.(new MessageEvent('messageerror'));
     },1);
   }
   terminate(){this.stopped=true}
 };
}}).catch(e=>{console.error(e);process.exitCode=1});
