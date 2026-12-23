// Follow-up to probe.cjs. Alternate populations in the same warmed VM, with
// a single CPU clock per sample and no rendering during the measured series.
const run=require('./browser.cjs');
const assert=require('node:assert/strict');
run(async page=>{
 const cdp=await page.context().newCDPSession(page);
 // The shell has submitted the first scene and starts map promotions.
 // Drain that work before measuring CPU throughput on a software renderer.
 await page.evaluate(async()=>{
   await Promise.all(B.map(b=>b.atlas?.job));
   const gl=R.getContext();
   if(R.capabilities.isWebGL2){
     const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);gl.flush();
     while(gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED)
       await new Promise(r=>setTimeout(r,16));
     gl.deleteSync(fence);
   }
 });
 const series=[];
 for(let pass=0;pass<3;pass++)for(const n of [[0,512,2048],[512,2048,0],[2048,0,512]][pass]){
   await page.evaluate(async n=>{
     Math.random=SurveyField.random(1024);
     solar();await Promise.all(B.map(b=>b.atlas?.job));
     const b=B.find(b=>b.name==='Earth'),p=V3(),v=V3();
     for(let i=0;i<n;i++){
       const r=b.vr*(2.1+(i%29)*.06),a=i*2.399963;
       p.set(r*Math.cos(a),0,r*Math.sin(a));
       v.set(p.z,0,-p.x).multiplyScalar(Math.sqrt(G*b.m/r**3)).add(b.vel);
       pgxPacket(b,p.add(b.pos),v,1e-14,1050,[.6,.3,.1],true,null,0);
     }
     for(let j=0;j<90;j++)advanceSimulation(1/60,6e-8);
   },n);
   await cdp.send('HeapProfiler.collectGarbage');
   const timing=await page.evaluate(()=>{
     const samples=[],initial=[B.length,nd,FRG.used,RNG.list.length];
     for(let j=0;j<300;j++){
       const start=performance.now(),dt=advanceSimulation(1/60,6e-8);
       samples.push([performance.now()-start,dt,simClock.steps]);
     }
     return {initial,samples};
   });
   assert.deepEqual(timing.initial,[40,3980,n,4]);
   assert.ok(timing.samples.every(([,dt,steps])=>Math.abs(dt-1e-9)<1e-23&&steps===1));
   series.push({pass,n,...timing});
 }
 console.log(JSON.stringify(series));
}).catch(e=>{console.error(e);process.exitCode=1});
