// Opt-in only. Run from the repository root with CHROMIUM set. JSON lines on stdout.
const run=require('./browser.cjs');
const {execFileSync}=require('node:child_process');
const revision=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const seed=1024;
function setup(seed){
 let x=seed;
 Math.random=()=>((x=Math.imul(x,1664525)+1013904223>>>0)/4294967296);
 window.longTasks=[];
 new PerformanceObserver(list=>longTasks.push(...list.getEntries().map(e=>[e.startTime,e.duration])))
   .observe({type:'longtask',buffered:true});
}
async function probe(page){
 const cdp=await page.context().newCDPSession(page);
 const env=await page.evaluate(()=>{
   const gl=R.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');
   return {ua:navigator.userAgent,renderer:ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),
     touch:Pilot.touch,tier:renderTier.level,viewport:[innerWidth,innerHeight],dpr:devicePixelRatio,
     buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],startup:performance.now(),
     first:sel?.name,resources:performance.getEntriesByType('resource').map(e=>[e.name.split('/').pop(),e.startTime,e.duration,e.transferSize])};
 });
 const warm=await page.evaluate(async()=>{
   focusStart(B.find(b=>b.name==='Mars'));cam.o.setScalar(0);C.updateMatrixWorld();
   PlanetAtlas.request(sel);await sel.atlas.job;
   clk.getDelta=()=>1/60;
   for(let i=0;i<3;i++){frm();await new Promise(requestAnimationFrame)}
   return performance.now();
 });
 await cdp.send('HeapProfiler.collectGarbage');
 const startHeap=await cdp.send('Runtime.getHeapUsage');
 const graphics=await page.evaluate(async frames=>{
   const gl=R.getContext(),ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');
   const old={},queries=[],samples=[],marks=[];
   let counters;
   for(const name of ['readPixels','bufferData','bufferSubData','texImage2D','renderbufferStorage','compileShader']){
     old[name]=gl[name];
     gl[name]=function(...args){
       counters[name]++;
       if(name==='readPixels'&&typeof args[6]!=='number')counters.blocking++;
       if(name.startsWith('buffer')){
         const v=args[name==='bufferData'?1:2];
         counters.upload+=v?.byteLength?(args[4]?args[4]*v.BYTES_PER_ELEMENT:v.byteLength):0;
       }
       return old[name].apply(this,args);
     };
   }
   const reset=()=>counters={readPixels:0,blocking:0,upload:0,bufferData:0,bufferSubData:0,texImage2D:0,renderbufferStorage:0,compileShader:0};
   const auto=R.info.autoReset;R.info.autoReset=false;
   try{
     let last=await new Promise(requestAnimationFrame);
     for(let i=0;i<frames;i++){
       reset();R.info.reset();
       const q=ext&&gl.createQuery();
       if(q)gl.beginQuery(ext.TIME_ELAPSED_EXT,q);
       const t=performance.now();frm();
       const cpu=performance.now()-t;
       if(q){gl.endQuery(ext.TIME_ELAPSED_EXT);queries.push(q)}
       const now=await new Promise(requestAnimationFrame);
       samples.push({...counters,...R.info.render,...R.info.memory,interval:now-last,cpu});
       last=now;
     }
     if(ext){
       const disjoint=gl.getParameter(ext.GPU_DISJOINT_EXT);
       queries.forEach((q,i)=>{
         if(!disjoint&&gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE))
           samples[i].gpu=gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6;
         gl.deleteQuery(q);
       });
     }
     // Separate forced-capture diagnostic, excluded from frame percentiles.
     for(const name of ['Mars','Jupiter']){
       reset();const b=B.find(b=>b.name===name),t=performance.now();
       renderMapGlobe(b);
       marks.push({name,submit:performance.now()-t,...counters});
     }
   }finally{R.info.autoReset=auto;Object.assign(gl,old)}
   return {samples,marks,timer:!!ext};
 },Number(process.env.FRAMES||8));
 const fields=await page.evaluate(async()=>{
   $('field-density').value='0';
   const b=B.find(b=>b.name==='Earth');focusStart(b);
   const start=performance.now();SurveyFlight.quickLand(b);
   const pack=FieldModels.current;await pack?.promise;
   const buffers=new Set();
   function count(obj){
     if(ArrayBuffer.isView(obj))buffers.add(obj.buffer);
     else if(obj&&typeof obj==='object')Object.values(obj).forEach(count);
   }
   if(pack)for(const model of pack.models.values())count(model);
   const out={ms:performance.now()-start,entries:pack?.entries.length||0,models:pack?.models.size||0,
     geometry:[...buffers].reduce((s,b)=>s+b.byteLength,0),sheets:[pack?.texture,pack?.depthSheet].reduce((s,t)=>s+(t?.image.data?.byteLength||0),0)};
   SurveyFlight.leave(true);return out;
 });
 const stages=await page.evaluate(async seed=>{
   // Rebuild with the same random stream for each population.
   const output=[];
   for(const n of [0,512,2048]){
     Math.random=SurveyField.random(seed);
     const t=performance.now();solar();const rebuild=performance.now()-t;
     const b=B.find(b=>b.name==='Earth'),p=V3(),v=V3();
     for(let i=0;i<n;i++){
       const r=b.vr*(2.1+(i%29)*.06),a=i*2.399963;
       p.set(r*Math.cos(a),0,r*Math.sin(a));
       v.set(p.z,0,-p.x).multiplyScalar(Math.sqrt(G*b.m/r**3)).add(b.vel);
       pgxPacket(b,p.add(b.pos),v,1e-14,1050,[.6,.3,.1],true,null,0);
     }
     const initial=[B.length,nd,FRG.used,RNG.list.length];
     for(let j=0;j<20;j++)advanceSimulation(1/60,6e-8);
     const samples=[];
     for(let j=0;j<90;j++){
       const start=performance.now(),dt=advanceSimulation(1/60,6e-8);
       samples.push([performance.now()-start,dt,simClock.steps,simClock.mode]);
     }
     output.push({n,initial,rebuild,budget:WARP.budget,samples});
     await new Promise(resolve=>setTimeout(resolve,20));
   }
   return output;
 },seed);
 const isolated=await page.evaluate(()=>{
   clear();
   const out=[];
   function measure(fn){
     for(let j=0;j<10;j++)fn();
     return Array.from({length:31},()=>{const t=performance.now();fn();return performance.now()-t});
   }
   for(const n of [32,40,64,128,256]){
     while(B.length<n){
       const j=B.length;
       B.push({shell:{id:j+1},pos:V3(10*j,j%3,j%5),vel:V3(0,j%7,0),vr:.01,m:1e-6*(1+j%4)});
     }
     const record={n,coll:measure(()=>coll(1e-9))};
     if(n===40||n===128||n===256){
       for(let i=0;i<6000;i++){
         const b=B[i%n];
         addD(V3().copy(b.pos).addScalar(.025),V3(1,-2,3),182,1e-16);
         pgxDust.belt[i]=0;pgxDust.state[i]=CELL.ACTIVE;pgxDust.origin[i]=1;
         pgxDust.seeded[i]=0;pgxDust.age[i]=100;pgxDust.grace[i]=0;
       }
       record.count=nd;record.limit=measure(packetTimeLimit);
       if(typeof packetTree!=='undefined')record.index={tested:packetTree.tests,buildMs:packetTree.buildMs};
       record.hosts=measure(()=>sampleOrbits(1e-9));
       nd=0;
     }
     out.push(record);
   }
   B.length=0;return out;
 });
 const endHeap=await cdp.send('Runtime.getHeapUsage');
 const longTasks=await page.evaluate(async()=>{await new Promise(r=>setTimeout(r,50));return window.longTasks});
 // Same profile, HTTP cache and origins. This fixture intentionally blocks the SW.
 await page.reload();
 await page.waitForFunction(()=>!!document.querySelector('#startOrbit')?.onclick);
 await page.evaluate(()=>document.querySelector('#startOrbit').click());
 await page.waitForFunction(()=>!document.body.classList.contains('opening'),null,{timeout:240000});
 const reload=await page.evaluate(()=>{cancelAnimationFrame(frameRequest);return performance.now()});
 console.log(JSON.stringify({revision,seed,env,warm,reload,startHeap,endHeap,longTasks,graphics,fields,stages,isolated}));
}
(async()=>{
 for(let i=0;i<Number(process.env.RUNS||3);i++)await run(probe,{setup,seed});
})().catch(err=>{console.error(err);process.exitCode=1});
