// Run from either checkout. DESKTOP=1 selects desktop caps, otherwise coarse pointer.
const run=require('./browser.cjs');
run(async page=>{
 const cdp=await page.context().newCDPSession(page);
 await page.evaluate(n=>window.warmFrames=n,process.env.CPU?0:Number(process.env.WARM||3));
 const info=await page.evaluate(()=>{
   clear(); Math.random=SurveyField.random(1024);
   const b=add(mk({name:'Earth',kind:'rock',mE:1,rE:1,sd:5,tv:2,water:.7,atm:1}));
   mkRing(b,4000); view(.02);
   const p=V3(),v=V3(),comp=[.6,.3,.1];
   for(let i=0;i<FRG.n;i++){
     const a=.016+.002*(i%9),t=i*2.399963;
     p.set(a*Math.cos(t),0,a*Math.sin(t));v.set(p.z,0,-p.x).multiplyScalar(Math.sqrt(G*b.m/a**3));
     pgxPacket(b,p,v,1e-14,1050,comp,true,null,0);
   }
   for(let i=nd;i<MAXD;i++){
     const a=.05+.002*(i%79),t=i*2.399963;
     p.set(a*Math.cos(t),0,a*Math.sin(t));v.set(p.z,0,-p.x).multiplyScalar(Math.sqrt(G*b.m/a**3));
     addD(p,v,182,1e-16);
   }
   window.runSteps=n=>{
     const h=1e-9,dt=new Float64Array(n);
     for(let j=0;j<n;j++){
       const t=performance.now();step(h);coll(h);impStep(h,1/60);
       dt[j]=performance.now()-t;
     }
     dt.sort();return {mean:dt.reduce((x,y)=>x+y)/n,median:dt[n>>1],p95:dt[Math.floor(.95*n)],peak:dt[n-1]};
   };
   const gl=R.getContext(),pixel=new Uint8Array(4);
   window.runFrames=n=>{
     const h=1e-9,dt=new Float64Array(n);
     paused=false;setTimeRate(h*60);
     const old=clk.getDelta;clk.getDelta=()=>1/60;
     for(let j=0;j<n;j++){
       const t=performance.now();frm();gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);dt[j]=performance.now()-t;
     }
     paused=true;clk.getDelta=old;
     dt.sort();return {mean:dt.reduce((x,y)=>x+y)/n,median:dt[n>>1],p95:dt[Math.floor(.95*n)],peak:dt[n-1]};
   };
   runSteps(300);if(window.warmFrames)runFrames(window.warmFrames);return {warmFrames:window.warmFrames,mobile:MOB,nd,rocks:FRG.used,ring:b.pgxRing.count};
 });
 console.log(JSON.stringify(info));
 let events=[];
 cdp.on('Tracing.dataCollected',({value})=>events.push(...value));
 for(const frames of process.env.CPU?[false]:[false,true]){
   events=[];
   await cdp.send('HeapProfiler.collectGarbage');
   await cdp.send('Tracing.start',{categories:'v8,devtools.timeline,disabled-by-default-v8.gc'});
   const start=await cdp.send('Runtime.getHeapUsage');
   const timing=await page.evaluate(frames=>frames?runFrames(21):runSteps(600),frames);
   const end=await cdp.send('Runtime.getHeapUsage');
   const complete=new Promise(resolve=>cdp.once('Tracing.tracingComplete',resolve));
   await cdp.send('Tracing.end');await complete;
   const gc=events.filter(e=>e.ph==='X'&&['MinorGC','MajorGC'].includes(e.name));
   const bytes=gc.reduce((s,e)=>s+(e.args.usedHeapSizeBefore-e.args.usedHeapSizeAfter||0),0);
   console.log(JSON.stringify({test:frames?'21 WebGL frames':'600 steps',timing,gc:gc.length,
     gcMs:gc.reduce((s,e)=>s+e.dur/1000,0),maxGcMs:Math.max(0,...gc.map(e=>e.dur/1000)),
     heapDelta:end.usedSize-start.usedSize,approxAllocated:end.usedSize-start.usedSize+bytes}));
 }
 if(process.env.PROFILE){
   await cdp.send('HeapProfiler.startSampling',{samplingInterval:2048,includeObjectsCollectedByMinorGC:true,includeObjectsCollectedByMajorGC:true});
   await page.evaluate(()=>runSteps(120));
   const {profile}=await cdp.send('HeapProfiler.stopSampling');
   const nodes=[];
   function visit(n,parent){
     if(n.selfSize)nodes.push([n.selfSize,parent,n.callFrame.functionName,n.callFrame.lineNumber+1]);
     n.children.forEach(child=>visit(child,n.callFrame.functionName));
   }
   visit(profile.head);console.log(nodes.sort((a,b)=>b[0]-a[0]).slice(0,12));
 }
}).catch(e=>{console.error(e);process.exitCode=1});
